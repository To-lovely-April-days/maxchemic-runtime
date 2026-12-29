using System.Net;
using System.Text;
using System.Text.Json;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Accounts;
using MaxChemical.Runtime.Core.Audit;
using MaxChemical.Runtime.Core.Control;

namespace MaxChemical.Runtime.Api;

/// <summary>一个写接口是什么：要什么权限、要不要控制权、审计里叫什么。</summary>
public sealed record RouteInfo(string Key, WriteKind Kind, ControlScope? Scope, string Action, bool Audit = true);

/// <summary>
/// 所有 /api/v1 和 /hubs 请求先过这里（架构 4.5、4.10）：
/// 1. 认人：Authorization: Bearer &lt;token&gt;（实时连接也可以用 ?access_token=）。没登录 401「先登录」。
///    不用登录的：/auth/status、/auth/setup、/auth/login、/status、/system/health；急停在现场工作站上不登录也能按。
/// 2. 写操作：必须先改密码的只能改密码；角色不够 403「没有这个权限」；控制权不在你这 403「没有控制权」；
///    要写原因的没写 400；要签名的核对签名密码（没设 409、不对 403、锁住 423、没给 428）。
/// 3. AuditMiddleware 在外面一层，把每个写请求的结果记进审计。
/// 拒绝时的 problem 带 code，界面按它分辨：login-required、no-permission、no-control、must-change-password、
/// reason-required、sign-required、sign-password-not-set、sign-wrong、sign-locked。
/// </summary>
public static class ApiGate
{
    public const string SessionKey = "mc.session";
    public const string BodyKey = "mc.body";
    public const string SignatureKey = "mc.signature";
    public const string RouteKey = "mc.route";

    public static SessionInfo? AuthSession(this HttpContext http) => http.Items.TryGetValue(SessionKey, out var s) ? s as SessionInfo : null;

    public static SessionInfo RequireSession(this HttpContext http)
        => http.AuthSession() ?? throw new AuthException(401, "login-required", "先登录", "先登录");

    public static Origin OriginOf(HttpContext http)
    {
        var ip = http.Connection.RemoteIpAddress;
        var isField = ip == null || IPAddress.IsLoopback(ip);
        var ipText = ip == null ? "本机" : (ip.IsIPv4MappedToIPv6 ? ip.MapToIPv4() : ip).ToString();
        var terminal = http.Request.Headers["X-Terminal-Id"].FirstOrDefault();
        if (string.IsNullOrWhiteSpace(terminal) || terminal.Length > 64) terminal = null;
        return new Origin(isField, ipText, terminal);
    }

    /// <summary>请求正文里的一个字符串字段（已经由网关读过的 JSON）。</summary>
    public static string? BodyString(this HttpContext http, string name)
    {
        if (!http.Items.TryGetValue(BodyKey, out var b) || b is not JsonElement { ValueKind: JsonValueKind.Object } body) return null;
        foreach (var p in body.EnumerateObject())
            if (string.Equals(p.Name, name, StringComparison.OrdinalIgnoreCase) && p.Value.ValueKind == JsonValueKind.String)
                return p.Value.GetString();
        return null;
    }

    public static bool? BodyBool(this HttpContext http, string name)
    {
        if (!http.Items.TryGetValue(BodyKey, out var b) || b is not JsonElement { ValueKind: JsonValueKind.Object } body) return null;
        foreach (var p in body.EnumerateObject())
            if (string.Equals(p.Name, name, StringComparison.OrdinalIgnoreCase) && p.Value.ValueKind is JsonValueKind.True or JsonValueKind.False)
                return p.Value.GetBoolean();
        return null;
    }

    public static IResult Problem(int status, string code, string title, string detail)
        => Results.Problem(detail, statusCode: status, title: title, extensions: new Dictionary<string, object?> { ["code"] = code });

    public static IResult Problem(AuthException ex) => Problem(ex.Status, ex.Code, ex.Title, ex.Message);

    private static bool Anonymous(string method, string p)
        => p is "auth/status" or "auth/setup" or "auth/login" or "system/health" || (p == "status" && HttpMethods.IsGet(method));

