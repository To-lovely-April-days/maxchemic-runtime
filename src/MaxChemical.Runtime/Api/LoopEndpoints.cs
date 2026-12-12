using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Core.Loops;

namespace MaxChemical.Runtime.Api;

/// <summary>
/// 回路「帮我调参数」的接口。做阶跃测试要往设备写，和手动发设备命令一样的权限（操作员 + 控制权），记审计；
/// 辨识历史、算建议参数只是计算，登录了就能用，不记审计。
/// </summary>
public static class LoopEndpoints
{
    public static IEndpointRouteBuilder MapLoopEndpoints(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api/v1/loop-tuning");

        // 现在这一次阶跃测试（没做过是 204）
        api.MapGet("/step-test", (LoopStepTestService tests) => tests.Status() is { } s ? Results.Ok(s) : Results.NoContent());

        api.MapPost("/step-test", (LoopStepTestRequest body, HttpContext http, LoopStepTestService tests) =>
        {
            http.Target($"{body.OutputDeviceId} · {body.OutputCommand}");
            http.Change($"{body.OutputParameter} {body.From} → {body.To}，{body.Seconds:0} 秒，看 {body.MeasureTag}");
            try { return Results.Ok(tests.Start(body, http.AuthSession()?.DisplayName)); }
            catch (FlowRuntimeException ex) { return Results.Problem(ex.Message, statusCode: ex.Status); }
        });

        api.MapPost("/step-test/cancel", (LoopStepTestService tests) => tests.Cancel() is { } s ? Results.Ok(s) : Results.NoContent());

        api.MapPost("/identify-history", (LoopHistoryIdentifyRequest body, LoopStepTestService tests) => tests.IdentifyHistory(body));

        api.MapPost("/suggest", (LoopSuggestRequest body) =>
            body.Model.Gain == 0 || double.IsNaN(body.Model.Gain)
                ? Results.Problem("模型不对：增益是 0", statusCode: StatusCodes.Status400BadRequest)
                : Results.Ok(LoopTuning.SuggestAndSimulate(body)));

        // MPC 现在能不能用（界面上算法选不选得了 MPC 看这个）
        api.MapGet("/mpc", () => MpcWorkerHost.WhyUnavailable() is { } why ? new LoopMpcStatusDto(false, why) : new LoopMpcStatusDto(true, null));

        // 拿 MPC 对着模型仿真（真的去问 MPC 小程序）
        api.MapPost("/simulate-mpc", (LoopMpcSimRequest body, MpcWorkerHost mpc) =>
        {
            if (body.Model.Gain == 0 || double.IsNaN(body.Model.Gain)) return Results.Problem("模型不对：增益是 0", statusCode: StatusCodes.Status400BadRequest);
            if (!(body.OutputMin < body.OutputMax)) return Results.Problem("回路的输出范围还没填", statusCode: StatusCodes.Status400BadRequest);
            try { return Results.Ok(LoopTuning.SimulateMpc(mpc, body)); }
            catch (Exception ex) when (ex is AlgorithmFailedException or InvalidOperationException)
            {
                return Results.Problem(ex.Message, statusCode: StatusCodes.Status409Conflict);
            }
        });

        return app;
    }
}
