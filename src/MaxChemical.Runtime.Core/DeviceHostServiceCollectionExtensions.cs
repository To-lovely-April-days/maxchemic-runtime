using MaxChemical.Runtime.Core.Channels;
using MaxChemical.Runtime.Core.Devices;
using MaxChemical.Runtime.Core.Flows;
using MaxChemical.Runtime.Core.Tags;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace MaxChemical.Runtime.Core;

public static class DeviceHostServiceCollectionExtensions
{
    /// <summary>注册设备宿主（驱动插件目录、设备注册表、通道、监督器、安全态）和实时数据中心（Tag Store）。</summary>
    public static IServiceCollection AddDeviceHost(this IServiceCollection services, IConfiguration configuration)
    {
        services.Configure<DeviceHostOptions>(configuration.GetSection(DeviceHostOptions.Section));
        services.Configure<ChannelOptions>(configuration.GetSection(ChannelOptions.Section));

        services.AddSingleton<ChannelManager>();
        services.AddSingleton<DevicePluginCatalog>();
        services.AddSingleton<DeviceInstanceFactory>();
        services.AddSingleton<DeviceModeStore>(sp => new DeviceModeStore(sp.GetRequiredService<IOptionsMonitor<DeviceHostOptions>>(), sp.GetRequiredService<ILogger<DeviceModeStore>>()));
        services.AddSingleton<DeviceRegistry>();
        services.AddSingleton<IDeviceRegistry>(sp => sp.GetRequiredService<DeviceRegistry>());
        services.AddSingleton<DeviceSupervisor>();
        // 控制回路：安全态服务（设备进安全态前先停往它写的回路）和流程运行时用的是同一个
        services.AddSingleton<Loops.ControlLoopService>(sp => new Loops.ControlLoopService(
            sp.GetRequiredService<TagStore>(), sp.GetRequiredService<Microsoft.Extensions.Logging.ILogger<Loops.ControlLoopService>>(),
            sp.GetService<TimeProvider>())
        {
            // MPC 小程序（Python + do-mpc）：选了 MPC 的回路开始调的时候才起
            Mpc = sp.GetRequiredService<Loops.MpcWorkerHost>(),
        });
        services.AddSingleton<Loops.MpcWorkerHost>();
        // 回路要测「读数的变化速度」时把它算出来、当读数发出去（看现在部署着的项目里有哪些）
        services.AddHostedService(sp => new Loops.RateTagService(sp.GetRequiredService<TagStore>(),
            () => sp.GetRequiredService<FlowRuntime>().GetDeployedArchive()?.ControlLoops ?? (IEnumerable<MaxChemical.Contracts.ControlLoopDefinition>)Array.Empty<MaxChemical.Contracts.ControlLoopDefinition>(),
            sp.GetRequiredService<Microsoft.Extensions.Logging.ILogger<Loops.RateTagService>>(), sp.GetService<TimeProvider>()));
        services.AddSingleton<SafeStateService>();
        services.AddSingleton<ISafeStateRunner>(sp => sp.GetRequiredService<SafeStateService>());
        services.AddHostedService<DeviceHostService>();

        // 实时数据中心。桥接服务要排在 DeviceHostService 后面：它启动时设备已经部署好了
        services.Configure<TagOptions>(configuration.GetSection(TagOptions.Section));
        services.AddSingleton<TagStore>();
        services.AddHostedService<DeviceTagBridge>();
        return services;
    }