    public static IApplicationBuilder UseApiGate(this IApplicationBuilder app)
        => app.Use(async (http, next) =>
        {
            var req = http.Request;
            var isApi = req.Path.StartsWithSegments("/api/v1", out var rest);
            var isHub = req.Path.StartsWithSegments("/hubs");
            if (!isApi && !isHub)
            {
                await next();
                return;
            }

            var origin = OriginOf(http);
            var accounts = http.RequestServices.GetRequiredService<AccountService>();
            string? token = null;
            var auth = req.Headers.Authorization.FirstOrDefault();
            if (auth != null && auth.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase)) token = auth[7..].Trim();
            else if (isHub) token = req.Query["access_token"].FirstOrDefault();
            var session = accounts.Authenticate(token, origin);
            if (session != null) http.Items[SessionKey] = session;

            if (isHub)
            {
                if (session == null)
                {
                    await Problem(401, "login-required", "先登录", "先登录").ExecuteAsync(http);
                    return;
                }
                await next();
                return;
            }

            // 路由不分大小写（/Audit 和 /audit 是同一个接口），判断权限时也一样：一律按小写判断，免得换个大小写就绕过去
            var p = (rest.Value ?? "").Trim('/').ToLowerInvariant();
            var write = !(HttpMethods.IsGet(req.Method) || HttpMethods.IsHead(req.Method) || HttpMethods.IsOptions(req.Method));
            if (Anonymous(req.Method, p))
            {
                if (write) await ReadBodyAsync(http, p);
                await next();
                return;
            }

            if (!write)
            {
                if (session == null)
                {
                    await Problem(401, "login-required", "先登录", "先登录").ExecuteAsync(http);
                    return;
                }
                var readKey = p.StartsWith("audit", StringComparison.Ordinal) ? Permissions.AuditRead
                    : p == "users" || p.StartsWith("users/", StringComparison.Ordinal) ? Permissions.UserManage
                    // 门禁：卡号、进出记录只给管理员看
                    : p == "access" || p.StartsWith("access/", StringComparison.Ordinal) ? Permissions.AccessManage
                    // 数据目录、插件目录、系统版本这些只给管理员看
                    : p.StartsWith("system/", StringComparison.Ordinal) ? Permissions.SystemSettings
                    : Permissions.View;
                if (Permissions.Refuse(session.Role, readKey) is { } no)
                {
                    await Problem(403, "no-permission", "没有这个权限", no).ExecuteAsync(http);
                    return;
                }
                await next();
                return;
            }

            await ReadBodyAsync(http, p);
            var route = Classify(req.Method, p, http);
            http.Items[RouteKey] = route;

            if (session == null)
            {
                // 安全第一：现场工作站上没登录也能急停
                if (route.Key == Permissions.EmergencyStop && origin.IsField)
                {
                    await next();
                    return;
                }
                await Problem(401, "login-required", "先登录", "先登录").ExecuteAsync(http);
                return;
            }

            if (session.MustChangePassword && !p.StartsWith("auth/", StringComparison.Ordinal) && route.Key != Permissions.EmergencyStop)
            {
                await Problem(403, "must-change-password", "先改密码", "你用的是一次性密码：先改一个自己的密码再操作").ExecuteAsync(http);
                return;
            }

            if (Permissions.Refuse(session.Role, route.Key) is { } refusal)
            {
                await Problem(403, "no-permission", "没有这个权限", refusal).ExecuteAsync(http);
                return;
            }

            var control = http.RequestServices.GetRequiredService<ControlService>();
            if (control.Check(ControlEndpoints.CallerOf(http), route.Kind, route.Scope) is { } why)
            {
                await Problem(403, "no-control", "没有控制权", why).ExecuteAsync(http);
                return;
            }

            if (Permissions.NeedsReason(route.Key) && string.IsNullOrWhiteSpace(http.BodyString("reason")))
            {
                await Problem(400, "reason-required", "要写原因", "写一下为什么（会记进审计）").ExecuteAsync(http);
                return;
            }

            if (Permissions.NeedsSign(route.Key))
            {
                var (password, meaning) = SignatureOf(http);
                try
                {
                    accounts.VerifySignature(session.UserId, password);
                }
                catch (AuthException ex)
                {
                    await Problem(ex).ExecuteAsync(http);
                    return;
                }
                http.Items[SignatureKey] = new AuditSignatureDto(meaning, session.Name);
            }

            await next();
        });

    private static (string? Password, SignatureMeaning Meaning) SignatureOf(HttpContext http)
    {
        if (!http.Items.TryGetValue(BodyKey, out var b) || b is not JsonElement { ValueKind: JsonValueKind.Object } body) return (null, SignatureMeaning.Execute);
        foreach (var p in body.EnumerateObject())
        {
            if (!string.Equals(p.Name, "signature", StringComparison.OrdinalIgnoreCase) || p.Value.ValueKind != JsonValueKind.Object) continue;
            string? password = null;
            var meaning = SignatureMeaning.Execute;
            foreach (var q in p.Value.EnumerateObject())
            {
                if (string.Equals(q.Name, "password", StringComparison.OrdinalIgnoreCase) && q.Value.ValueKind == JsonValueKind.String) password = q.Value.GetString();
                if (string.Equals(q.Name, "meaning", StringComparison.OrdinalIgnoreCase) && q.Value.ValueKind == JsonValueKind.String
                    && Enum.TryParse<SignatureMeaning>(q.Value.GetString(), true, out var m)) meaning = m;
            }
            return (password, meaning);
        }
        return (null, SignatureMeaning.Execute);
    }

    /// <summary>小的 JSON 正文先读一遍（签名、原因、选的哪个选项），接口照样能再读。项目存档、部署这类大正文不读。</summary>
    private static async Task ReadBodyAsync(HttpContext http, string p)
    {
        var req = http.Request;
        // 存档很大，不在这里读；流程审核的几个请求（要签名）照常读
        if ((p.StartsWith("projects", StringComparison.Ordinal) && !p.Contains("/review/", StringComparison.Ordinal)) || p is "deployment" or "flows/validate") return;
        if (req.ContentLength is 0 || req.ContentLength > 256 * 1024) return;
        if (!req.HasJsonContentType()) return;
        req.EnableBuffering();
        try
        {
            using var doc = await JsonDocument.ParseAsync(req.Body);
            http.Items[BodyKey] = doc.RootElement.Clone();
        }
        catch (JsonException) { /* 格式不对的交给接口本身报错 */ }
        finally
        {
            req.Body.Position = 0;
        }
    }

    /// <summary>写接口 → 权限、控制权、审计里的名字。</summary>
    public static RouteInfo Classify(string method, string p, HttpContext? http = null)
    {
        p = p.ToLowerInvariant();
        var parts = p.Split('/');
        var post = HttpMethods.IsPost(method);
        var put = HttpMethods.IsPut(method);
        var delete = HttpMethods.IsDelete(method);
        RouteInfo R(string key, WriteKind kind, string action, ControlScope? scope = null, bool audit = true) => new(key, kind, scope, action, audit);

        switch (parts[0])
        {
            case "emergency-stop":
                return R(Permissions.EmergencyStop, WriteKind.None, "急停");
            case "loop-tuning":
                // 回路「帮我调参数」：阶跃测试要往设备写（和手动发命令一样）；辨识、算建议只是计算
                return p switch
                {
                    "loop-tuning/step-test" => R(Permissions.DeviceOperate, WriteKind.Operate, "回路阶跃测试"),
                    "loop-tuning/step-test/cancel" => R(Permissions.DeviceOperate, WriteKind.Operate, "取消回路阶跃测试"),
                    _ => R(Permissions.View, WriteKind.None, "算回路参数", audit: false),
                };
            case "flows" when p == "flows/validate":
                return R(Permissions.View, WriteKind.None, "校验流程", audit: false);
            case "auth":
                return R(Permissions.View, WriteKind.None, (parts.Length > 1 ? parts[1] : "") switch
                {
                    "setup" => "建第一个管理员",
                    "login" => "登录",
                    "logout" => "退出登录",
                    "unlock" => "解锁",
                    "password" => "改登录密码",
                    "sign-password" => "设签名密码",
                    _ => "账号操作",
                });
            case "users":
                return R(Permissions.UserManage, WriteKind.None, parts.Length switch
                {
                    1 when post => "加人",
                    2 when put => "改账号资料",
                    3 when parts[2] == "role" => "改角色",
                    3 when parts[2] == "reset" => "重设密码",
                    3 when parts[2] == "disable" => "停用账号",
                    3 when parts[2] == "enable" => "启用账号",
                    _ => "管理账号",
                });
            case "access":
                // 加 / 改 / 删门禁设备和改设置一样（只能在现场）；绑卡、人脸、下发是管理员在哪都能做，都记审计
                if (parts.Length >= 2 && parts[1] == "devices")
                {
                    if (parts.Length == 2) return R(Permissions.SystemSettings, WriteKind.Edit, "加 / 改门禁");
                    if (parts.Length == 3) return R(Permissions.SystemSettings, WriteKind.Edit, delete ? "删门禁" : "改门禁");
                    return parts[3] switch
                    {
                        "test" => R(Permissions.AccessManage, WriteKind.None, "试连门禁", audit: false),
                        "sync" => R(Permissions.AccessManage, WriteKind.None, "门禁全量同步"),
                        "read-card" => R(Permissions.AccessManage, WriteKind.None, "门禁读卡", audit: false),
                        "swipe" => R(Permissions.AccessManage, WriteKind.None, "模拟门禁刷一下"),
                        _ => R(Permissions.AccessManage, WriteKind.None, "门禁操作"),
                    };
                }
                if (parts.Length >= 3 && parts[1] == "people")
                    return R(Permissions.AccessManage, WriteKind.None, parts.Length == 4 && parts[3] == "face" ? (delete ? "删门禁人脸" : "录门禁人脸")
                        : parts.Length == 4 && parts[3] == "sync" ? "重新下发到门禁" : delete ? "清掉门禁信息" : "改门禁的卡和有效期");
                return R(Permissions.AccessManage, WriteKind.None, "门禁操作");
            case "control":
                var c = parts.Length > 1 ? parts[^1] : "";
                return c switch
                {
                    "ask" => R(Permissions.ControlAsk, WriteKind.None, "申请控制"),
                    "cancel" => R(Permissions.View, WriteKind.None, "撤回控制申请"),
                    "release" => R(Permissions.View, WriteKind.None, "交回控制"),
                    "grant" => R(Permissions.ControlAnswer, WriteKind.None, "同意远程控制"),
                    "deny" => R(Permissions.ControlAnswer, WriteKind.None, "没同意远程控制"),
                    "take-back" => R(Permissions.ControlAnswer, WriteKind.None, "收回控制"),
                    _ => R(Permissions.ControlAnswer, WriteKind.None, "控制权操作"),
                };
            case "projects":
                if (parts.Length == 3 && parts[2] == "deploy") return R(Permissions.Deploy, WriteKind.Operate, "部署项目");
                if (parts.Length == 4 && parts[2] == "review")
                    return parts[3] switch
                    {
                        "submit" => R(Permissions.FlowSubmit, WriteKind.Edit, "提交流程审核"),
                        "publish" => R(Permissions.FlowPublish, WriteKind.None, "批准发布流程"),
                        "return" => R(Permissions.FlowPublish, WriteKind.None, "退回流程审核"),
                        "withdraw" => R(Permissions.ProjectEdit, WriteKind.Edit, "撤回流程审核"),
                        "reply" => R(Permissions.ProjectEdit, WriteKind.None, "回复审核意见"),
                        "discard" => R(Permissions.ProjectEdit, WriteKind.Edit, "放弃草稿的改动"),
                        _ => R(Permissions.ProjectEdit, WriteKind.Edit, "流程审核"),
                    };
                if (post && parts.Length == 1) return R(Permissions.ProjectEdit, WriteKind.Edit, "新建项目");
                if (post && p == "projects/import") return R(Permissions.ProjectEdit, WriteKind.Edit, "导入项目文件");
                if (put) return R(Permissions.ProjectEdit, WriteKind.Edit, "保存项目");
                if (delete) return R(Permissions.ProjectEdit, WriteKind.Edit, "删除项目");
                break;
            case "project-samples":
                return R(Permissions.ProjectEdit, WriteKind.Edit, "从示例复制项目");
            case "deployment":
                return R(Permissions.Deploy, WriteKind.Operate, "部署项目");
            case "runs":
                if (parts.Length == 1) return R(Permissions.RunOperate, WriteKind.Operate, "开始流程");
                if (parts.Length == 3)
                    switch (parts[2])
                    {
                        case "pause": return R(Permissions.RunOperate, WriteKind.Scoped, "暂停流程", ControlScope.PauseResume);
                        case "pause-reason": return R(Permissions.RunOperate, WriteKind.Scoped, "补暂停原因", ControlScope.PauseResume);
                        case "resume": return R(Permissions.RunOperate, WriteKind.Scoped, "接着跑", ControlScope.PauseResume);
                        case "stop": return R(Permissions.RunStop, WriteKind.Scoped, "停止整个流程", ControlScope.Stop);
                    }
                break;
            case "interactions" when parts.Length == 3 && parts[2] == "respond":
                // 回复里选「停止」「中止」「安全停止」的，算停止整个流程（要签名、写原因）
                var option = http?.BodyString("optionId");
                return option is "stop" or "abort" or "safe-stop"
                    ? R(Permissions.RunStop, WriteKind.Scoped, "停止整个流程", ControlScope.Stop)
                    : R(Permissions.Respond, WriteKind.Scoped, "回复等待", ControlScope.Respond);
            case "devices" when parts.Length >= 3:
                return parts[2] switch
                {
                    "commands" => R(Permissions.DeviceOperate, WriteKind.Operate, "发设备命令"),
                    "connect" => R(Permissions.DeviceOperate, WriteKind.Operate, "连接设备"),
                    "disconnect" => R(Permissions.DeviceOperate, WriteKind.Operate, "断开设备"),
                    "load" => R(Permissions.DeviceOperate, WriteKind.Operate, "把设备建出来调试"),
                    "unload" => R(Permissions.DeviceOperate, WriteKind.Operate, "卸掉画布上删掉的设备"),
                    "simulation" => R(Permissions.DeviceOperate, WriteKind.Operate, "切换设备的模拟 / 真机"),
                    "safe-state" => R(Permissions.DeviceOperate, WriteKind.Operate, "让设备进入安全状态"),
                    "usage" when parts.Length >= 4 && parts[3] == "clear-attention" => R(Permissions.DeviceOperate, WriteKind.Operate, "确认「要人看」的设备"),
                    "usage" => R(Permissions.DeviceUsage, WriteKind.Edit, "改设备怎么用"),
                    _ => R(Permissions.DeviceOperate, WriteKind.Operate, "操作设备"),
                };
            case "experiments" when p == "experiments/batch-report":
                return R(Permissions.View, WriteKind.None, "批量导出实验报告");
            case "experiments" when parts.Length == 3:
                return parts[2] switch
                {
                    "notes" => R(Permissions.HistoryNote, WriteKind.None, "补实验备注"),
                    "sign" => R(Permissions.HistorySign, WriteKind.None, "在实验报告上签名"),
                    "results" => R(Permissions.HistoryNote, WriteKind.None, "填实验结果"),
                    "read-file" => R(Permissions.HistoryNote, WriteKind.None, "读实验结果文件", audit: false),
                    "report" => R(Permissions.View, WriteKind.None, "导出实验报告"),
                    _ => R(Permissions.HistoryNote, WriteKind.None, "实验记录操作"),
                };
            case "interlocks":
                if (p == "interlocks/test") return R(Permissions.View, WriteKind.None, "试一下联锁", audit: false);
                // 全部测试不动设备、不改联锁表：工艺员就能做，不要签名、不要控制权
                if (p == "interlocks/test-all") return R(Permissions.InterlockTest, WriteKind.None, "联锁全部测试");
                if (parts.Length == 3)
                    return parts[2] switch
                    {
                        "bypass" => R(Permissions.InterlockBypass, WriteKind.Edit, "旁路联锁"),
                        "unbypass" => R(Permissions.InterlockBypass, WriteKind.Edit, "结束联锁旁路"),
                        "reset" => R(Permissions.InterlockReset, WriteKind.Edit, "现场复位联锁"),
                        _ => R(Permissions.InterlockEdit, WriteKind.Edit, "改联锁"),
                    };
                return R(Permissions.InterlockEdit, WriteKind.Edit, delete ? "删联锁" : "改联锁");
            case "assistant":
                // 问小桐：登录了就能问（只读：模型不能动设备）；改模型、密钥要管理员、只能在现场
                if (p == "assistant/chat") return R(Permissions.View, WriteKind.None, "问小桐");
                // 帮你写流程：只回草稿，不改项目（放进流程、存是设计器里人做的）
                if (p == "assistant/draft-flow") return R(Permissions.View, WriteKind.None, "让小桐写流程草稿");
                if (p.StartsWith("assistant/models/", StringComparison.Ordinal) && p.EndsWith("/test", StringComparison.Ordinal)) return R(Permissions.SystemSettings, WriteKind.Edit, "试一下小桐的模型");
                return R(Permissions.SystemSettings, WriteKind.Edit, delete ? "删小桐的模型" : "改小桐的设置");
            case "notify":
                // 通知：地址、密钥、发到哪只有管理员、只能在现场改
                if (p.StartsWith("notify/channels/", StringComparison.Ordinal) && p.EndsWith("/test", StringComparison.Ordinal)) return R(Permissions.SystemSettings, WriteKind.Edit, "试发一条通知");
                return R(Permissions.SystemSettings, WriteKind.Edit, delete ? "删通知的地方" : "改通知设置");
            case "doe":
                if (parts.Length == 5 && parts[2] == "trials" && parts[4] == "fill") return R(Permissions.DoeFill, WriteKind.None, "填 DOE 结果");
                // 读拖进来的分析仪文件：只读，不改 DOE（填是人点「提交」）
                if (parts.Length == 3 && parts[2] == "read-file") return R(Permissions.DoeFill, WriteKind.None, "读 DOE 结果文件", audit: false);
                if (parts.Length == 3 && parts[2] == "fill-many") return R(Permissions.DoeFill, WriteKind.None, "一次填好几次 DOE 结果");
                if (parts.Length == 5 && parts[2] == "trials" && parts[4] == "read-file") return R(Permissions.DoeFill, WriteKind.None, "读 DOE 结果文件", audit: false);
                if (parts.Length == 3 && parts[2] == "write-back") return R(Permissions.FlowSubmit, WriteKind.Edit, "DOE 写回流程并提交审核");
                if (parts.Length == 3 && parts[2] == "report") return R(Permissions.View, WriteKind.None, "导出 DOE 报告");
                if (parts.Length == 3)
                    switch (parts[2])
                    {
                        case "preview": return R(Permissions.View, WriteKind.None, "预览 DOE 修改", audit: false);
                        case "start": return R(Permissions.RunOperate, WriteKind.Operate, "开始 DOE");
                        case "resume": return R(Permissions.RunOperate, WriteKind.Operate, "DOE 接着做");
                        case "pause-after": return R(Permissions.RunOperate, WriteKind.Operate, "DOE 这次做完就暂停");
                        case "skip": return R(Permissions.RunOperate, WriteKind.Operate, "跳过 DOE 的一组");
                        case "trials": return R(Permissions.RunOperate, WriteKind.Operate, "DOE 自己加一组");
                        case "edit": return R(Permissions.DoeEdit, WriteKind.None, "改 DOE");
                        case "stop": return R(Permissions.DoeEdit, WriteKind.None, "停止 DOE");
                        case "next-round": return R(Permissions.DoeEdit, WriteKind.None, "DOE 另开一轮");
                        case "confirm": return R(Permissions.RunOperate, WriteKind.Operate, "DOE 再跑几次确认");
                    }
                return R(Permissions.DoeEdit, WriteKind.None, delete ? "删 DOE" : parts.Length == 1 ? "存 DOE" : "DOE 操作");
            case "queue":
                if (p == "queue/stop") return R(Permissions.RunStop, WriteKind.Scoped, "停止队列和正在跑的流程", ControlScope.Stop);
                return R(Permissions.RunOperate, WriteKind.Operate, p switch
                {
                    "queue/items" => "往队列里加流程",
                    "queue/doe" => "从 DOE 往队列里加几次",
                    "queue/order" => "换队列顺序",
                    "queue/start" => "开始队列",
                    "queue/hold" => "停下队列",
                    "queue/settings" => "改队列设置",
                    "queue/clear" => "清掉做完的",
                    _ when p.EndsWith("/after-previous", StringComparison.Ordinal) => "改队列里一个等不等前一个",
                    _ when delete => "从队列里拿掉",
                    _ => "排队",
                });
            case "kinetics":
                if (p == "kinetics/report") return R(Permissions.View, WriteKind.None, "导出动力学报告");
                if (p == "kinetics/preview") return R(Permissions.View, WriteKind.None, "看要导入的表格", audit: false);   // 只看一眼文件，不存东西
                return R(Permissions.KineticsEdit, WriteKind.None, p == "kinetics/fit" ? "拟合动力学" : p == "kinetics/safety" ? "算安全参数" : delete ? "删动力学数据" : "导入 / 改动力学数据");
            case "samples":
                if (parts.Length >= 2 && parts[1] == "locations") return R(Permissions.SampleLocationEdit, WriteKind.None, delete ? "删样品位置" : "加 / 改样品位置");
                return R(Permissions.SampleMove, WriteKind.None, parts.Length == 3 && parts[2] == "move" ? "移样品" : parts.Length == 3 && parts[2] == "used" ? "样品记成用完了" : parts.Length == 3 && parts[2] == "wells" ? "记孔板的孔" : "登记样品");
            case "materials":
                if (parts.Length == 3 && parts[2] == "refill") return R(Permissions.MaterialRefill, WriteKind.None, "补料");
                return R(Permissions.MaterialEdit, WriteKind.None, delete ? "删原料" : "登记 / 改原料");
            case "settings":
                // 只能在现场工作站改（比如把自动锁屏改成不锁，不能远程改）
                return R(Permissions.SystemSettings, WriteKind.Edit, "改设置");
            case "system":
                return p switch
                {
                    "system/backup" => R(Permissions.SystemSettings, WriteKind.None, "现在备份一次"),
                    // 恢复会把现在的数据整个换掉：和改设置一样只能在现场工作站做
                    "system/restore" => R(Permissions.SystemSettings, WriteKind.Edit, delete ? "取消从备份恢复" : "从备份恢复"),
                    "system/diagnostics" => R(Permissions.SystemSettings, WriteKind.None, "导出诊断信息"),
                    _ => R(Permissions.SystemSettings, WriteKind.None, "系统操作"),
                };
            case "data":
                return p switch
                {
                    "data/export" => R(Permissions.View, WriteKind.None, "导出数据"),
                    _ when delete => R(Permissions.View, WriteKind.None, "删字段组合"),
                    _ => R(Permissions.View, WriteKind.None, "存字段组合"),
                };
            case "alarms":
                if (p == "alarms/rules") return R(Permissions.AlarmRules, WriteKind.Edit, "改报警规则");
                if (p == "alarms/ack-all") return R(Permissions.AlarmAck, WriteKind.Operate, "确认全部报警");
                if (p == "alarms/silence-all") return R(Permissions.AlarmAck, WriteKind.Operate, "全部消音");
                if (parts.Length == 3)
                    switch (parts[2])
                    {
                        case "ack": return R(Permissions.AlarmAck, WriteKind.Operate, "确认报警");
                        case "silence": return R(Permissions.AlarmAck, WriteKind.Operate, "报警消音");
                        case "shelve": return R(Permissions.AlarmShelve, WriteKind.Operate, "屏蔽报警");
                        case "unshelve": return R(Permissions.AlarmShelve, WriteKind.Operate, "取消屏蔽报警");
                    }
                break;
        }
        // 没登记的写操作：按「操作员 + 控制权」处理
        return R(Permissions.RunOperate, WriteKind.Operate, "其他操作（" + method + " " + p + "）");
    }
}

