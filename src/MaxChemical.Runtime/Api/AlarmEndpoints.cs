using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Alarms;
using MaxChemical.Runtime.Core.Flows;

namespace MaxChemical.Runtime.Api;

/// <summary>
/// 报警接口（架构 4.8.1）。以后加权限：确认要登录，屏蔽和改规则要权限。现在操作人由界面传（登录名）。
/// </summary>
public static class AlarmEndpoints
{
    public static IEndpointRouteBuilder MapAlarmEndpoints(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api/v1/alarms");

        // 没结束的（含屏蔽中的、恢复了还没确认的）
        api.MapGet("/active", (AlarmService alarms) => alarms.Active());
        api.MapGet("/history", (int? limit, AlarmService alarms) => alarms.History(limit ?? 200));

        api.MapPost("/{id}/ack", (string id, AlarmAckRequest? body, AlarmService alarms) => Guard(() => alarms.Ack(id, body?.Operator)));
        api.MapPost("/ack-all", (AlarmAckRequest? body, AlarmService alarms) => Guard(() => alarms.AckAll(body?.Operator)));
        api.MapPost("/{id}/shelve", (string id, AlarmShelveRequest body, AlarmService alarms) => Guard(() => alarms.Shelve(id, body.Reason, body.Minutes, body.Operator)));
        api.MapPost("/{id}/unshelve", (string id, AlarmAckRequest? body, AlarmService alarms) => Guard(() => alarms.Unshelve(id, body?.Operator)));

        // 读数报警规则（整份替换）
        api.MapGet("/rules", (AlarmService alarms) => alarms.Rules());
        api.MapPut("/rules", (List<AlarmRuleDto> rules, AlarmService alarms) => Guard(() => alarms.SaveRules(rules)));

        return app;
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
