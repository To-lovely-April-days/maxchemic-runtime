using MaxChemical.Contracts;
using MaxChemical.Runtime.Hubs;
using Serilog;

var builder = WebApplication.CreateBuilder(args);

builder.Host.UseWindowsService(o => o.ServiceName = "MaxChemical Runtime");
builder.Host.UseSerilog((ctx, cfg) => cfg.ReadFrom.Configuration(ctx.Configuration).WriteTo.Console());

builder.Services.AddSignalR();
builder.Services.AddSingleton(new RuntimeClock(DateTimeOffset.Now));

var app = builder.Build();

app.UseDefaultFiles();
app.UseStaticFiles();   // wwwroot 放 web/ 打包出来的界面

app.MapGet("/api/v1/status", (RuntimeClock clock, IConfiguration cfg) => new RuntimeStatus(
    Version: typeof(Program).Assembly.GetName().Version?.ToString() ?? "0.0.0",
    Station: cfg["Runtime:Station"] ?? "未命名工作站",
    Simulation: cfg.GetValue("Runtime:Simulation", true),
    StartedAt: clock.StartedAt));

app.MapHub<RuntimeHub>("/hubs/runtime");

app.Run();

public sealed record RuntimeClock(DateTimeOffset StartedAt);
