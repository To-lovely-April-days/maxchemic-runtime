using System.Globalization;
using System.Net.Mail;
using System.Text.Json;
using System.Threading.Channels;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Alarms;
using MaxChemical.Runtime.Core.Assistant;
using MaxChemical.Runtime.Core.Doe;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Core.Projects;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace MaxChemical.Runtime.Core.Notify;

public sealed class NotifyOptions
{
    public const string Section = "Notify";
    public string File { get; set; } = "State/notify.json";
    /// <summary>同一件事（同一个报警、同一次运行……）多少分钟内只发一次。</summary>
    public int DedupeMinutes { get; set; } = 10;
    /// <summary>一个地方一分钟最多发几条（多了就不发，记一条「太多了」）。机器人自己也限流（企业微信 20 条 / 分钟）。</summary>
    public int MaxPerMinute { get; set; } = 20;
    /// <summary>没发出去时隔多久再试（秒）；地址、密钥不对的不再试。</summary>
    public int[] RetrySeconds { get; set; } = { 10, 60, 300 };
    /// <summary>多久看一次夜里是不是过去了（秒）。</summary>
    public int TickSeconds { get; set; } = 30;
}

/// <summary>
/// 通知（画板 Helm-SetNotify）：出事的时候发到企业微信 / 钉钉 / 飞书群、webhook、邮件。
/// 哪种事发到哪几个地方由管理员在设置里勾；夜里（Quiet）只发严重报警，别的攒着，夜里一过发一条汇总。
/// 同一件事 10 分钟内只发一次；没发出去的按 RetrySeconds 再试；最近 100 次发送留着给设置页看。
/// 地址（里面带着机器人的密钥）、加签密钥、SMTP 密码都加密存在 State/notify.json，接口不往外给。
/// 电话、短信要接第三方服务商，还没做。
/// </summary>
public sealed class NotificationService : BackgroundService
{
    public static readonly string[] Kinds = { "wecom", "dingtalk", "feishu", "webhook", "email" };
    /// <summary>能发给当班的人的几种事。</summary>
    public static readonly string[] DutyEvents = { "alarm.critical", "alarm.warning", "interaction", "run.paused", "run.ended" };

    public static readonly string[] Events = { "alarm.critical", "alarm.warning", "interaction", "run.paused", "run.ended", "doe.await", "review" };

    private readonly AlarmService _alarms;
    private readonly InteractionManager _interactions;
    private readonly FlowRuntime _flows;
    private readonly DoeService? _doe;
    private readonly FlowReviewStore _reviews;
    private readonly ProjectStore _projects;
    private readonly Func<string> _station;
    private readonly INotifySender _sender;
    private readonly ISecretProtector _secrets;
    private readonly TimeProvider _time;
    private readonly IOptionsMonitor<NotifyOptions> _options;
    private readonly ILogger<NotificationService> _logger;

    private readonly object _gate = new();
    private Data? _data;
    private readonly List<NotifyLogDto> _recent = new();
    private readonly Dictionary<string, DateTimeOffset> _lastSent = new(StringComparer.Ordinal);
    private readonly Dictionary<string, Queue<DateTimeOffset>> _perChannel = new(StringComparer.Ordinal);
    // 已经发过的报警、运行、DOE 的哪一次（不重复发；启动时把已经在的记上，重启不会把旧事再发一遍）
    private readonly HashSet<string> _seen = new(StringComparer.Ordinal);
    private readonly Channel<Func<CancellationToken, Task>> _work = System.Threading.Channels.Channel.CreateUnbounded<Func<CancellationToken, Task>>(new UnboundedChannelOptions { SingleReader = true });
    private CancellationToken _stopping;
    private readonly DateTimeOffset _bornAt;
    // 每个报警上次看到的状态：变成「没确认」才发（恢复了又报出来也算一次）
    private readonly Dictionary<string, AlarmState> _alarmState = new(StringComparer.Ordinal);
    // 一个地方同时只发一条（慢的地方不耽误别的地方）
    private readonly Dictionary<string, SemaphoreSlim> _lanes = new(StringComparer.Ordinal);

    public NotificationService(AlarmService alarms, InteractionManager interactions, FlowRuntime flows, DoeService? doe, FlowReviewStore reviews, ProjectStore projects,
        Func<string> station, INotifySender sender, ISecretProtector secrets, TimeProvider time, IOptionsMonitor<NotifyOptions> options, ILogger<NotificationService> logger)
    {
        _alarms = alarms;
        _interactions = interactions;
        _flows = flows;
        _doe = doe;
        _reviews = reviews;
        _projects = projects;
        _station = station;
        _sender = sender;
        _secrets = secrets;
        _time = time;
        _options = options;
        _logger = logger;

        _bornAt = time.GetLocalNow();
        if (doe != null)
            foreach (var s in doe.List())
                foreach (var t in doe.Get(s.Id).Trials.Where(t => t.Status == "AwaitResult"))
                    _seen.Add($"doe:{s.Id}:{t.No}");
        alarms.Changed += OnAlarm;
        interactions.Requested += OnInteraction;
        flows.RunChanged += OnRun;
        if (doe != null) doe.Changed += OnDoe;
        reviews.Happened += OnReview;
        flows.Notifier = OnFlowNotice;
    }

    // ───────────── 设置 ─────────────

    private sealed class Data
    {
        public List<Ch> Channels { get; set; } = new();
        public List<NotifyRuleDto> Rules { get; set; } = new();
        public NotifyQuietDto Quiet { get; set; } = new(false, "22:00", "07:00", false);
        public List<HeldItem> Held { get; set; } = new();
        public NotifyPeopleDto People { get; set; } = new(null, null);
        public List<DutyShiftDto> Duty { get; set; } = new();
        public NotifyEscalateDto Escalate { get; set; } = new(false, 15, 3, Array.Empty<string>());
        public int PauseMinutes { get; set; } = 30;
        public string? UpdatedBy { get; set; }
        public DateTimeOffset? UpdatedAt { get; set; }
    }

    private sealed class Ch
    {
        public string Id { get; set; } = "";
        public string Kind { get; set; } = "";
        public string Name { get; set; } = "";
        public bool Enabled { get; set; }
        public string? Url { get; set; }          // 加密
        public string? UrlHint { get; set; }
        public string? SignSecret { get; set; }   // 加密
        public string? Mention { get; set; }
        public string? SmtpHost { get; set; }
        public int? SmtpPort { get; set; }
        public bool SmtpStartTls { get; set; }
        public bool SmtpSsl { get; set; }
        public string? SmtpUser { get; set; }
        public string? Password { get; set; }     // 加密
        public string? From { get; set; }
        public List<string> To { get; set; } = new();
        public string? UpdatedBy { get; set; }
        public DateTimeOffset? UpdatedAt { get; set; }
    }

    /// <summary>夜里攒着的一条：发到哪几个地方、哪几个人。</summary>
    public sealed record HeldItem(string Event, string Title, DateTimeOffset At, IReadOnlyList<string> ChannelIds, IReadOnlyList<string>? UserIds = null);

    /// <summary>发给一个人：@ 他的手机号（群机器人）或者发到他的邮箱。</summary>
    private sealed record Person(string UserId, string Name, string? Phone, string? Email);

    /// <summary>按账号 ID 找人（名字、手机号、邮箱；停用的返回 null）。Runtime 启动时接上账号。</summary>
    public Func<string, (string Name, string? Phone, string? Email)?>? FindUser { get; set; }

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { WriteIndented = true };

    public NotifySettingsDto Settings()
    {
        lock (_gate)
        {
            var d = Load();
            return new NotifySettingsDto(d.Channels.Select(ToDto).ToList(), Events.Select(e => d.Rules.FirstOrDefault(r => r.Event == e) ?? new NotifyRuleDto(e, Array.Empty<string>())).ToList(),
                d.Quiet, d.People, d.Duty, OnDuty(d.Duty, _time.GetLocalNow()).Select(id => FindUser?.Invoke(id)?.Name ?? $"{id}（停用了）").ToList(), d.Escalate, d.PauseMinutes, d.Held.Count, _recent.AsEnumerable().Reverse().ToList(), d.UpdatedBy, d.UpdatedAt);
        }
    }