/// <summary>接口往审计里补细节：对象、改了什么、换个说法（同一个请求只记一条）。</summary>
public static class AuditNote
{
    private const string Prefix = "mc.audit.";

    public static void Target(this HttpContext http, string? target) => http.Items[Prefix + "target"] = target;
    public static void Change(this HttpContext http, string? change) => http.Items[Prefix + "change"] = change;
    public static void Action(this HttpContext http, string action) => http.Items[Prefix + "action"] = action;
    public static void Reason(this HttpContext http, string? reason) => http.Items[Prefix + "reason"] = reason;
    /// <summary>没登录时（登录失败）是谁。</summary>
    public static void Who(this HttpContext http, string? name) => http.Items[Prefix + "who"] = name;
    public static void Skip(this HttpContext http) => http.Items[Prefix + "skip"] = true;

    internal static string? Get(HttpContext http, string key) => http.Items.TryGetValue(Prefix + key, out var v) ? v as string : null;
    internal static bool Skipped(HttpContext http) => http.Items.ContainsKey(Prefix + "skip");
}

/// <summary>
/// 每个写请求做完以后记一条审计（架构 4.10）：谁、在哪、做了什么、对什么、原因、改了什么、签名、结果。
/// 没让做的也记（「没让做：……」），没登录的乱请求（401）不记。写审计出错不影响请求本身。
/// </summary>
public static class AuditMiddleware
{
    public static IApplicationBuilder UseAudit(this IApplicationBuilder app)
        => app.Use(async (http, next) =>
        {
            var req = http.Request;
            if (HttpMethods.IsGet(req.Method) || HttpMethods.IsHead(req.Method) || HttpMethods.IsOptions(req.Method)
                || !req.Path.StartsWithSegments("/api/v1", out var rest))
            {
                await next();
                return;
            }

            var original = http.Response.Body;
            using var buffer = new MemoryStream();
            http.Response.Body = buffer;
            try
            {
                await next();
            }
            finally
            {
                http.Response.Body = original;
                buffer.Position = 0;
                try { Record(http, (rest.Value ?? "").Trim('/'), buffer); }
                catch (Exception ex) { http.RequestServices.GetRequiredService<ILogger<AuditLog>>().LogError(ex, "记审计出错"); }
                buffer.Position = 0;
                await buffer.CopyToAsync(original);
            }
        });

