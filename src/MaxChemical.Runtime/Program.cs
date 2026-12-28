using Microsoft.AspNetCore.DataProtection;
using System.Text.Json.Serialization;
using MaxChemical.Contracts;
using MaxChemical.Logging;
using MaxChemical.Runtime.Api;
using MaxChemical.Runtime.Core;
using MaxChemical.Runtime.Core.Devices;
using MaxChemical.Runtime.Hubs;
using Microsoft.Extensions.Options;
using Serilog;

var builder = WebApplication.CreateBuilder(args);

// 日志：Runtime 先建好全局 Serilog logger，再告诉驱动用的 LogManager 直接用它，
// 否则第一个驱动取 logger 时 LogManager 会另建一套输出、覆盖这里的配置。
Log.Logger = new LoggerConfiguration()
    .ReadFrom.Configuration(builder.Configuration)
    .Enrich.FromLogContext()
    .WriteTo.Console(outputTemplate: "[{Timestamp:HH:mm:ss} {Level:u3}] {SourceContext}: {Message:lj}{NewLine}{Exception}")
    .WriteTo.File(Path.Combine(AppContext.BaseDirectory, "Logs", "runtime-.log"),
        rollingInterval: RollingInterval.Day,
        // 留多久按设置（数据和备份 · 日志留几天，RetentionService 删）；这里只是兜底的上限
        retainedFileCountLimit: 366,
        outputTemplate: "[{Timestamp:yyyy-MM-dd HH:mm:ss.fff zzz} {Level:u3}] {SourceContext}: {Message:lj}{NewLine}{Exception}")
    .CreateLogger();
LogManager.UseExistingLogger();
builder.Host.UseSerilog();

// 上次在设置里定了「从备份恢复」的：趁还没读任何数据，现在换上（现有的数据改名留着，见 PendingRestore）
{
    var dataFolder = builder.Configuration["Settings:DataFolder"] is { Length: > 0 } df ? df : AppContext.BaseDirectory;
    MaxChemical.Runtime.Core.Settings.PendingRestore.ApplyIfAny(dataFolder, DateTimeOffset.Now, m => Log.Warning("{Message}", m));
}

TaskScheduler.UnobservedTaskException += (_, e) =>
{
    Log.Error(e.Exception, "未观察到的任务异常");
    e.SetObserved();
};

builder.Host.UseWindowsService(o => o.ServiceName = "MaxChemical Runtime");
// 关闭时先停流程（保存检查点），再让设备进入安全态、断开（每台最多 10 秒，并行做），留足时间
builder.Services.Configure<HostOptions>(o => o.ShutdownTimeout = TimeSpan.FromSeconds(45));

builder.Services.ConfigureHttpJsonOptions(o => o.SerializerOptions.Converters.Add(new JsonStringEnumConverter()));
builder.Services.AddSignalR().AddJsonProtocol(o => o.PayloadSerializerOptions.Converters.Add(new JsonStringEnumConverter()));
builder.Services.AddSingleton(new RuntimeClock(DateTimeOffset.Now));

builder.Services.AddDeviceHost(builder.Configuration);
// 小桐的模型密钥加密存盘（State/keys；Windows 上再用 DPAPI 保护）
var keysDir = new DirectoryInfo(Path.Combine(AppContext.BaseDirectory, "State", "keys"));
var dataProtection = builder.Services.AddDataProtection().SetApplicationName("MaxChemical.Runtime").PersistKeysToFileSystem(keysDir);
if (OperatingSystem.IsWindows()) dataProtection.ProtectKeysWithDpapi();
builder.Services.AddSingleton<MaxChemical.Runtime.Core.Assistant.ISecretProtector, MaxChemical.Runtime.Assistant.DataProtectionSecrets>();
builder.Services.AddFlowRuntime(builder.Configuration);   // 要在 AddDeviceHost 之后：启动时设备已部署，关闭时先停流程
builder.Services.AddHostedService<DeviceEventBroadcaster>();
builder.Services.AddHostedService<TagBroadcaster>();
builder.Services.AddHostedService<FlowEventBroadcaster>();
builder.Services.AddHostedService<SessionBroadcaster>();
builder.Services.AddHostedService<AccessBroadcaster>();

var app = builder.Build();

app.UseAudit();         // 每个写请求做完记一条审计（架构 4.10）
app.UseApiGate();       // 先认人（登录）、再看权限、控制权、签名（架构 4.5、4.10）
app.UseDefaultFiles();
// wwwroot 放 web/ 打包出来的界面。
// index.html 每次都要问一遍有没有变（no-cache）：不然更新以后浏览器 / 桌面外壳可能还拿着旧的首页，看到的是旧界面；
// assets 下面的文件名里带内容的指纹，内容变了名字就变，可以一直缓存。
// 大屏的 3D 现场（wwwroot/cockpit）要读 .glb 模型：ASP.NET 自带的类型表里没有它，不认识的扩展名默认不给（404）。
var staticTypes = new Microsoft.AspNetCore.StaticFiles.FileExtensionContentTypeProvider();
staticTypes.Mappings[".glb"] = "model/gltf-binary";
app.UseStaticFiles(new StaticFileOptions
{
    ContentTypeProvider = staticTypes,
    OnPrepareResponse = ctx =>
    {
        var path = ctx.Context.Request.Path.Value ?? "";
        ctx.Context.Response.Headers.CacheControl = path.StartsWith("/assets/", StringComparison.OrdinalIgnoreCase)
            ? "public, max-age=31536000, immutable"
            : "no-cache";
    },
});

// 界面还没打包进来时，打开首页给一句提示（打包后 wwwroot/index.html 由上面的静态文件接管）
if (!File.Exists(Path.Combine(app.Environment.WebRootPath ?? Path.Combine(AppContext.BaseDirectory, "wwwroot"), "index.html")))
    app.MapGet("/", () => Results.Content(
        "<!doctype html><meta charset=\"utf-8\"><title>智能流程控制系统</title><p>Runtime 在跑。界面还没打包进来：在 web/ 下运行 <code>npm run build</code>，再重启 Runtime。</p>",
        "text/html; charset=utf-8"));

app.MapGet("/api/v1/status", (RuntimeClock clock, MaxChemical.Runtime.Core.Settings.SystemSettingsStore settings, IOptionsMonitor<DeviceHostOptions> devices) => new RuntimeStatus(
    Version: typeof(Program).Assembly.GetName().Version?.ToString() ?? "0.0.0",
    Station: settings.StationName,
    Simulation: devices.CurrentValue.Simulation,
    StartedAt: clock.StartedAt));

app.MapDeviceEndpoints();
app.MapFlowEndpoints();
app.MapLoopEndpoints();
app.MapProjectEndpoints();
app.MapAlarmEndpoints();
app.MapControlEndpoints();
app.MapAuthEndpoints();
app.MapHistoryEndpoints();
app.MapDataEndpoints();
app.MapSettingsEndpoints();
app.MapReviewEndpoints();
app.MapInterlockEndpoints();
app.MapQueueEndpoints();
app.MapMaterialEndpoints();
app.MapSampleEndpoints();
app.MapKineticsEndpoints();
app.MapDoeEndpoints();
app.MapAssistantEndpoints();
app.MapNotifyEndpoints();
app.MapAccessEndpoints();
app.MapHub<RuntimeHub>("/hubs/runtime");

try
{
    app.Run();
}
finally
{
    Log.CloseAndFlush();
}

public sealed record RuntimeClock(DateTimeOffset StartedAt);