    /// <summary>运行页「暂停中」用：停超过几分钟提醒、发到哪。</summary>
    public NotifyPauseBriefDto PauseBrief()
    {
        lock (_gate)
        {
            var d = Load();
            var rule = d.Rules.FirstOrDefault(r => r.Event == "run.paused");
            var to = d.Channels.Where(c => c.Enabled && (rule?.ChannelIds ?? Array.Empty<string>()).Contains(c.Id)).Select(c => c.Name).ToList();
            if (rule?.ToDuty == true && d.Duty.Count > 0 && (d.People.RobotId != null || d.People.EmailId != null)) to.Add("当班的人");
            return new NotifyPauseBriefDto(d.PauseMinutes, to);
        }
    }

    /// <summary>流程里选「发到哪」用：只给名字。</summary>
    public IReadOnlyList<NotifyChannelBriefDto> Brief()
    {
        lock (_gate) return Load().Channels.Select(c => new NotifyChannelBriefDto(c.Id, c.Kind, c.Name, c.Enabled)).ToList();
    }

    private static NotifyChannelDto ToDto(Ch c) => new(c.Id, c.Kind, c.Name, c.Enabled,
        c.Kind == "email" ? c.Password != null : c.Url != null, c.Kind == "email" ? null : c.UrlHint, c.Mention,
        c.SignSecret != null, c.SmtpHost, c.SmtpPort, c.SmtpStartTls, c.SmtpUser, c.From, c.To, c.UpdatedBy, c.UpdatedAt, c.SmtpSsl);

    public NotifyChannelDto SaveChannel(SaveNotifyChannelRequest r, string by)
    {
        if (!Kinds.Contains(r.Kind)) throw FlowRuntimeException.BadRequest("发法只能是企业微信、钉钉、飞书、webhook、邮件");
        var name = (r.Name ?? "").Trim();
        if (name.Length == 0 || name.Length > 40) throw FlowRuntimeException.BadRequest("名字要填（最多 40 字）");
        var mention = string.IsNullOrWhiteSpace(r.Mention) ? null : r.Mention.Trim();
        if (mention is { Length: > 200 }) throw FlowRuntimeException.BadRequest("@ 的人太多了（最多 200 字）");
        string? url = null;
        if (!string.IsNullOrEmpty(r.Url)) url = CheckUrl(r.Url);
        var sign = string.IsNullOrEmpty(r.SignSecret) ? r.SignSecret : r.SignSecret.Trim();
        if (sign is { Length: > 200 }) throw FlowRuntimeException.BadRequest("加签密钥太长了");
        string? host = null, from = null, user = null;
        int? port = null;
        var to = new List<string>();
        if (r.Kind == "email")
        {
            host = (r.SmtpHost ?? "").Trim();
            if (host.Length == 0 || host.Length > 200 || host.Contains(' ') || host.Contains('/')) throw FlowRuntimeException.BadRequest("填邮件服务器（比如 smtp.example.com）");
            port = r.SmtpPort ?? (r.SmtpSsl ? 465 : 587);
            if (port is < 1 or > 65535) throw FlowRuntimeException.BadRequest("端口是 1–65535");
            if (r.SmtpSsl && r.SmtpStartTls) throw FlowRuntimeException.BadRequest("加密选一种：STARTTLS 或者一连上就加密（SSL）");
            if (port == 465 && !r.SmtpSsl) throw FlowRuntimeException.BadRequest("465 端口一般是一连上就加密：加密选「SSL」");
            from = (r.From ?? "").Trim();
            if (!IsMail(from)) throw FlowRuntimeException.BadRequest("发件人不像邮箱地址");
            to = (r.To ?? Array.Empty<string>()).Select(x => x.Trim()).Where(x => x.Length > 0).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
            if (to.Count == 0) throw FlowRuntimeException.BadRequest("至少填一个收件人");
            if (to.Count > 20) throw FlowRuntimeException.BadRequest("收件人最多 20 个");
            if (to.FirstOrDefault(x => !IsMail(x)) is { } bad) throw FlowRuntimeException.BadRequest($"「{Cut(bad, 40)}」不像邮箱地址");
            user = string.IsNullOrWhiteSpace(r.SmtpUser) ? null : r.SmtpUser.Trim();
            if (!r.SmtpStartTls && !r.SmtpSsl && user != null && !IsLocalHost(host)) throw FlowRuntimeException.BadRequest("要登录的公网邮件服务器得加密（STARTTLS 或 SSL，密码不能明文走公网）");
        }

        lock (_gate)
        {
            var d = Load();
            var old = r.Id == null ? null : d.Channels.FirstOrDefault(c => c.Id == r.Id) ?? throw FlowRuntimeException.NotFound("没有这个地方（可能被别人删了）");
            if (old == null && d.Channels.Count >= 20) throw FlowRuntimeException.BadRequest("最多 20 个地方");
            if (d.Channels.Any(c => c.Id != r.Id && string.Equals(c.Name, name, StringComparison.OrdinalIgnoreCase))) throw FlowRuntimeException.Conflict($"已经有叫「{name}」的了");
            // 换了发法：原来的地址、密钥不带过去
            var same = old != null && old.Kind == r.Kind;
            var c = new Ch
            {
                Id = old?.Id ?? Guid.NewGuid().ToString("N")[..10],
                Kind = r.Kind,
                Name = name,
                Enabled = r.Enabled,
                Mention = r.Kind is "wecom" or "dingtalk" or "feishu" ? mention : null,
                SmtpHost = host, SmtpPort = port, SmtpStartTls = r.Kind == "email" && r.SmtpStartTls, SmtpSsl = r.Kind == "email" && r.SmtpSsl, SmtpUser = user, From = from, To = to,
                UpdatedBy = by, UpdatedAt = _time.GetLocalNow(),
            };
            if (r.Kind == "email")
            {
                // 换了服务器、登录名，或者从加密改成不加密，又没填新密码：原来的密码不带过去（免得发给别的服务器、明文发出去）。
                // 只换端口（比如 587 换 465）还是同一个服务器，密码留着
                var weaker = (old?.SmtpStartTls == true || old?.SmtpSsl == true) && !c.SmtpStartTls && !c.SmtpSsl;
                var sameServer = same && string.Equals(old!.SmtpHost, host, StringComparison.OrdinalIgnoreCase) && old.SmtpUser == user && !weaker;
                c.Password = r.Password == null ? (sameServer ? old!.Password : null) : r.Password.Length == 0 ? null : _secrets.Protect(r.Password);
                if (user == null) c.Password = null;
            }
            else
            {
                if (r.Url == null) { c.Url = same ? old!.Url : null; c.UrlHint = same ? old!.UrlHint : null; }
                else if (url != null) { c.Url = _secrets.Protect(url); c.UrlHint = Hint(url); }
                if (c.Url == null) throw FlowRuntimeException.BadRequest(r.Kind == "webhook" ? "填 webhook 地址" : "填机器人的 webhook 地址（群设置 → 群机器人 → 复制地址）");
                if (r.Kind is "dingtalk" or "feishu")
                    // 换了地址又没填新的加签密钥：原来的不带过去
                    c.SignSecret = sign == null ? (same && r.Url == null ? old!.SignSecret : null) : sign.Length == 0 ? null : _secrets.Protect(sign);
            }
            var list = d.Channels.Select(x => x.Id == c.Id ? c : x).ToList();
            if (old == null) list.Add(c);
            // 发给人用的那个地方改了发法、不合用了：不再用它发给人
            var people = new NotifyPeopleDto(
                d.People.RobotId == c.Id && c.Kind is not ("wecom" or "dingtalk") ? null : d.People.RobotId,
                d.People.EmailId == c.Id && c.Kind != "email" ? null : d.People.EmailId);
            Save(new Data { People = people, Duty = d.Duty, Escalate = d.Escalate, PauseMinutes = d.PauseMinutes, Channels = list, Rules = d.Rules, Quiet = d.Quiet, Held = d.Held, UpdatedBy = by, UpdatedAt = _time.GetLocalNow() });
            return ToDto(c);
        }
    }

