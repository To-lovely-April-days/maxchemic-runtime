using System.Globalization;
using System.Text.Json;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Alarms;
using MaxChemical.Runtime.Core.Flows;

namespace MaxChemical.Runtime.Api;

/// <summary>
/// 报警接口（架构 4.8.1）。权限由 ApiGate 查：确认要操作员，屏蔽要工艺员，改规则要管理员 + 签名（只能在现场工作站）。
/// 署名是登录的人（请求体里的 Operator 不再用）。
/// </summary>
public static class AlarmEndpoints
{
    public static IEndpointRouteBuilder MapAlarmEndpoints(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api/v1/alarms");

        // 没结束的（含屏蔽中的、恢复了还没确认的）
        api.MapGet("/active", (AlarmService alarms) => alarms.Active());
        api.MapGet("/history", (int? limit, AlarmService alarms) => alarms.History(limit ?? 200));

        api.MapPost("/{id}/ack", (string id, HttpContext http, AlarmService alarms) =>
        {
            Note(http, alarms, id);
            return Guard(() => alarms.Ack(id, Who(http)));
        });
        api.MapPost("/ack-all", (HttpContext http, AlarmService alarms) => Guard(() =>
        {
            var acked = alarms.AckAll(Who(http));
            http.Target($"{acked.Count} 条");
            return acked;
        }));
        api.MapPost("/{id}/silence", (string id, HttpContext http, AlarmService alarms) =>
        {
            Note(http, alarms, id);
            return Guard(() => alarms.Silence(id, Who(http)));
        });
        api.MapPost("/silence-all", (HttpContext http, AlarmService alarms) => Guard(() =>
        {
            var done = alarms.SilenceAll(Who(http));
            http.Target($"{done.Count} 条");
            return done;
        }));
        api.MapPost("/{id}/shelve", (string id, HttpContext http, AlarmShelveRequest body, AlarmService alarms) =>
        {
            Note(http, alarms, id);
            http.Change("屏蔽到 " + DateTimeOffset.Now.AddMinutes(body.Minutes).ToString("MM-dd HH:mm", CultureInfo.InvariantCulture));
            return Guard(() => alarms.Shelve(id, body.Reason, body.Minutes, Who(http)));
        });
        api.MapPost("/{id}/unshelve", (string id, HttpContext http, AlarmService alarms) =>
        {
            Note(http, alarms, id);
            return Guard(() => alarms.Unshelve(id, Who(http)));
        });

        // 读数报警规则（整份替换）。正文是 { "rules": [...], "reason": "…", "signature": {...} }；
        // 只给规则数组的旧写法也认，但没有签名会被 ApiGate 拦下。
        api.MapGet("/rules", (AlarmService alarms) => alarms.Rules());
        api.MapPut("/rules", async (HttpContext http, AlarmService alarms) =>
        {
            List<AlarmRuleDto>? rules;
            try
            {
                using var doc = await JsonDocument.ParseAsync(http.Request.Body);
                var root = doc.RootElement;
                var json = http.RequestServices.GetRequiredService<Microsoft.Extensions.Options.IOptions<Microsoft.AspNetCore.Http.Json.JsonOptions>>().Value.SerializerOptions;
                var list = root.ValueKind == JsonValueKind.Array ? root
                    : root.ValueKind == JsonValueKind.Object && TryProp(root, "rules", out var r) ? r
                    : default;
                rules = list.ValueKind == JsonValueKind.Array ? list.Deserialize<List<AlarmRuleDto>>(json) : null;
            }
            catch (JsonException ex)
            {
                return Results.Problem("规则读不了：" + ex.Message, statusCode: 400);
            }
            if (rules == null) return Results.Problem("要给一份规则列表", statusCode: 400);
            var before = alarms.Rules();
            return Guard(() =>
            {
                var saved = alarms.SaveRules(rules);
                var (target, change) = Diff(before, saved);
                http.Target(target);
                http.Change(change);
                return saved;
            });
        });

        return app;
    }

    private static bool TryProp(JsonElement e, string name, out JsonElement value)
    {
        foreach (var p in e.EnumerateObject())
            if (string.Equals(p.Name, name, StringComparison.OrdinalIgnoreCase)) { value = p.Value; return true; }
        value = default;
        return false;
    }

    private static string? Who(HttpContext http) => http.AuthSession()?.DisplayName;

    private static void Note(HttpContext http, AlarmService alarms, string id)
        => http.Target(alarms.Get(id) is { } a ? (a.DeviceName != null ? a.DeviceName + " " : "") + a.Title : id);

    private static string RuleText(AlarmRuleDto r)
        => $"{(r.Direction == "High" ? "上限" : "下限")} {r.Limit.ToString("0.###", CultureInfo.InvariantCulture)}"
           + (r.Enabled ? "" : "（停用）");

    /// <summary>规则前后对比：「sic1.T1 上限 85 → 80」「加了 sic1.T2 下限 10」「删了 …」。</summary>
    internal static (string Target, string? Change) Diff(IReadOnlyList<AlarmRuleDto> before, IReadOnlyList<AlarmRuleDto> after)
    {
        var changes = new List<string>();
        var old = before.ToDictionary(r => r.Id);
        foreach (var r in after)
        {
            if (!old.Remove(r.Id, out var o)) { changes.Add($"加了 {r.Tag} {RuleText(r)}"); continue; }
            var parts = new List<string>();
            if (o.Limit != r.Limit || o.Direction != r.Direction || o.Enabled != r.Enabled) parts.Add($"{RuleText(o)} → {RuleText(r)}");
            if (o.Deadband != r.Deadband) parts.Add($"死区 {o.Deadband:0.###} → {r.Deadband:0.###}");
            if (o.DelaySeconds != r.DelaySeconds) parts.Add($"延时 {o.DelaySeconds:0.#} s → {r.DelaySeconds:0.#} s");
            if (o.Priority != r.Priority) parts.Add($"级别 {o.Priority} → {r.Priority}");
            if (parts.Count > 0) changes.Add($"{r.Tag} " + string.Join("，", parts));
        }
        foreach (var o in old.Values) changes.Add($"删了 {o.Tag} {RuleText(o)}");
        return ($"报警规则（{after.Count} 条）", changes.Count == 0 ? "没有变化" : string.Join("；", changes));
    }

    private static IResult Guard<T>(Func<T> action)
    {
        try
        {
            return Results.Ok(action());
        }
        catch (FlowRuntimeException ex)
        {
            return Results.Problem(ex.Message, statusCode: ex.Status);
        }
    }
}