    private static void Record(HttpContext http, string p, MemoryStream response)
    {
        if (AuditNote.Skipped(http)) return;
        var route = http.Items.TryGetValue(ApiGate.RouteKey, out var r) && r is RouteInfo ri ? ri : ApiGate.Classify(http.Request.Method, p, http);
        if (!route.Audit) return;
        var status = http.Response.StatusCode;
        var session = http.AuthSession();
        var who = AuditNote.Get(http, "who");
        if (session == null && who == null && status == StatusCodes.Status401Unauthorized && !p.StartsWith("auth/", StringComparison.Ordinal)) return;

        var origin = ApiGate.OriginOf(http);
        var user = session?.AuditUser ?? new AuditUserDto(null, who ?? (origin.IsField ? "没登录（现场）" : "没登录"));
        var ok = status < 400;
        string? why = null;
        if (!ok)
        {
            why = $"出错了（{status}）";
            try
            {
                if (response.Length > 0 && response.Length < 64 * 1024)
                {
                    using var doc = JsonDocument.Parse(response.ToArray());
                    if (doc.RootElement.ValueKind == JsonValueKind.Object && doc.RootElement.TryGetProperty("detail", out var d) && d.ValueKind == JsonValueKind.String)
                        why = d.GetString();
                }
            }
            catch (JsonException) { /* 不是 JSON 就用状态码 */ }
        }
        var signature = http.Items.TryGetValue(ApiGate.SignatureKey, out var s) ? s as AuditSignatureDto : null;
        var reason = AuditNote.Get(http, "reason") ?? http.BodyString("reason");
        var target = AuditNote.Get(http, "target") ?? DefaultTarget(p);
        http.RequestServices.GetRequiredService<AuditLog>().Write(new AuditWrite(
            user, origin.Where, origin.Ip, AuditNote.Get(http, "action") ?? route.Action, target, reason,
            AuditNote.Get(http, "change"), signature, ok, why));
    }

    private static string? DefaultTarget(string p)
    {
        var parts = p.Split('/');
        if (parts[0] == "alarms" && parts.Length < 3) return null;   // alarms/rules、alarms/ack-all 没有单个对象
        return parts.Length >= 2 && parts[0] is "projects" or "devices" or "runs" or "alarms" or "users" or "interactions"
            ? Uri.UnescapeDataString(parts[1]) + (parts.Length >= 4 && parts[2] == "commands" ? " · " + Uri.UnescapeDataString(parts[3]) : "")
            : null;
    }
}