    public NotifyChannelDto DeleteChannel(string id, string by)
    {
        lock (_gate)
        {
            var d = Load();
            var c = d.Channels.FirstOrDefault(x => x.Id == id) ?? throw FlowRuntimeException.NotFound("没有这个地方");
            Save(new Data
            {
                Duty = d.Duty, Escalate = d.Escalate, PauseMinutes = d.PauseMinutes,
                // 发给人用的那个地方被删了：不再发给人（设置里重新选）
                People = new NotifyPeopleDto(d.People.RobotId == id ? null : d.People.RobotId, d.People.EmailId == id ? null : d.People.EmailId),
                Channels = d.Channels.Where(x => x.Id != id).ToList(),
                Rules = d.Rules.Select(r => r with { ChannelIds = r.ChannelIds.Where(x => x != id).ToList() }).ToList(),
                Quiet = d.Quiet,
                Held = d.Held.Select(h => h with { ChannelIds = h.ChannelIds.Where(x => x != id).ToList() }).Where(h => h.ChannelIds.Count > 0 || h.UserIds is { Count: > 0 }).ToList(),
                UpdatedBy = by, UpdatedAt = _time.GetLocalNow(),
            });
            return ToDto(c);
        }
    }

    public NotifySettingsDto SaveRules(SaveNotifyRulesRequest r, string by)
    {
        var q = r.Quiet ?? throw FlowRuntimeException.BadRequest("缺夜里的设置");
        if (ParseTime(q.Start) is not { } s || ParseTime(q.End) is not { } e) throw FlowRuntimeException.BadRequest("夜里的时间写成 22:00 这样");
        if (s == e && q.Enabled) throw FlowRuntimeException.BadRequest("夜里的开始和结束不能是同一个时间");
        lock (_gate)
        {
            var d = Load();
            var ids = d.Channels.Select(c => c.Id).ToHashSet(StringComparer.Ordinal);
            var rules = new List<NotifyRuleDto>();
            foreach (var rule in r.Rules ?? Array.Empty<NotifyRuleDto>())
            {
                if (!Events.Contains(rule.Event)) throw FlowRuntimeException.BadRequest($"不认识的事「{Cut(rule.Event ?? "", 30)}」");
                if (rules.Any(x => x.Event == rule.Event)) throw FlowRuntimeException.BadRequest("同一种事写了两遍");
                var chs = (rule.ChannelIds ?? Array.Empty<string>()).Distinct().ToList();
                if (chs.FirstOrDefault(x => !ids.Contains(x)) != null) throw FlowRuntimeException.Conflict("有一个地方已经被删了，刷新一下再存");
                // 「也发给有关的人」现在只有流程审核有
                rules.Add(new NotifyRuleDto(rule.Event, chs, rule.Event == "review" && rule.ToPeople, DutyEvents.Contains(rule.Event) && rule.ToDuty));
            }
            var people = r.People ?? d.People;
            if (people.RobotId is { } rid && d.Channels.FirstOrDefault(c => c.Id == rid) is not { Kind: "wecom" or "dingtalk" })
                throw FlowRuntimeException.BadRequest("发给人用的群机器人要是企业微信或钉钉（飞书机器人按手机号 @ 不了人）");
            if (people.EmailId is { } eid && d.Channels.FirstOrDefault(c => c.Id == eid) is not { Kind: "email" })
                throw FlowRuntimeException.BadRequest("发给人用的邮件要选一个「邮件」");
            var quiet = new NotifyQuietDto(q.Enabled, s.ToString("hh\\:mm", CultureInfo.InvariantCulture), e.ToString("hh\\:mm", CultureInfo.InvariantCulture), q.Weekend);
            var esc = r.Escalate is { } x ? CheckEscalate(x) : d.Escalate;
            var pauseMin = r.PauseMinutes ?? d.PauseMinutes;
            if (pauseMin is < 1 or > 720) throw FlowRuntimeException.BadRequest("暂停多久算太久：1–720 分钟");
            Save(new Data { People = people, Duty = d.Duty, Escalate = esc, PauseMinutes = pauseMin, Channels = d.Channels, Rules = rules, Quiet = quiet, Held = d.Held, UpdatedBy = by, UpdatedAt = _time.GetLocalNow() });
        }
        _work.Writer.TryWrite(_ => { Tick(); return Task.CompletedTask; });   // 关了夜里：攒着的马上发
        return Settings();
    }

    /// <summary>没人确认再提醒：隔 1–240 分钟，1–10 次，最多 10 个人（停用、没有的账号不行）。</summary>
    private NotifyEscalateDto CheckEscalate(NotifyEscalateDto x)
    {
        // 关着的时候分钟、次数不对就按默认的存（界面上关着时这两格是灰的，改不了）
        if (!x.Enabled && (x.Minutes is < 1 or > 240 || x.Times is < 1 or > 10)) x = x with { Minutes = x.Minutes is < 1 or > 240 ? 15 : x.Minutes, Times = x.Times is < 1 or > 10 ? 3 : x.Times };
        if (x.Minutes is < 1 or > 240) throw FlowRuntimeException.BadRequest("没人确认再提醒：隔 1–240 分钟");
        if (x.Times is < 1 or > 10) throw FlowRuntimeException.BadRequest("没人确认再提醒：最多 1–10 次");
        var users = (x.UserIds ?? Array.Empty<string>()).Where(u => !string.IsNullOrWhiteSpace(u)).Distinct().ToList();
        if (users.Count > 10) throw FlowRuntimeException.BadRequest("没人确认再提醒：最多找 10 个人");
        if (FindUser != null && users.Any(u => FindUser(u) == null)) throw FlowRuntimeException.BadRequest("「再找谁」里有一个账号停用了或者没有了，刷新一下再存");
        return new NotifyEscalateDto(x.Enabled, x.Minutes, x.Times, users);
    }

    /// <summary>「给自己发一条试试」：不排队、不管夜里，直接发，结果当场告诉人。</summary>
    public async Task<NotifyTestResultDto> TestAsync(string id, string by, CancellationToken ct)
    {
        ChannelSend send;
        string name;
        lock (_gate)
        {
            var c = Load().Channels.FirstOrDefault(x => x.Id == id) ?? throw FlowRuntimeException.NotFound("没有这个地方");
            name = c.Name;
            try { send = Unpack(c); }
            catch (Exception ex) when (ex is InvalidOperationException or FormatException or System.Security.Cryptography.CryptographicException)
            {
                throw FlowRuntimeException.Conflict("地址或密钥解不开（换过电脑？）：点「改」重新填一遍");
            }
        }
        var msg = new NotifyMessage("test", "试一下通知", new[] { $"{by} 在设置里点了「试发一条」，收到就说明这里通了。" }, "info", _time.GetLocalNow(), _station());
        try
        {
            using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
            cts.CancelAfter(TimeSpan.FromSeconds(40));
            await _sender.SendAsync(send, msg, cts.Token).ConfigureAwait(false);
            Log(new NotifyLogDto(_time.GetLocalNow(), "test", id, name, msg.Title, true, null, 1));
            return new NotifyTestResultDto(true, $"发出去了，去「{name}」看一眼");
        }
        catch (Exception ex) when (ex is NotifySendException or OperationCanceledException or InvalidOperationException or FormatException)
        {
            var why = ex is OperationCanceledException ? "40 s 没回，连不上" : ex.Message;
            Log(new NotifyLogDto(_time.GetLocalNow(), "test", id, name, msg.Title, false, why, 1));
            return new NotifyTestResultDto(false, why);
        }
    }

