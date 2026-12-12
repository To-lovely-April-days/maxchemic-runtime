using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Data;
using System.Diagnostics;
using System.Globalization;
using System.IO.Ports;
using System.Linq;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;

namespace PeristalticPumps_CY
{
    // 不再导出为插件（2026-12）：这是占位驱动，协议没实现——往串口写的是 GBK 文本「开启指令」之类，
    // 读数解析的是自编格式。导出的话它会作为正式设备出现在驱动列表里。代码先留着，确认没用后再删。
    // 要恢复就加回 [Export(typeof(IDevice))]，同时从测试台 DriverDiscovery.Unsafe 里处理它。
    public partial class PeristalticPumps_CY : Device, IControllableDevice, IFlowLifecycleAware
    {
        // ── 流程暂停 / 恢复 / 停止时对设备做什么 ──

        // 恢复时把暂停前的转速、加速时间、方向带回去；记账的事基类管
        protected override Task OnResumeStateAsync(DeviceActiveState state)
        {
            var resumeParams = new DeviceParameters();
            if (state.StateData is PumpStateData pumpData)
            {
                resumeParams.Variables.Add(new NumberParameter("TargetSpeed", 0, 5000, pumpData.TargetSpeed, "目标转速(RPM)"));
                resumeParams.Variables.Add(new NumberParameter("RampTime", 0, 60, pumpData.RampTime, "加速时间(秒)"));
                resumeParams.Variables.Add(new EnumParameter("Direction", typeof(PumpDirection), pumpData.Direction, "泵送方向"));
                resumeParams.Variables.Add(new BooleanParameter("EnablePulseFree", pumpData.EnablePulseFree, "启用无脉动模式"));
            }
            return RunCommandByNameAsync(!string.IsNullOrEmpty(state.ResumeCommand) ? state.ResumeCommand : state.ActivateCommand, resumeParams);
        }

        /// <summary>可监控参数白名单:声明了的才出现在监控界面并被自动采集,
        /// 其余输出参数(状态/回显/上下限等)不进入监控体系;取数复用既有读命令。</summary>
        public override IReadOnlyList<CollectableParameter> CollectableParameters { get; } = new[]
        {
            new CollectableParameter("FlowRate", "流量", "mL/min", source: "获取流量值", isKey: true),
            new CollectableParameter("Pressure", "压力", "MPa", source: "获取压力值"),
        };

        /// <summary>采集间隔(毫秒)。</summary>
        public override int AutoCollectIntervalMs => 2000;

        private SerialPort _serialPort;
        private readonly ILogService _logger;
        private bool _isRunning = false;
        private double _currentSpeed = 0;
        private double _currentFlowRate = 0;
        private double _currentPressure = 0;
        private double _currentTemperature = 25.0;
        private DateTime _startTime;
        private double _totalVolume = 0;
        private readonly object _stateLock = new object();

        // *** 状态跟踪相关字段 ***
        private readonly SemaphoreSlim _serialPortSemaphore = new SemaphoreSlim(1, 1);
        private readonly object _serialLock = new object();

        private string _lastReceivedData = string.Empty;
        // ═══════════════════════════════════════════════════════
        //  单位常量(全项目统一标准:温度=℃,流量=mL/min,压力=MPa)
        // ═══════════════════════════════════════════════════════
        private const string UnitTemperature = "℃";
        private const string UnitFlow = "mL/min";
        private const string UnitVolume = "mL";
        private const string UnitPressure = "MPa";
        private const string UnitPumpSpeed = "RPM";
        private const string UnitTimeMin = "min";
        // 响应分隔符配置
        private const string RESPONSE_DELIMITER = "\r\n"; // 根据您的设备调整
        private const int MAX_RESPONSE_LENGTH = 1024;

        // 蠕动泵状态数据类
        private class PumpStateData
        {
            public double TargetSpeed { get; set; }
            public double RampTime { get; set; }
            public PumpDirection Direction { get; set; }
            public bool EnablePulseFree { get; set; }
        }

        public PeristalticPumps_CY()
        {
            _logger = LogManager.GetLogger<PeristalticPumps_CY>();

            Name = "YT600-1J";
            Manufacturer = "蠕动泵_YT600-1J＆KZ35-13-A";
            Category = DeviceCategories.Pumps;
            ComId = "COM1"; // 这个ID需要与PLC映射中的设备ID匹配
                                   // 初始化连接管理器

            ConnectionManager = DeviceConnectionManagerFactory.GetInstance();
            AllowedRegions = new List<RegionType>()
            {
                RegionType.Feed,
                RegionType.PreHeat,
                RegionType.Reaction,
                RegionType.Quench,
                RegionType.PostProcess
            };

            ImageLocation = "pack://siteoforigin:,,,/Resources/DeviceIcon/PeristalticPumps_CY.png";

            // 添加设备参数
            Parameters.Variables.Add(new StringParameter("COM Port", "COM1")
            {
                Options = new ObservableCollection<string>(SerialPort.GetPortNames()),
                HelpText = "The COM Port that the device is connected to."
            });

            InitializeCommands();
        }
        // 枚举定义
        public enum FlowRateUnit
        {
            MLPerMin,
            LPerMin,
            MLPerSec
        }

