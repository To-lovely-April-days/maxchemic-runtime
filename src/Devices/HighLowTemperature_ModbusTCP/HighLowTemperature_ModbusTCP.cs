using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;

namespace HighLowTemperature_ModbusTCP
{
    [Export(typeof(IDevice))]
    public partial class HighLowTemperature_ModbusTCP : Device, IDeviceScreen
    {
        //
        private readonly ILogService _logger;


        public HighLowTemperature_ModbusTCP()
        {
            _logger = LogManager.GetLogger<HighLowTemperature_ModbusTCP>();

            Name = "高低温";
            Manufacturer = "ModbusTCP高低温设备";
            Category = DeviceCategories.PublicWorks;
            ComId = "HLT0001";
            // 设备连接管理
            ConnectionManager = DeviceConnectionManagerFactory.GetInstance();
            // 设备允许放置的区域
            AllowedRegions = new List<RegionType>()
            {
                RegionType.Feed,
                RegionType.PreHeat,
                RegionType.Reaction,
                RegionType.Quench,
                RegionType.PostProcess
            };

            ImageLocation = "pack://siteoforigin:,,,/Resources/DeviceIcon/highlowtemperature.png";

            Parameters.Variables.Add(new StringParameter("DeviceId", "HLT0001")
            {
                Options = new ObservableCollection<string>(new List<string>() { "HLT0001", "HLT0002", "HLT0003", "HLT0004" }),
                HelpText = "ModbusTCP设备ID"
            });

            InitializeCommands();
            // 只差「做哪一个」的几条指令并成一条（Device.MergeCommands）：原来的还在、还能执行，老流程不受影响
            MergeCommands("定值刷新画面", "定值模式刷新画面：启动或者停止", "动作", ("启动", "定值刷新画面启动"), ("停止", "定值刷新画面停止"));
            MergeCommands("程式刷新画面", "程式模式刷新画面：启动或者停止", "动作", ("启动", "程式刷新画面启动"), ("停止", "程式刷新画面停止"));
        }


        public string ScreenKey => "HighLowTemperatureScreen";

        /// <summary>可监控参数白名单:声明了的才出现在监控界面并被自动采集,
        /// 其余输出参数(状态/回显/上下限等)不进入监控体系;取数复用既有读命令。</summary>
        public override IReadOnlyList<CollectableParameter> CollectableParameters { get; } = new[]
        {
            new CollectableParameter("MaterialTemperature", "物料温度", "℃", source: "获取可视化数据", isKey: true),
            new CollectableParameter("OutletTemperature", "出口温度", "℃", source: "获取可视化数据"),
            new CollectableParameter("BackTemperature", "回口温度", "℃", source: "获取可视化数据"),
            new CollectableParameter("SV", "温度设定SV", "℃", source: "获取可视化数据"),
        };


        // ── Device 虚方法实现 ──

        protected override Task<bool> OnConnectAsync()
        {
            return base.OnConnectAsync();
        }

        protected override Task<bool> OnDisconnectAsync()
        {
            return base.OnDisconnectAsync();
        }


        // ── 命令包装(日志 + 异常封装) ──

        private Func<DeviceParameters, DeviceParameters> WrapAction(string commandName, Func<DeviceParameters, Task<DeviceParameters>> innerAsync)
            => WrapCommand(_logger, "[ModbusTCP高低温设备", commandName, innerAsync);

        private Func<DeviceParameters, Task<DeviceParameters>> AsyncWrapAction(
            string commandName, Func<DeviceParameters, Task<DeviceParameters>> innerAsync)
            => WrapCommandAsync(_logger, "[ModbusTCP高低温设备", commandName, innerAsync);

    }
}