    // ───────────── 出事了 ─────────────

    private void OnAlarm(object? sender, AlarmDto a)
    {
        bool fresh;
        lock (_alarmState)
        {
            var known = _alarmState.TryGetValue(a.Id, out var before);
            if (_alarmState.Count > 5000) _alarmState.Clear();
            _alarmState[a.Id] = a.State;
            // 第一次看到、又是 Runtime 启动前就报出来的（从盘上读回来的）：不重发
            fresh = a.State == AlarmState.ActiveUnacked && (known ? before != AlarmState.ActiveUnacked : a.RaisedAt >= _bornAt.AddMinutes(-1));
        }
        if (!fresh || a.Shelved || a.Priority == AlarmPriority.Info) return;
        var lines = new List<string>();
        if (a.DeviceName != null) lines.Add("设备：" + a.DeviceName);
        if (a.Value is { } v) lines.Add($"读数：{v.ToString("0.###", CultureInfo.InvariantCulture)}{(a.Unit != null ? " " + a.Unit : "")}" + (a.Limit is { } l ? $"（限值 {l.ToString("0.###", CultureInfo.InvariantCulture)}）" : ""));
        if (!string.IsNullOrWhiteSpace(a.Rule)) lines.Add(Cut(a.Rule, 200));
        if (!string.IsNullOrWhiteSpace(a.Context)) lines.Add(Cut(a.Context, 200));
        var critical = a.Priority == AlarmPriority.Critical;
        RaiseLater(critical ? "alarm.critical" : "alarm.warning", "alarm:" + a.Key, (critical ? "严重报警：" : "报警：") + a.Title, lines, critical ? "critical" : "warning");
    }

    private void OnInteraction(object? sender, InteractionRequestDto r)
    {
        if (!Mark("interaction:" + r.InteractionId)) return;   // 更新（比如倒计时改了）也会再发 Requested
        var lines = new List<string>();
        if (!string.IsNullOrWhiteSpace(r.Message)) lines.Add(Cut(r.Message, 300));
        if (r.Deadline is { } dl) lines.Add($"{dl.ToLocalTime():HH:mm} 前没人管就按默认的走");
        RaiseLater("interaction", "interaction:" + r.InteractionId, "等人确认：" + r.Title, lines, "warning");
    }

    private void OnRun(object? sender, FlowRunDto r)
    {
        if (r.State is not (FlowRunState.Completed or FlowRunState.Stopped or FlowRunState.Error)) return;
        if (!Mark("run:" + r.RunId)) return;
        var lines = new List<string>();
        if (r.EndedAt is { } end)
        {
            var span = end - r.StartedAt;
            lines.Add($"用了 {(span.TotalHours >= 1 ? $"{(int)span.TotalHours} h {span.Minutes} min" : $"{Math.Max(0, (int)span.TotalMinutes)} min")}");
        }
        if (!string.IsNullOrWhiteSpace(r.Error)) lines.Add(Cut(r.Error, 300));
        else if (!string.IsNullOrWhiteSpace(r.Message)) lines.Add(Cut(r.Message, 300));
        var title = r.State switch
        {
            FlowRunState.Completed => "做完了：",
            FlowRunState.Stopped => "被停下了：",
            _ => "出错停了：",
        } + r.FlowName + (r.Simulation ? "（模拟）" : "");
        RaiseLater("run.ended", "run:" + r.RunId, title, lines, r.State == FlowRunState.Error ? "warning" : "info");
    }

    private void OnDoe(object? sender, EventArgs e) =>
        // DOE 的锁外面才发 Changed，但这里还是放到后台去看（不在别人的线程上做事）
        _work.Writer.TryWrite(_ => { ScanDoe(); return Task.CompletedTask; });

    private void ScanDoe()
    {
        if (_doe == null) return;
        foreach (var s in _doe.List().Where(s => s.AwaitCount > 0))
        {
            DoeDto d;
            try { d = _doe.Get(s.Id); } catch (FlowRuntimeException) { continue; }
            foreach (var t in d.Trials.Where(t => t.Status == "AwaitResult"))
                if (Mark($"doe:{d.Id}:{t.No}"))
                    Raise("doe.await", $"doe:{d.Id}:{t.No}", $"等填结果：{d.Name} 第 {t.No} 次",
                        new[] { "跑完了，" + (t.Problem ?? "结果要人填") + "。填了 DOE 才接着做下一次。" }, "info");
        }
    }

    private void OnReview(string projectId, string text, IReadOnlyList<string> people)
    {
        // 在审核的锁里：只排队
        _work.Writer.TryWrite(_ =>
        {
            var name = _projects.List(null).FirstOrDefault(p => p.Id == projectId)?.Name ?? projectId;
            Raise("review", $"review:{projectId}:{text}", $"流程审核：{name}", new[] { text }, "info");
            bool toPeople;
            lock (_gate)
            {
                try { toPeople = Load().Rules.FirstOrDefault(r => r.Event == "review")?.ToPeople == true; }
                catch (FlowRuntimeException) { toPeople = false; }
            }
            if (toPeople && people.Count > 0)
                SendToPeople(people, new NotifyMessage("review", $"流程审核：{name}", new[] { text }, "info", _time.GetLocalNow(), _station()));
            return Task.CompletedTask;
        });
    }

    /// <summary>
    /// 发给这几个人：设置里选的群机器人 @ 他的手机号、选的邮件发到他的邮箱（两样都有就都发）。夜里不是严重的攒着。
    /// 返回一句话（发给了谁、谁收不到为什么）。
    /// </summary>
    /// <param name="ignoreQuiet">当班的人：夜里也马上发（夜班的人就是这时候该收到的）。</param>
    /// <param name="used">发给人用到的群机器人记在这里：那个群里已经有这条了，调用的人就不用再往那个群发一遍。</param>
    private string SendToPeople(IReadOnlyList<string> userIds, NotifyMessage msg, bool ignoreQuiet = false, ISet<string>? used = null)
    {
        var now = _time.GetLocalNow();
        var sends = new List<(string ChannelId, Person P)>();
        var notes = new List<string>();
        var reached = new List<string>();
        string? robotId = null;
        lock (_gate)
        {
            Data d;
            try { d = Load(); } catch (FlowRuntimeException ex) { return "没发给人：" + ex.Message; }
            var robot = d.Channels.FirstOrDefault(c => c.Id == d.People.RobotId && c.Enabled);
            robotId = robot?.Id;
            var mail = d.Channels.FirstOrDefault(c => c.Id == d.People.EmailId && c.Enabled);
            if (robot == null && mail == null) return "没发给人：设置 · 通知里还没选「发给人」用哪个群机器人 / 邮件（或者关着）";
            var people = new List<Person>();
            foreach (var id in userIds.Distinct().Take(50))
            {
                if (FindUser?.Invoke(id) is not { } u) { notes.Add($"没有这个账号或者停用了（{id}）"); continue; }
                var p = new Person(id, u.Name, u.Phone, u.Email);
                var any = false;
                if (robot != null && !string.IsNullOrWhiteSpace(p.Phone)) { sends.Add((robot.Id, p)); any = true; }
                if (mail != null && !string.IsNullOrWhiteSpace(p.Email)) { sends.Add((mail.Id, p)); any = true; }
                if (any) { reached.Add(p.Name); people.Add(p); }
                else notes.Add($"{p.Name}的账号里没有{(robot != null ? "手机号" : "")}{(robot != null && mail != null ? "、" : "")}{(mail != null ? "邮箱" : "")}");
            }
            // 群机器人：几个人合成一条，一次 @ 所有人（不是每人一条，群里不会刷屏）
            var viaRobot = sends.Where(x => x.ChannelId == robot?.Id).Select(x => x.P).ToList();
            if (viaRobot.Count > 1)
            {
                sends.RemoveAll(x => x.ChannelId == robot!.Id);
                sends.Insert(0, (robot!.Id, new Person("", string.Join("、", viaRobot.Select(x => x.Name)), string.Join(",", viaRobot.Select(x => x.Phone)), null)));
            }
            if (sends.Count > 0 && !ignoreQuiet && msg.Level != "critical" && IsQuiet(d.Quiet, now))
            {
                if (d.Held.Count >= 500) return "没发给人：夜里攒的太多了";
                Save(new Data { People = d.People, Duty = d.Duty, Escalate = d.Escalate, PauseMinutes = d.PauseMinutes, Channels = d.Channels, Rules = d.Rules, Quiet = d.Quiet, Held = d.Held.Append(new HeldItem(msg.Event, msg.Title + (msg.Lines.Count > 0 ? " · " + Cut(msg.Lines[0], 60) : ""), now, Array.Empty<string>(), people.Select(x => x.UserId).ToList())).ToList(), UpdatedBy = d.UpdatedBy, UpdatedAt = d.UpdatedAt });
                return $"夜里，攒着早上一起发给{string.Join("、", reached)}" + (notes.Count > 0 ? "；" + string.Join("；", notes) : "");
            }
        }
        foreach (var (ch, p) in sends) { Enqueue(ch, msg, 1, p); if (ch == robotId) used?.Add(ch); }
        return (reached.Count > 0 ? $"交给通知发给{string.Join("、", reached)}" : "没发给人") + (notes.Count > 0 ? "；" + string.Join("；", notes) : "");
    }

    // 别人的事件是在别人的线程（有的在锁里）发来的：只记一下，查设置、存盘、发都放到后台
    private void RaiseLater(string ev, string key, string title, IReadOnlyList<string> lines, string level) =>
        _work.Writer.TryWrite(_ => { Raise(ev, key, title, lines, level); return Task.CompletedTask; });

    /// <summary>
    /// 流程里的「发通知」：发到这一步选的地方（不看「什么事发到哪」的勾）。夜里不是严重的就攒着；不去重（循环里每一遍都发）。
    /// 在流程的线程上调：只排队、存盘，不等发完。
    /// </summary>
    private string OnFlowNotice(FlowNotice n)
    {
        var now = _time.GetLocalNow();
        var level = n.Level is "critical" or "warning" ? n.Level : "info";
        // 模拟跑的也发（照样能试通知），标题前面写明「（模拟）」
        var msg = new NotifyMessage("flow.notify", (n.Simulation ? "（模拟）" : "") + Cut(n.Title, 120), n.Lines.Take(20).Select(l => Cut(l, 300)).ToList(), level, now, _station());
        List<Ch> targets;
        lock (_gate)
        {
            Data d;
            try { d = Load(); } catch (FlowRuntimeException ex) { return "没发：" + ex.Message; }
            targets = d.Channels.Where(c => c.Enabled && n.ChannelIds.Contains(c.Id)).ToList();
            if (n.ChannelIds.Count == 0) return n.UserIds is { Count: > 0 } u0 ? SendToPeople(u0, msg) : "没发：这一步没选发到哪";
            if (targets.Count == 0) return "没发：选的地方都关着或者被删了（设置 · 通知）" + (n.UserIds is { Count: > 0 } u1 ? "；" + SendToPeople(u1, msg) : "");
            if (level != "critical" && IsQuiet(d.Quiet, now))
            {
                if (d.Held.Count >= 500) return "没发：夜里攒的太多了";
                Save(new Data { People = d.People, Duty = d.Duty, Escalate = d.Escalate, PauseMinutes = d.PauseMinutes, Channels = d.Channels, Rules = d.Rules, Quiet = d.Quiet, Held = d.Held.Append(new HeldItem(msg.Event, msg.Title + (n.Lines.Count > 1 ? " · " + Cut(n.Lines[0], 60) : ""), now, targets.Select(t => t.Id).ToList())).ToList(), UpdatedBy = d.UpdatedBy, UpdatedAt = d.UpdatedAt });
                return $"夜里，攒着早上一起发到{string.Join("、", targets.Select(t => t.Name))}" + (n.UserIds is { Count: > 0 } u2 ? "；" + SendToPeople(u2, msg) : "");
            }
        }
        foreach (var c in targets) Enqueue(c.Id, msg, 1);
        if (n.UserIds is { Count: > 0 } u3) return $"交给通知发到{string.Join("、", targets.Select(t => t.Name))}；" + SendToPeople(u3, msg);
        return $"交给通知发到{string.Join("、", targets.Select(t => t.Name))}（发没发出去看设置 · 通知的「最近发过的」）" + (targets.Count < n.ChannelIds.Count ? "；有的地方关着或者被删了" : "");
    }

    private bool Mark(string key)
    {
        lock (_seen)
        {
            if (_seen.Count > 5000) _seen.Clear();
            return _seen.Add(key);
        }
    }

    /// <summary>一件事：查发到哪、10 分钟内发过没有、是不是夜里；该发的放进队里。</summary>
    public void Raise(string ev, string key, string title, IReadOnlyList<string> lines, string level)
    {
        var now = _time.GetLocalNow();
        var msg = new NotifyMessage(ev, title, lines, level, now, _station());
        List<Ch> targets;
        List<string> duty;
        lock (_gate)
        {
            Data d;
            try { d = Load(); } catch (FlowRuntimeException) { return; }
            var rule = d.Rules.FirstOrDefault(r => r.Event == ev);
            var ids = rule?.ChannelIds ?? Array.Empty<string>();
            targets = d.Channels.Where(c => c.Enabled && ids.Contains(c.Id)).ToList();
            // 当班的人（值班表）：现在这一刻在班上的
            duty = rule?.ToDuty == true ? OnDuty(d.Duty, now) : new List<string>();
            if (targets.Count == 0 && duty.Count == 0) return;
            var dedupe = TimeSpan.FromMinutes(Math.Max(0, _options.CurrentValue.DedupeMinutes));
            if (_lastSent.TryGetValue(key, out var last) && now - last < dedupe) return;
            if (_lastSent.Count > 2000)
                foreach (var k in _lastSent.Where(x => now - x.Value >= dedupe).Select(x => x.Key).ToList()) _lastSent.Remove(k);
            _lastSent[key] = now;
            if (targets.Count > 0 && ev != "alarm.critical" && IsQuiet(d.Quiet, now))
            {
                if (d.Held.Count >= 500)
                {
                    foreach (var t in targets) LogLocked(new NotifyLogDto(now, ev, t.Id, t.Name, title, false, "夜里攒的太多了（500 条），这条没攒", 0));
                }
                else
                    Save(new Data { People = d.People, Duty = d.Duty, Escalate = d.Escalate, PauseMinutes = d.PauseMinutes, Channels = d.Channels, Rules = d.Rules, Quiet = d.Quiet, Held = d.Held.Append(new HeldItem(ev, title, now, targets.Select(t => t.Id).ToList())).ToList(), UpdatedBy = d.UpdatedBy, UpdatedAt = d.UpdatedAt });
                targets.Clear();
            }
        }
        // 当班的人：群里 @ 他 / 发到他的邮箱（夜里也马上发）；有人没收到的在「最近发过的」里写为什么
        var used = new HashSet<string>(StringComparer.Ordinal);
        if (duty.Count > 0)
        {
            var r = SendToPeople(duty, msg, ignoreQuiet: true, used);
            if (r.StartsWith("没发给人", StringComparison.Ordinal) || r.Contains('；'))
                lock (_gate) LogLocked(new NotifyLogDto(now, ev, "", "当班的人", title, false, r, 0));
        }
        // 发给人用的群同时也勾了、这个群自己没设要 @ 谁：上面 @ 人的那条里已经有全文，不再发一遍
        foreach (var c in targets.Where(c => !used.Contains(c.Id) || !string.IsNullOrWhiteSpace(c.Mention))) Enqueue(c.Id, msg, 1);
    }

    /// <summary>现在当班的人（账号 ID）。跨半夜的班：从勾的那天 Start 到第二天 End。</summary>
    public static List<string> OnDuty(IReadOnlyList<DutyShiftDto> shifts, DateTimeOffset now)
    {
        var dow = (int)now.DayOfWeek;
        var yesterday = (dow + 6) % 7;
        var t = now.TimeOfDay;
        var list = new List<string>();
        foreach (var s in shifts)
        {
            if (ParseTime(s.Start) is not { } a || ParseTime(s.End) is not { } b) continue;
            var on = a == b ? s.Days.Contains(dow)
                : a < b ? s.Days.Contains(dow) && t >= a && t < b
                : (s.Days.Contains(dow) && t >= a) || (s.Days.Contains(yesterday) && t < b);
            if (on) list.AddRange(s.UserIds);
        }
        return list.Distinct().ToList();
    }

    /// <summary>存值班表：最多 20 班；每班要有名字、至少一天、时间写成 08:00、1–20 个人（停用、没有的账号不行）。</summary>
    public NotifySettingsDto SaveDuty(SaveDutyRequest r, string by)
    {
        var shifts = new List<DutyShiftDto>();
        foreach (var s in r.Shifts ?? Array.Empty<DutyShiftDto>())
        {
            var name = (s.Name ?? "").Trim();
            if (name.Length == 0 || name.Length > 20) throw FlowRuntimeException.BadRequest("每一班要有名字（最多 20 字），比如「白班」");
            var days = (s.Days ?? Array.Empty<int>()).Distinct().OrderBy(x => x).ToList();
            if (days.Any(x => x is < 0 or > 6)) throw FlowRuntimeException.BadRequest($"「{name}」的日子不对（0 = 周日 … 6 = 周六）");
            if (days.Count == 0) throw FlowRuntimeException.BadRequest($"「{name}」至少勾一天");
            if (ParseTime(s.Start) is not { } a || ParseTime(s.End) is not { } b) throw FlowRuntimeException.BadRequest($"「{name}」的时间写成 08:00 这样");
            var users = (s.UserIds ?? Array.Empty<string>()).Where(u => !string.IsNullOrWhiteSpace(u)).Distinct().ToList();
            if (users.Count == 0 || users.Count > 20) throw FlowRuntimeException.BadRequest($"「{name}」要有 1–20 个人");
            if (FindUser != null && users.FirstOrDefault(u => FindUser(u) == null) is { } gone) throw FlowRuntimeException.BadRequest($"「{name}」里有一个账号停用了或者没有了，刷新一下再存");
            var sid = (s.Id ?? "").Trim();
            if (sid.Length == 0 || sid.Length > 40 || shifts.Any(x => x.Id == sid)) sid = Guid.NewGuid().ToString("N")[..8];
            shifts.Add(new DutyShiftDto(sid, name, days,
                a.ToString("hh\\:mm", CultureInfo.InvariantCulture), b.ToString("hh\\:mm", CultureInfo.InvariantCulture), users));
        }
        if (shifts.Count > 20) throw FlowRuntimeException.BadRequest("值班表最多 20 班");
        lock (_gate)
        {
            var d = Load();
            Save(new Data { People = d.People, Duty = shifts, Escalate = d.Escalate, PauseMinutes = d.PauseMinutes, Channels = d.Channels, Rules = d.Rules, Quiet = d.Quiet, Held = d.Held, UpdatedBy = by, UpdatedAt = _time.GetLocalNow() });
        }
        return Settings();
    }

    private void Enqueue(string channelId, NotifyMessage msg, int tries, Person? person = null)
    {
        SemaphoreSlim lane;
        lock (_lanes)
            if (!_lanes.TryGetValue(channelId, out lane!)) _lanes[channelId] = lane = new SemaphoreSlim(1, 1);
        var ct = _stopping;
        _ = Task.Run(async () =>
        {
            try
            {
                await lane.WaitAsync(ct).ConfigureAwait(false);
                try { await SendOneAsync(channelId, msg, tries, ct, person).ConfigureAwait(false); }
                finally { lane.Release(); }
            }
            catch (OperationCanceledException) when (ct.IsCancellationRequested) { }
            catch (Exception ex) { _logger.LogError(ex, "发通知出错"); }
        });
    }

    private async Task SendOneAsync(string channelId, NotifyMessage msg, int tries, CancellationToken ct, Person? person = null)
    {
        ChannelSend send;
        string name;
        var now = _time.GetLocalNow();
        lock (_gate)
        {
            var c = Load().Channels.FirstOrDefault(x => x.Id == channelId);
            if (c == null) return;   // 排着的时候被删了
            if (!c.Enabled)
            {
                if (msg.Event == "digest") LogLocked(new NotifyLogDto(now, msg.Event, channelId, c.Name, msg.Title, false, "这个地方关着，夜里的汇总没发", 0));
                return;
            }
            name = person == null ? c.Name : $"{c.Name} · {person.Name}";
            if (tries == 1)
            {
                if (!_perChannel.TryGetValue(channelId, out var q)) _perChannel[channelId] = q = new Queue<DateTimeOffset>();
                while (q.Count > 0 && now - q.Peek() >= TimeSpan.FromMinutes(1)) q.Dequeue();
                var cost = c.Kind == "wecom" && (!string.IsNullOrWhiteSpace(c.Mention) || person != null) ? 2 : 1;   // 要 @ 人的企业微信一条发两次
                // 严重的不受这个限制（流程里的通知、警告多了，不能把严重报警挤掉）
                if (msg.Level != "critical" && q.Count + cost > Math.Max(1, _options.CurrentValue.MaxPerMinute))
                {
                    LogLocked(new NotifyLogDto(now, msg.Event, channelId, name, msg.Title, false, "一分钟里发得太多了，这条没发", 0));
                    return;
                }
                for (var i = 0; i < cost; i++) q.Enqueue(now);
            }
            try { send = Unpack(c); }
            catch (Exception ex) when (ex is InvalidOperationException or FormatException or System.Security.Cryptography.CryptographicException)
            {
                LogLocked(new NotifyLogDto(now, msg.Event, channelId, name, msg.Title, false, "地址或密钥解不开（换过电脑？）：重新填一遍", tries));
                return;
            }
            // 发给一个人：群里只 @ 他（不 @ 群里原来设的人）；邮件只发到他的邮箱
            if (person != null)
            {
                if (send.Kind == "email" ? string.IsNullOrWhiteSpace(person.Email) : send.Kind is not ("wecom" or "dingtalk") || string.IsNullOrWhiteSpace(person.Phone))
                {
                    LogLocked(new NotifyLogDto(now, msg.Event, channelId, name, msg.Title, false, "这个地方现在不能用来发给人（发法改了）：到设置 · 通知「发给人」重新选", tries));
                    return;
                }
                send = send.Kind == "email" ? send with { To = new[] { person.Email! } } : send with { Mention = person.Phone };
            }
        }
        try
        {
            using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
            cts.CancelAfter(TimeSpan.FromSeconds(40));
            await _sender.SendAsync(send, msg, cts.Token).ConfigureAwait(false);
            Log(new NotifyLogDto(_time.GetLocalNow(), msg.Event, channelId, name, msg.Title, true, null, tries));
        }
        catch (Exception ex) when (!ct.IsCancellationRequested)
        {
            var retry = ex is OperationCanceledException || ex is NotifySendException { Retry: true };
            var delays = _options.CurrentValue.RetrySeconds ?? Array.Empty<int>();
            var why = ex is OperationCanceledException ? "40 s 没回" : ex.Message;
            if (retry && tries <= delays.Length)
            {
                var wait = TimeSpan.FromSeconds(Math.Max(0, delays[tries - 1]));
                _logger.LogInformation("通知没发出去（{Channel}，第 {Tries} 次）：{Why}；{Wait} 后再试", name, tries, why, wait);
                _ = RetryLaterAsync(channelId, msg, tries + 1, wait, person);
                return;
            }
            _logger.LogWarning("通知没发出去（{Channel}）：{Why}", name, why);
            Log(new NotifyLogDto(_time.GetLocalNow(), msg.Event, channelId, name, msg.Title, false, why, tries));
        }
    }

    private async Task RetryLaterAsync(string channelId, NotifyMessage msg, int tries, TimeSpan wait, Person? person = null)
    {
        try
        {
            if (wait > TimeSpan.Zero) await Task.Delay(wait, _time, _stopping).ConfigureAwait(false);
            Enqueue(channelId, msg, tries, person);
        }
        catch (OperationCanceledException) { }
    }

    private ChannelSend Unpack(Ch c) => new(c.Kind, c.Name,
        c.Url == null ? null : _secrets.Unprotect(c.Url), c.SignSecret == null ? null : _secrets.Unprotect(c.SignSecret), c.Mention,
        c.SmtpHost, c.SmtpPort, c.SmtpStartTls, c.SmtpUser, c.Password == null ? null : _secrets.Unprotect(c.Password), c.From, c.To, c.SmtpSsl);

    /// <summary>夜里过去了：攒着的按地方各发一条汇总。后台每 TickSeconds 看一次；测试里直接调。</summary>
    public void Tick()
    {
        Escalate();
        PausedTooLong();
        var now = _time.GetLocalNow();
        List<HeldItem> held;
        lock (_gate)
        {
            Data d;
            try { d = Load(); } catch (FlowRuntimeException) { return; }
            if (d.Held.Count == 0 || IsQuiet(d.Quiet, now)) return;
            held = d.Held;
            Save(new Data { People = d.People, Duty = d.Duty, Escalate = d.Escalate, PauseMinutes = d.PauseMinutes, Channels = d.Channels, Rules = d.Rules, Quiet = d.Quiet, Held = new(), UpdatedBy = d.UpdatedBy, UpdatedAt = d.UpdatedAt });
        }
        foreach (var g in held.SelectMany(h => h.ChannelIds.Select(c => (c, h))).GroupBy(x => x.c))
        {
            var items = g.Select(x => x.h).OrderBy(h => h.At).ToList();
            var lines = items.Take(30).Select(h => $"{h.At:MM-dd HH:mm} {h.Title}").ToList();
            if (items.Count > 30) lines.Add($"还有 {items.Count - 30} 条，到软件里看");
            Enqueue(g.Key, new NotifyMessage("digest", $"夜里攒下的 {items.Count} 条", lines, "info", now, _station()), 1);
        }
        foreach (var g in held.Where(h => h.UserIds != null).SelectMany(h => h.UserIds!.Select(u => (u, h))).GroupBy(x => x.u))
        {
            var items = g.Select(x => x.h).OrderBy(h => h.At).ToList();
            var lines = items.Take(30).Select(h => $"{h.At:MM-dd HH:mm} {h.Title}").ToList();
            if (items.Count > 30) lines.Add($"还有 {items.Count - 30} 条，到软件里看");
            SendToPeople(new[] { g.Key }, new NotifyMessage("digest", $"夜里攒下的 {items.Count} 条（给你的）", lines, "info", now, _station()));
        }
    }

    // 每条严重报警已经再提醒了几次、上次是什么时候（报警还在列表里就一直留着：恢复了又报、屏蔽了又放开都接着算，不会一下子补发好几次；Runtime 重启后从启动那一刻重新算）
    private readonly Dictionary<string, (int N, DateTimeOffset Last)> _escalated = new(StringComparer.Ordinal);

    /// <summary>
    /// 严重报警没人确认：到点再提醒一次。发到「严重报警」勾的地方 + 当班的人（勾了的话）+「再找谁」里的第几个人；
    /// 夜里也发（严重的本来就不攒）。确认了、恢复了、被屏蔽了就不再提醒。
    /// </summary>
    private void Escalate()
    {
        var now = _time.GetLocalNow();
        NotifyEscalateDto esc;
        List<Ch> targets;
        List<string> duty;
        lock (_gate)
        {
            Data d;
            try { d = Load(); } catch (FlowRuntimeException) { return; }
            esc = d.Escalate;
            var rule = d.Rules.FirstOrDefault(r => r.Event == "alarm.critical");
            var ids = rule?.ChannelIds ?? Array.Empty<string>();
            targets = d.Channels.Where(c => c.Enabled && ids.Contains(c.Id)).ToList();
            duty = rule?.ToDuty == true ? OnDuty(d.Duty, now) : new List<string>();
        }
        var active = _alarms.Active();
        var open = esc.Enabled
            ? active.Where(a => a.Priority == AlarmPriority.Critical && a.State == AlarmState.ActiveUnacked && !a.Shelved).ToList()
            : new List<AlarmDto>();
        var due = new List<(AlarmDto A, int No, int Minutes)>();
        lock (_escalated)
        {
            foreach (var k in _escalated.Keys.Where(k => active.All(a => a.Id != k)).ToList()) _escalated.Remove(k);
            foreach (var a in open)
            {
                var (done, last) = _escalated.TryGetValue(a.Id, out var e) ? e : (0, a.RaisedAt > _bornAt ? a.RaisedAt : _bornAt);
                // 隔 Minutes 才提醒一次（不管中间停了多久，一次只补一条）
                if (done >= esc.Times || now - last < TimeSpan.FromMinutes(esc.Minutes)) continue;
                _escalated[a.Id] = (done + 1, now);
                due.Add((a, done + 1, (int)Math.Floor((now - a.RaisedAt).TotalMinutes)));
            }
        }
        foreach (var (a, no, mins) in due)
        {
            var people = new List<string>(duty);
            if (esc.UserIds.Count > 0) people.Add(esc.UserIds[Math.Min(no, esc.UserIds.Count) - 1]);
            var lines = new List<string> { $"报出来 {mins} min 了，还没人在报警中心确认" };
            if (a.DeviceName != null) lines.Add("设备：" + a.DeviceName);
            if (no >= esc.Times) lines.Add("这是最后一次提醒");
            var msg = new NotifyMessage("alarm.escalate", $"还没人确认（第 {no} 次提醒）：{a.Title}", lines, "critical", now, _station());
            var used = new HashSet<string>(StringComparer.Ordinal);
            if (people.Count > 0)
            {
                var r = SendToPeople(people, msg, ignoreQuiet: true, used);
                if (r.StartsWith("没发给人", StringComparison.Ordinal) || r.Contains('；'))
                    lock (_gate) LogLocked(new NotifyLogDto(now, "alarm.escalate", "", "再提醒的人", msg.Title, false, r, 0));
            }
            foreach (var c in targets.Where(c => !used.Contains(c.Id) || !string.IsNullOrWhiteSpace(c.Mention))) Enqueue(c.Id, msg, 1);
            if (people.Count == 0 && targets.Count == 0)
                lock (_gate) LogLocked(new NotifyLogDto(now, "alarm.escalate", "", "没人确认再提醒", msg.Title, false, "没有地方发：「严重报警」没勾地方、没勾当班的人，「再找谁」也空着", 0));
            _logger.LogWarning("严重报警「{Title}」{Min} min 没人确认，第 {No} 次提醒", a.Title, mins, no);
        }
    }

    /// <summary>
    /// 停太久了：流程暂停超过 PauseMinutes 还没接着跑，按「停太久了」勾的发一次（一次暂停只发一次；接着跑了又停是新的一次）。
    /// 不是严重的事：夜里照样攒着（当班的人马上收到）。
    /// </summary>
    private void PausedTooLong()
    {
        // 「暂停中」（在等这一步做完）也算：停的时间从点暂停那一刻算；几个实验同时跑时每个单独算
        var paused = _flows.Active().Where(x => x.State is FlowRunState.Paused or FlowRunState.Pausing && x.Pause != null).ToList();
        if (paused.Count == 0) return;
        var now = _time.GetLocalNow();
        int minutes;
        lock (_gate)
        {
            Data d;
            try { d = Load(); } catch (FlowRuntimeException) { return; }
            minutes = d.PauseMinutes;
            // 现在没地方发（没勾地方、勾了当班的人但这会儿没人当班）：先不算发过，等有人了再发
            var rule = d.Rules.FirstOrDefault(x => x.Event == "run.paused");
            var any = d.Channels.Any(c => c.Enabled && (rule?.ChannelIds ?? Array.Empty<string>()).Contains(c.Id))
                || (rule?.ToDuty == true && OnDuty(d.Duty, now).Count > 0);
            if (!any) return;
        }
        foreach (var r in paused) PausedTooLong(r, r.Pause!, now, minutes);
    }

    private void PausedTooLong(FlowRunDto r, PauseInfoDto p, DateTimeOffset now, int minutes)
    {
        var since = p.At > _bornAt ? p.At : _bornAt;
        if (now - since < TimeSpan.FromMinutes(minutes)) return;
        var key = $"pause:{r.RunId}:{p.At.UtcTicks}";
        if (!Mark(key)) return;
        var lines = new List<string> { $"{p.At.ToLocalTime():HH:mm} 停下的，已经 {(int)Math.Floor((now - p.At).TotalMinutes)} min" + (p.Manual ? "，不会自己接着跑" : "") };
        lines.Add(p.Manual ? $"{p.By ?? "有人"}{(string.IsNullOrWhiteSpace(p.Where) ? "" : $"在{Cut(p.Where, 40)}")}点的暂停" : "出错以后自动停下了，还在等人选重试、跳过还是停下（运行页）");
        if (!string.IsNullOrWhiteSpace(p.Reason)) lines.Add("为什么：" + Cut(p.Reason, 200));
        lines.Add(p.KeepDevices ? "设备保持着停下时的样子" : "设备暂停了正在做的");
        Raise("run.paused", key, $"停太久了：{r.FlowName}{(r.Simulation ? "（模拟）" : "")}", lines, "warning");
    }

    public static bool IsQuiet(NotifyQuietDto q, DateTimeOffset now)
    {
        if (!q.Enabled) return false;
        if (q.Weekend && now.DayOfWeek is DayOfWeek.Saturday or DayOfWeek.Sunday) return true;
        if (ParseTime(q.Start) is not { } s || ParseTime(q.End) is not { } e || s == e) return false;
        var t = now.TimeOfDay;
        return s < e ? t >= s && t < e : t >= s || t < e;
    }

    private static TimeSpan? ParseTime(string? s) =>
        TimeSpan.TryParseExact(s?.Trim() ?? "", new[] { "h\\:mm", "hh\\:mm" }, CultureInfo.InvariantCulture, out var t) && t < TimeSpan.FromDays(1) ? t : null;

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        _stopping = stoppingToken;
        _ = TickLoopAsync(stoppingToken);
        await foreach (var job in _work.Reader.ReadAllAsync(stoppingToken).ConfigureAwait(false))
        {
            try { await job(stoppingToken).ConfigureAwait(false); }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { return; }
            catch (Exception ex) { _logger.LogError(ex, "发通知出错"); }
        }
    }