        public enum PressureUnit
        {
            KPa,
            Bar,
            PSI,
            MPa
        }

        public enum PumpDirection
        {
            Forward,
            Reverse
        }

        public override void Initialize()
        {
            InfoLog("开始初始化蠕动泵设备");

            try
            {
                base.Initialize();

                lock (_stateLock)
                {
                    _isRunning = false;
                    _currentSpeed = 0;
                    _currentFlowRate = 0;
                    _currentPressure = 0;
                    _currentTemperature = 25.0;
                    _totalVolume = 0;
                }

                // 清空状态跟踪
                ClearActiveStates();

                InfoLog("蠕动泵设备初始化完成");
            }
            catch (Exception ex)
            {
                ErrorLog("设备初始化失败", ex);
                throw;
            }
        }

        public override void Shutdown()
        {
            InfoLog("开始关闭蠕动泵设备");

            try
            {
                var stopTask = StopAllActiveStatesAsync();
                stopTask.Wait(TimeSpan.FromSeconds(5));

                lock (_stateLock)
                {
                    if (_isRunning)
                    {
                        _isRunning = false;
                        _currentSpeed = 0;
                        InfoLog("设备运行已停止");
                    }
                }

                // *** 释放串口信号量 ***
                _serialPortSemaphore?.Dispose();

                base.Shutdown();
                InfoLog("蠕动泵设备关闭完成");
            }
            catch (Exception ex)
            {
                ErrorLog("设备关闭失败", ex);
                throw;
            }
        }

        protected override async Task<bool> OnConnectAsync()
        {
            if (_serialPort != null)
            {
                _serialPort.Close();
                _serialPort.Dispose();
                _serialPort = null;
            }

            string ?comPort = Parameters.GetValue<string>("COM Port");

            if (IsSimulationMode)
            {
                InfoLog("以仿真模式连接");
                await Task.Delay(1000);
                return true;
            }

            try
            {
                if (string.IsNullOrEmpty(comPort))
                {
                    ErrorLog("未指定COM端口");
                    return false;
                }

                InfoLog($"正在连接到 {comPort}");

                _serialPort = new SerialPort(comPort, 9600)
                {
                    DataBits = 8,
                    Parity = Parity.None,
                    StopBits = StopBits.One,
                    ReadTimeout = 3000,
                    WriteTimeout = 3000,
                    Encoding = System.Text.Encoding.GetEncoding("GBK") // 设置编码
                };

                await Task.Run(() => _serialPort.Open());

                // 等待串口稳定
                await Task.Delay(100);
                return true;
                //if (await TestConnection())
                //{
                //    InfoLog($"成功连接到 {comPort}");
                //    return true;
                //}
                //else
                //{
                //    _serialPort?.Close();
                //    _serialPort?.Dispose();
                //    _serialPort = null;
                //    ErrorLog("设备连接测试失败");
                //    return false;
                //}
            }
            catch (Exception ex)
            {
                ErrorLog($"连接失败: {ex.Message}");
                _serialPort?.Close();
                _serialPort?.Dispose();
                _serialPort = null;
                return false;
            }
        }

        protected override async Task<bool> OnDisconnectAsync()
        {
            try
            {
                // 断开前停止所有活跃状态
                await StopAllActiveStatesAsync();

                lock (_stateLock)
                {
                    if (_isRunning)
                    {
                        _isRunning = false;
                        _currentSpeed = 0;
                        _currentFlowRate = 0;
                        InfoLog("设备已停止运行");
                    }
                }

                if (_serialPort != null && _serialPort.IsOpen)
                {
                    await Task.Run(() =>
                    {
                        _serialPort.Close();
                        _serialPort.Dispose();
                    });
                    InfoLog("串口连接已关闭");
                }

                InfoLog("设备连接已断开");
                return true;
            }
            catch (Exception ex)
            {
                ErrorLog($"断开连接时发生错误: {ex.Message}");
                return false;
            }
        }

