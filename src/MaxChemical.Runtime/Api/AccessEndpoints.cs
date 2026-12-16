using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Access;
using MaxChemical.Runtime.Core.Flows;

namespace MaxChemical.Runtime.Api;

/// <summary>
/// 门禁（/api/v1/access）：门禁设备、每个人的卡 / 人脸 / 有效期、下发、读卡、进出记录。
/// 看和改都要管理员（ApiGate）：加 / 改 / 删设备按「改设置」，别的按「门禁」；写操作都记审计（卡号只记后 4 位，照片不记）。
/// 接口密码不往外给；人脸照片只有管理员能取回来看（GET /people/{id}/face）。
/// </summary>
public static class AccessEndpoints
{
    public static IEndpointRouteBuilder MapAccessEndpoints(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api/v1/access");

        api.MapGet("/devices", (AccessService s) => Guard(s.Devices));
        api.MapPost("/devices", (SaveAccessDeviceRequest body, HttpContext http, AccessService s) => Guard(() =>
        {
            var d = s.SaveDevice(body, Who(http));
            http.Target($"门禁 · {d.Name}");
            http.Change($"{(d.Simulated ? "模拟门禁" : $"{d.Host}:{d.Port} · 账号 {d.UserName}")}{(d.Enabled ? "" : " · 关着")}{(string.IsNullOrEmpty(body.Password) ? "" : " · 换了密码")}");
            return d;
        }));
        api.MapDelete("/devices/{id}", (string id, HttpContext http, AccessService s) => Guard(() =>
        {
            var d = s.DeleteDevice(id);
            http.Target($"门禁 · {d.Name}");
            return d;
        }));
        api.MapPost("/devices/{id}/test", (string id, AccessService s, CancellationToken ct) => GuardAsync(() => s.TestAsync(id, ct)));
        api.MapPost("/devices/{id}/sync", (string id, HttpContext http, AccessService s, CancellationToken ct) => GuardAsync(async () =>
        {
            http.Target($"门禁 · {Name(s, id)}");
            var r = await s.FullSyncAsync(id, ct);
            http.Change($"下发 {r.Pushed} 人 · 从门禁上删 {r.Removed} 人 · 没成 {r.Failed}{(r.Note != null ? " · " + r.Note : "")}");
            return r;
        }));
        api.MapPost("/devices/{id}/read-card", (string id, AccessService s, CancellationToken ct) => GuardAsync(() => s.ReadCardAsync(id, ct)));
        api.MapPost("/devices/{id}/swipe", (string id, AccessSwipeRequest body, HttpContext http, AccessService s) => Guard(() =>
        {
            http.Target($"门禁 · {Name(s, id)}");
            http.Change(string.IsNullOrWhiteSpace(body.CardNo) ? $"刷脸 · 工号 {body.EmployeeNo}" : $"刷卡 · {Tail(body.CardNo)}");
            s.SimulateSwipe(id, body);
            return new { ok = true };
        }));

        api.MapGet("/people", (AccessService s) => Guard(s.People));
        api.MapGet("/people/{userId}", (string userId, AccessService s) => Guard(() => s.Person(userId)));
        api.MapPut("/people/{userId}", (string userId, SaveAccessPersonRequest body, HttpContext http, AccessService s, CancellationToken ct) => GuardAsync(async () =>
        {
            var before = s.Person(userId);
            http.Target($"{before.Name} · 工号 {before.EmployeeNo}");
            var after = await s.SavePersonAsync(userId, body, ct);
            var changes = new List<string>();
            foreach (var c in after.Cards.Except(before.Cards)) changes.Add($"加卡 {Tail(c)}");
            foreach (var c in before.Cards.Except(after.Cards)) changes.Add($"删卡 {Tail(c)}");
            if (before.Allowed != after.Allowed) changes.Add(after.Allowed ? "允许开门" : "不让开门");
            if (before.ValidFrom != after.ValidFrom || before.ValidTo != after.ValidTo)
                changes.Add($"有效期 {(after.ValidFrom == null && after.ValidTo == null ? "一直有效" : $"{after.ValidFrom:yyyy-MM-dd HH:mm} – {after.ValidTo:yyyy-MM-dd HH:mm}")}");
            http.Change((changes.Count == 0 ? "没改什么" : string.Join("；", changes)) + Synced(after));
            return after;
        }));
        api.MapPost("/people/{userId}/face", (string userId, SaveAccessFaceRequest body, HttpContext http, AccessService s, CancellationToken ct) => GuardAsync(async () =>
        {
            var before = s.Person(userId);
            http.Target($"{before.Name} · 工号 {before.EmployeeNo}");
            var after = await s.SaveFaceAsync(userId, body, Who(http), ct);
            http.Change((before.HasFace ? "换了人脸照片" : "录了人脸") + " · 已获书面同意" + Synced(after));
            return after;
        }));
        // 录过的照片：只给管理员看（ApiGate），不让浏览器存缓存
        api.MapGet("/people/{userId}/face", (string userId, HttpContext http, AccessService s) =>
        {
            try
            {
                var jpeg = s.Face(userId);
                if (jpeg == null) return Results.NotFound();
                http.Response.Headers.CacheControl = "no-store";
                return Results.File(jpeg, "image/jpeg");
            }
            catch (FlowRuntimeException ex) { return Results.Problem(ex.Message, statusCode: ex.Status); }
        });
        api.MapDelete("/people/{userId}/face", (string userId, HttpContext http, AccessService s, CancellationToken ct) => GuardAsync(async () =>
        {
            var before = s.Person(userId);
            http.Target($"{before.Name} · 工号 {before.EmployeeNo}");
            var after = await s.DeleteFaceAsync(userId, ct);
            http.Change("删了人脸（平台上的照片和门禁上的）" + Synced(after));
            return after;
        }));
        api.MapDelete("/people/{userId}", (string userId, HttpContext http, AccessService s, CancellationToken ct) => GuardAsync(async () =>
        {
            var before = s.Person(userId);
            http.Target($"{before.Name} · 工号 {before.EmployeeNo}");
            var after = await s.ClearPersonAsync(userId, ct);
            http.Change($"清掉 {before.Cards.Count} 张卡{(before.HasFace ? "和人脸" : "")}" + Synced(after));
            return after;
        }));
        api.MapPost("/people/{userId}/sync", (string userId, HttpContext http, AccessService s, CancellationToken ct) => GuardAsync(async () =>
        {
            var before = s.Person(userId);
            http.Target($"{before.Name} · 工号 {before.EmployeeNo}");
            await s.SyncPersonAsync(userId, true, ct);
            var after = s.Person(userId);
            http.Change("重新下发" + Synced(after));
            return after;
        }));

        api.MapGet("/records", (string? userId, string? deviceId, int? limit, AccessService s) => Guard(() => s.Records(userId, deviceId, limit ?? 100)));
        return app;
    }

    private static string Who(HttpContext http) => http.AuthSession()?.DisplayName ?? "?";

    private static string Name(AccessService s, string id) => s.Devices().FirstOrDefault(d => d.Id == id)?.Name ?? id;

    /// <summary>审计里卡号只留后 4 位。</summary>
    private static string Tail(string? card)
    {
        var c = (card ?? "").Trim();
        return c.Length <= 4 ? "尾号 " + c : "尾号 " + c[^4..];
    }

    private static string Synced(AccessPersonDto p)
        => p.Sync.Count == 0 ? "" : " → " + string.Join("、", p.Sync.Select(x => $"{x.DeviceName} {(x.State == "Synced" ? "已同步" : x.State == "Failed" ? "失败（" + x.Error + "）" : "待同步")}"));

    private static IResult Guard<T>(Func<T> action)
    {
        try { return Results.Ok(action()); }
        catch (FlowRuntimeException ex) { return Results.Problem(ex.Message, statusCode: ex.Status); }
    }

    private static async Task<IResult> GuardAsync<T>(Func<Task<T>> action)
    {
        try { return Results.Ok(await action()); }
        catch (FlowRuntimeException ex) { return Results.Problem(ex.Message, statusCode: ex.Status); }
    }
}