    private async Task TickLoopAsync(CancellationToken ct)
    {
        try
        {
            while (!ct.IsCancellationRequested)
            {
                _work.Writer.TryWrite(_ => { Tick(); return Task.CompletedTask; });
                await Task.Delay(TimeSpan.FromSeconds(Math.Max(5, _options.CurrentValue.TickSeconds)), _time, ct).ConfigureAwait(false);
            }
        }
        catch (OperationCanceledException) { }
    }

    public override void Dispose()
    {
        _alarms.Changed -= OnAlarm;
        _interactions.Requested -= OnInteraction;
        _flows.RunChanged -= OnRun;
        if (_doe != null) _doe.Changed -= OnDoe;
        _reviews.Happened -= OnReview;
        if (_flows.Notifier == OnFlowNotice) _flows.Notifier = null;
        base.Dispose();
    }

    // ───────────── 小工具 ─────────────

    private void Log(NotifyLogDto e)
    {
        lock (_gate) LogLocked(e);
    }

    private void LogLocked(NotifyLogDto e)
    {
        _recent.Add(e);
        if (_recent.Count > 100) _recent.RemoveRange(0, _recent.Count - 100);
    }

    /// <summary>「qyapi.weixin.qq.com …a1b2」：认得出是哪一个，又看不到密钥。</summary>
    private static string Hint(string url)
    {
        var u = new Uri(url);
        var tail = (u.PathAndQuery.TrimEnd('/'));
        return tail.Length >= 12 ? $"{u.Host} …{tail[^4..]}" : u.Host;
    }