        protected override async Task<bool> OnCheckConnectionAsync()
        {
            try
            {
                if (IsSimulationMode)
                {
                    await Task.Delay(50);
                    return new Random().NextDouble() > 0.05; // 95%概率正常
                }

                if (_serialPort == null || !_serialPort.IsOpen)
                {
                    return false;
                }

                return await TestConnection();
            }
            catch (Exception ex)
            {
                ErrorLog($"检查连接状态失败: {ex.Message}");
                return false;
            }
        }

        private async Task<bool> TestConnection()
        {
            try
            {
                if (IsSimulationMode)
                {
                    await Task.Delay(100);
                    return true;
                }

                if (_serialPort == null || !_serialPort.IsOpen)
                    return false;

                // 发送测试命令
                try
                {
                    var testResponse = await SendCommandAndWaitResponseAsync("STATUS?", 2000);
                    InfoLog($"连接测试响应: {testResponse}");
                    return true;
                }
                catch (TimeoutException)
                {
                    WarnLog("连接测试超时，但串口已打开，可能设备不支持STATUS命令");
                    return true; // 串口能打开就认为连接成功
                }
                catch (Exception ex)
                {
                    ErrorLog($"连接测试失败: {ex.Message}");
                    return false;
                }
            }
            catch (Exception ex)
            {
                ErrorLog($"测试连接异常: {ex.Message}");
                return false;
            }
        }

        private Func<DeviceParameters, DeviceParameters> WrapAction(string commandName, Func<DeviceParameters, Task<DeviceParameters>> innerAsync)
        {
            return (DeviceParameters parameters) =>
            {
                var paramText = FormatParameters(parameters);
                _logger.LogInformation($"[设备命令-开始] Device={Name} Command={commandName} Params={paramText}");

                var sw = Stopwatch.StartNew();
                try
                {
                    // *** 关键：设备命令可以并行执行，锁只在串口通信时生效 ***
                    var output = innerAsync(parameters).GetAwaiter().GetResult();
                    sw.Stop();

                    // 检查输出参数中的 Status 字段
                    var statusParam = output?.Variables?.OfType<StringParameter>()
                        ?.FirstOrDefault(p => p.Name == "Status");

                    if (statusParam?.Value?.ToString() == "ERROR")
                    {
                        var messageParam = output?.Variables?.OfType<StringParameter>()
                            ?.FirstOrDefault(p => p.Name == "Message");
                        var errorMessage = messageParam?.Value?.ToString() ?? "设备命令执行失败";

                        _logger.LogError($"[设备命令-错误] Device={Name} Command={commandName} DurationMs={sw.ElapsedMilliseconds} Error={errorMessage}");
                        throw new DeviceCommandExecutionException(Name, commandName, errorMessage);
                    }

                    var outputText = FormatParameters(output);
                    _logger.LogInformation($"[设备命令-完成] Device={Name} Command={commandName} DurationMs={sw.ElapsedMilliseconds} Output={outputText}");
                    return output;
                }
                catch (DeviceCommandExecutionException)
                {
                    throw;
                }
                catch (Exception ex)
                {
                    sw.Stop();
                    _logger.LogError(ex, $"[设备命令-异常] Device={Name} Command={commandName} DurationMs={sw.ElapsedMilliseconds} Params={paramText}");
                    throw new DeviceCommandExecutionException(Name, commandName, ex.Message, ex);
                }
            };
        }

        private static string FormatParameters(DeviceParameters p)
        {
            if (p?.Variables == null || p.Variables.Count == 0) return "(none)";

            var parts = new List<string>(p.Variables.Count);
            foreach (var v in p.Variables)
            {
                string one = v switch
                {
                    NumberParameter np => $"{np.Name}={FormatNumber(np)}",
                    BooleanParameter bp => $"{bp.Name}={(bp.Value is bool b && b ? "true" : "false")}",
                    EnumParameter ep => $"{ep.Name}={ep.Value}",
                    StringParameter sp => $"{sp.Name}=\"{sp.Value}\"",
                    _ => $"{v.Name}={v.Value}"
                };
                parts.Add(one);
            }
            return string.Join(", ", parts);
        }

      
        private static string FormatNumber(NumberParameter np)
        {
            if (np.Value is double d)
                return d.ToString($"F{Math.Max(0, np.DecimalPlaces)}", CultureInfo.InvariantCulture);

            try
            {
                var dv = Convert.ToDouble(np.Value ?? 0, CultureInfo.InvariantCulture);
                return dv.ToString($"F{Math.Max(0, np.DecimalPlaces)}", CultureInfo.InvariantCulture);
            }
            catch
            {
                return np.Value?.ToString() ?? "0";
            }
        }
    }
}