    /// <summary>注册流程运行时（架构 4.4）。要在 AddDeviceHost 之后调用：启动时设备已经部署好，关闭时先于设备宿主停下。</summary>
    public static IServiceCollection AddFlowRuntime(this IServiceCollection services, IConfiguration configuration)
    {
        services.Configure<FlowOptions>(configuration.GetSection(FlowOptions.Section));
        services.TryAddSingleton(TimeProvider.System);
        services.AddSingleton<IFlowDevices, RegistryFlowDevices>();
        services.AddSingleton<InteractionManager>();
        services.AddSingleton<CheckpointStore>();
        services.AddSingleton<ResourceArbiter>();
        services.AddSingleton<DeviceUsageStore>(sp => new DeviceUsageStore(sp.GetRequiredService<TimeProvider>(),
            sp.GetRequiredService<Microsoft.Extensions.Logging.ILogger<DeviceUsageStore>>()));
        services.AddSingleton<FlowRuntime>();
        services.AddSingleton<FlowValidator>();
        services.AddSingleton<ManualCommandService>();
        services.AddSingleton<DeviceDebugService>();
        services.AddSingleton<Loops.LoopStepTestService>(sp => new Loops.LoopStepTestService(
            sp.GetRequiredService<TagStore>(), sp.GetRequiredService<ManualCommandService>(),
            sp.GetRequiredService<Microsoft.Extensions.Logging.ILogger<Loops.LoopStepTestService>>(), sp.GetService<TimeProvider>()));

        services.Configure<Alarms.AlarmOptions>(configuration.GetSection(Alarms.AlarmOptions.Section));
        services.AddSingleton<Alarms.AlarmService>();
        services.AddHostedService(sp => sp.GetRequiredService<Alarms.AlarmService>());
        services.Configure<Interlocks.InterlockOptions>(configuration.GetSection(Interlocks.InterlockOptions.Section));
        services.AddSingleton<Interlocks.InterlockService>();
        services.AddHostedService(sp => sp.GetRequiredService<Interlocks.InterlockService>());

        services.Configure<Control.ControlOptions>(configuration.GetSection(Control.ControlOptions.Section));
        services.AddSingleton<Control.ControlService>();
        services.AddHostedService(sp => sp.GetRequiredService<Control.ControlService>());
        // 数据记录（架构 4.7）：在 FlowRuntimeHost 之前注册——先订阅（启动时的恢复也要记），关闭时后停（流程最后的状态也要写进去）
        services.Configure<History.HistoryOptions>(configuration.GetSection(History.HistoryOptions.Section));
        services.AddSingleton<History.HistoryWriter>();
        services.AddHostedService(sp => sp.GetRequiredService<History.HistoryWriter>());
        services.AddSingleton<History.DataViewStore>();
        services.Configure<Settings.SettingsOptions>(configuration.GetSection(Settings.SettingsOptions.Section));
        services.AddSingleton<Settings.SystemSettingsStore>();
        services.AddSingleton<Settings.SystemMaintenance>();
        services.AddHostedService<Settings.RetentionService>();
        services.AddSingleton<Settings.AutoBackupService>();
        services.AddHostedService(sp => sp.GetRequiredService<Settings.AutoBackupService>());
        services.AddSingleton<History.HistoryRecorder>();
        services.AddHostedService(sp => sp.GetRequiredService<History.HistoryRecorder>());
        services.AddHostedService<FlowRuntimeHost>();

        services.Configure<Projects.ProjectOptions>(configuration.GetSection(Projects.ProjectOptions.Section));
        services.AddSingleton<Projects.ProjectStore>();
        services.AddSingleton<Projects.FlowReviewStore>();
        services.AddSingleton<Projects.ProjectDeployer>();

        // 排队、原料（画板 Helm-Queue / Helm-Materials）
        services.Configure<Queue.RunQueueOptions>(configuration.GetSection(Queue.RunQueueOptions.Section));
        services.AddSingleton<Queue.RunQueueService>();
        services.AddHostedService(sp => sp.GetRequiredService<Queue.RunQueueService>());
        // 排程（OR-Tools CP-SAT）：在跑的、排着的几点开始几点做完，每台设备被谁占着
        services.AddSingleton<Schedule.SchedulePlanner>();
        services.AddHostedService(sp => sp.GetRequiredService<Schedule.SchedulePlanner>());
        services.Configure<Materials.MaterialOptions>(configuration.GetSection(Materials.MaterialOptions.Section));
        services.AddSingleton<Materials.MaterialService>();
        services.AddHostedService(sp => sp.GetRequiredService<Materials.MaterialService>());
        // 排着的流程要用多少原料、够不够（按流程里泵的流量 × 时间估）
        services.AddSingleton(sp => new Materials.MaterialNeedService(sp.GetRequiredService<Materials.MaterialService>(), sp.GetRequiredService<Queue.RunQueueService>(),
            sp.GetRequiredService<Projects.ProjectDeployer>(), sp.GetRequiredService<Flows.FlowRuntime>(), sp.GetService<Devices.DevicePluginCatalog>(),
            sp.GetRequiredService<Tags.TagStore>(), sp.GetRequiredService<TimeProvider>(), sp.GetRequiredService<Microsoft.Extensions.Logging.ILogger<Materials.MaterialNeedService>>()));
        // 反应动力学和热安全（docs/architecture/动力学和热安全.md）：拟合、安全参数在 Python 服务里算（Doe:AxUrl）
        services.Configure<Kinetics.KineticsOptions>(configuration.GetSection(Kinetics.KineticsOptions.Section));
        services.AddSingleton<Kinetics.KineticsService>(sp => new Kinetics.KineticsService(
            sp.GetRequiredService<TimeProvider>(), sp.GetRequiredService<Microsoft.Extensions.Options.IOptionsMonitor<Kinetics.KineticsOptions>>(),
            sp.GetRequiredService<Microsoft.Extensions.Options.IOptionsMonitor<Doe.DoeOptions>>(), sp.GetRequiredService<Microsoft.Extensions.Logging.ILogger<Kinetics.KineticsService>>()));

        // 样品和位置（资源调度第 5 批，画板 Helm-Samples）
        services.Configure<Samples.SampleOptions>(configuration.GetSection(Samples.SampleOptions.Section));
        services.AddSingleton<Samples.SampleService>();
        services.AddHostedService(sp => sp.GetRequiredService<Samples.SampleService>());
        services.Configure<Doe.DoeOptions>(configuration.GetSection(Doe.DoeOptions.Section));
        // DOE 出建议：Ax（services/doe，默认）或 Runtime 自己的高斯过程（Doe:Engine = builtin）
        services.AddSingleton<Doe.IDoeEngine>(sp =>
        {
            var o = sp.GetRequiredService<Microsoft.Extensions.Options.IOptions<Doe.DoeOptions>>().Value;
            return string.Equals(o.Engine, "builtin", StringComparison.OrdinalIgnoreCase)
                ? new Doe.BuiltinDoeEngine()
                : new Doe.AxDoeEngine(new HttpClient { Timeout = Timeout.InfiniteTimeSpan }, o.AxUrl);
        });
        services.AddHostedService<Doe.AxServiceHost>();
        services.AddSingleton<Doe.DoeService>();
        services.AddHostedService(sp => sp.GetRequiredService<Doe.DoeService>());
        // 小桐（设置里选模型、填密钥；ISecretProtector 由 Runtime 注册）
        services.Configure<Assistant.AssistantOptions>(configuration.GetSection(Assistant.AssistantOptions.Section));
        services.AddSingleton(_ => Assistant.ChatProviders.Default(new HttpClient { Timeout = Timeout.InfiniteTimeSpan }));
        services.AddSingleton<Assistant.AssistantService>();
        services.AddSingleton(sp => new Assistant.FlowDrafter(sp.GetRequiredService<Assistant.AssistantService>(), sp.GetRequiredService<Projects.ProjectStore>(), sp.GetService<Devices.DevicePluginCatalog>())
        {
            Channels = () =>
            {
                try { return sp.GetRequiredService<Notify.NotificationService>().Brief().Select(c => (c.Id, c.Name, c.Enabled)).ToList(); }
                catch (Flows.FlowRuntimeException) { return new List<(string, string, bool)>(); }   // 通知设置读不了：当没有地方
            },
        });
        // 通知（画板 Helm-SetNotify）：企业微信 / 钉钉 / 飞书群机器人、webhook、邮件
        services.Configure<Notify.NotifyOptions>(configuration.GetSection(Notify.NotifyOptions.Section));
        services.AddSingleton<Notify.INotifySender>(sp => new Notify.NotifySender(new HttpClient { Timeout = TimeSpan.FromSeconds(30) }, sp.GetRequiredService<TimeProvider>()));
        services.AddSingleton(sp => new Notify.NotificationService(
            sp.GetRequiredService<Alarms.AlarmService>(), sp.GetRequiredService<InteractionManager>(), sp.GetRequiredService<FlowRuntime>(),
            sp.GetRequiredService<Doe.DoeService>(), sp.GetRequiredService<Projects.FlowReviewStore>(), sp.GetRequiredService<Projects.ProjectStore>(),
            () => sp.GetRequiredService<Settings.SystemSettingsStore>().StationName,
            sp.GetRequiredService<Notify.INotifySender>(), sp.GetRequiredService<Assistant.ISecretProtector>(), sp.GetRequiredService<TimeProvider>(),
            sp.GetRequiredService<IOptionsMonitor<Notify.NotifyOptions>>(), sp.GetRequiredService<ILogger<Notify.NotificationService>>())
        {
            // 发给人：按账号找名字、手机号、邮箱（用的时候才取账号服务，免得启动时互相等）
            FindUser = id => sp.GetRequiredService<Accounts.AccountService>().GetUser(id) is { Disabled: false } u
                ? (Accounts.AccountService.DisplayName(u), u.Phone, u.Email) : null,
        });
        services.AddHostedService(sp => sp.GetRequiredService<Notify.NotificationService>());

        // 门禁接入（人脸门禁一体机）：下发人 / 卡 / 人脸、收进出记录；ISecretProtector 由 Runtime 注册
        services.Configure<Access.AccessOptions>(configuration.GetSection(Access.AccessOptions.Section));
        services.AddSingleton<Access.FakeAccessDevices>();
        services.AddSingleton<Access.IAccessClientFactory, Access.AccessClientFactory>();
        services.AddSingleton(sp => new Access.AccessService(
            sp.GetRequiredService<Access.IAccessClientFactory>(), sp.GetRequiredService<Access.FakeAccessDevices>(), sp.GetRequiredService<Assistant.ISecretProtector>(),
            sp.GetRequiredService<TimeProvider>(), sp.GetRequiredService<IOptionsMonitor<Access.AccessOptions>>(), sp.GetRequiredService<ILogger<Access.AccessService>>())
        {
            // 用的时候才取账号服务，免得启动时互相等
            Accounts = () => sp.GetRequiredService<Accounts.AccountService>().Users(),
        });
        services.AddHostedService(sp => sp.GetRequiredService<Access.AccessService>());

        // 账号、登录、签名和审计记录（架构 4.10）
        services.Configure<Audit.AuditOptions>(configuration.GetSection(Audit.AuditOptions.Section));
        services.AddSingleton<Audit.AuditLog>();
        services.AddHostedService<Audit.AuditDomainEvents>();
        services.Configure<Accounts.AuthOptions>(configuration.GetSection(Accounts.AuthOptions.Section));
        services.AddSingleton<Accounts.AccountService>();
        services.AddHostedService(sp => sp.GetRequiredService<Accounts.AccountService>());
        return services;
    }
}