    /// <summary>地址：http(s)，不能带用户名密码；http 只给本机和局域网（机器人地址里有密钥，不能明文走公网）。机器人的 key 在问号后面，所以问号可以有。</summary>
    private static string CheckUrl(string raw)
    {
        var url = raw.Trim();
        if (url.Length > 1000) throw FlowRuntimeException.BadRequest("地址太长了");
        if (!Uri.TryCreate(url, UriKind.Absolute, out var u) || u.Scheme is not ("http" or "https"))
            throw FlowRuntimeException.BadRequest("地址要是 http:// 或 https:// 开头的网址");
        if (!string.IsNullOrEmpty(u.UserInfo)) throw FlowRuntimeException.BadRequest("地址里不要带用户名密码");
        if (System.Net.IPAddress.TryParse(u.Host.Trim('[', ']'), out var ip) && (ip.IsIPv6LinkLocal || ip.GetAddressBytes() is [169, 254, ..] || ip.Equals(System.Net.IPAddress.Any) || ip.Equals(System.Net.IPAddress.IPv6Any)))
            throw FlowRuntimeException.BadRequest("这个地址不能用（本机链路地址）");
        if (u.Scheme == "http" && !IsLocalHost(u.Host)) throw FlowRuntimeException.BadRequest("公网地址要用 https://（http 只给本机、局域网用）");
        return url;
    }

    private static bool IsLocalHost(string host)
    {
        if (host is "localhost" || host.EndsWith(".local", StringComparison.OrdinalIgnoreCase)) return true;
        if (!System.Net.IPAddress.TryParse(host.Trim('[', ']'), out var ip)) return false;
        if (System.Net.IPAddress.IsLoopback(ip)) return true;
        var b = ip.GetAddressBytes();
        return b.Length == 4 && (b[0] == 10 || (b[0] == 172 && b[1] >= 16 && b[1] <= 31) || (b[0] == 192 && b[1] == 168));
    }

    private static bool IsMail(string s)
    {
        if (s.Length is 0 or > 200 || s.Contains(' ') || !s.Contains('@')) return false;
        try { return new MailAddress(s).Address == s; } catch (FormatException) { return false; }
    }

    private static string Cut(string s, int n) => s.Length <= n ? s : s[..n] + "…";

    private string PathOf()
    {
        var f = _options.CurrentValue.File;
        return Path.IsPathRooted(f) ? f : Path.Combine(AppContext.BaseDirectory, f);
    }

    private Data Load()
    {
        if (_data != null) return _data;
        var path = PathOf();
        if (!File.Exists(path)) return _data = new Data();
        try
        {
            return _data = JsonSerializer.Deserialize<Data>(File.ReadAllText(path), Json) ?? new Data();
        }
        catch (Exception ex) when (ex is JsonException or IOException or UnauthorizedAccessException)
        {
            _logger.LogError(ex, "通知设置读不了");
            throw FlowRuntimeException.Conflict("通知设置文件读不了：" + ex.Message);
        }
    }

    private void Save(Data d)
    {
        var path = PathOf();
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(path)!);
            var tmp = path + ".tmp";
            File.WriteAllText(tmp, JsonSerializer.Serialize(d, Json));
            File.Move(tmp, path, overwrite: true);
            _data = d;
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            _data = null;
            throw FlowRuntimeException.Conflict("通知设置存不进去：" + ex.Message);
        }
    }
}
