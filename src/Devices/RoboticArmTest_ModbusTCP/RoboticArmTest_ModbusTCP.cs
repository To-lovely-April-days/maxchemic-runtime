using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;

namespace RoboticArm_ModbusTCP
{
    [Export(typeof(IDevice))]
    public class RoboticArm_ModbusTCP : Device, IControllableDevice, IFlowLifecycleAware
    {
        #region 流程暂停 / 恢复 / 停止时对设备做什么

        // 这台设备的状态只是记个账：流程暂停 / 恢复 / 停止时不对设备发指令（原来就是这样）
        protected override Task OnPauseStateAsync(DeviceActiveState state) => Task.CompletedTask;
        protected override Task OnResumeStateAsync(DeviceActiveState state) => Task.CompletedTask;
        protected override Task OnStopStateAsync(DeviceActiveState state) => Task.CompletedTask;

        #endregion

        private readonly ILogService _logger;
        private readonly object _stateLock = new object();

        // *** 状态跟踪相关字段 ***

        // 机械手状态跟踪
        private readonly Dictionary<string, bool> _armStates = new Dictionary<string, bool>();

        #region IFlowLifecycleAware Implementation

        public virtual async Task<bool> OnFlowStartedAsync(FlowStartContext context)
        {
            try
            {
                InfoLog($"ModbusTCP机械手流程开始: {context.FlowName}");

                ClearActiveStates();

                lock (_stateLock)
                {
                    _armStates.Clear();
                }

                InfoLog("ModbusTCP机械手设备已准备好执行流程");
                return true;
            }
            catch (Exception ex)
            {
                ErrorLog("ModbusTCP机械手流程开始处理失败", ex);
                return false;
            }
        }

        public virtual async Task<bool> OnFlowCompletedAsync(FlowCompletionContext context)
        {
            try
            {
                InfoLog($"ModbusTCP机械手流程完成: {context.FlowName}, 成功: {context.IsSuccessful}");
                InfoLog("ModbusTCP机械手流程完成处理结束");
                return true;
            }
            catch (Exception ex)
            {
                ErrorLog("ModbusTCP机械手流程完成处理失败", ex);
                return false;
            }
        }

        public virtual async Task<bool> OnFlowFailedAsync(FlowFailureContext context)
        {
            try
            {
                ErrorLog($"ModbusTCP机械手流程失败: {context.FlowName}, 错误: {context.ErrorMessage}");
                await StopAllActiveStatesAsync();
                InfoLog("ModbusTCP机械手流程失败处理完成");
                return true;
            }
            catch (Exception ex)
            {
                ErrorLog("ModbusTCP机械手流程失败处理异常", ex);
                return false;
            }
        }

        #endregion

        public RoboticArm_ModbusTCP()
        {
            _logger = LogManager.GetLogger<RoboticArm_ModbusTCP>();

            Name = "机械手";
            Manufacturer = "ModbusTCP机械手";
            Category = DeviceCategories.PublicWorks;
            ComId = "RA0101"; // 默认机械手ID

            ConnectionManager = DeviceConnectionManagerFactory.GetInstance();

            AllowedRegions = new List<RegionType>()
            {
                RegionType.Feed,
                RegionType.PreHeat,
                RegionType.Reaction,
                RegionType.Quench,
                RegionType.PostProcess
            };

            ImageLocation = "pack://siteoforigin:,,,/Resources/DeviceIcon/RoboticArm.png";

            Parameters.Variables.Add(new StringParameter("DeviceId", "RA0101")
            {
                Options = new ObservableCollection<string>(new List<string>()
                {
                    "RA0101", "RA0102", "RA0201", "RA0202"
                }),
                HelpText = "ModbusTCP机械手设备ID"
            });

            Parameters.Variables.Add(new NumberParameter("MaxLoad", 0, 10000, 500, "最大负载(g)")
            {
                HelpText = "机械手的最大承载重量"
            });

            Parameters.Variables.Add(new NumberParameter("Speed", 1, 100, 50, "移动速度(%)")
            {
                HelpText = "机械手移动速度百分比"
            });

            InitializeCommands();
        }

        private void InitializeCommands()
        {
            // 搬运命令
            Commands.Add(new DeviceCommand
            {
                Name = "搬运",
                ImageLocation = "pack://siteoforigin:,,,/Resources/DeviceIcon/RoboticArm.png",
                HelpText = "执行物料搬运操作",
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new StringParameter("SourcePosition", "A1", "起始位置") { IsVisibleInVariableManager = true },
                        new StringParameter("TargetPosition", "B1", "目标位置") { IsVisibleInVariableManager = true },
                        new NumberParameter("TransferTime", 1, 60, 5, "搬运时间(秒)") { IsVisibleInVariableManager = true }
                    }
                },
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new BooleanParameter("Success", false, "搬运成功") { IsVisibleInVariableManager = true },
                        new StringParameter("ArmId", "", "机械手ID") { IsVisibleInVariableManager = true },
                        new StringParameter("SourcePosition", "", "起始位置") { IsVisibleInVariableManager = true },
                        new StringParameter("TargetPosition", "", "目标位置") { IsVisibleInVariableManager = true },
                        new NumberParameter("ActualTime", 0, 0, 0, "实际耗时(秒)") { IsVisibleInVariableManager = true }
                    }
                },
                Action = WrapAction("搬运", async delegate (DeviceParameters parameters)
                {
                    string armId = Parameters.GetValue<string>("DeviceId");
                    ComId = armId; // 设置通信ID为当前设备ID

                    string sourcePosition = parameters.GetValue<string>("SourcePosition");
                    string targetPosition = parameters.GetValue<string>("TargetPosition");
                    double transferTime = parameters.GetValue<double>("TransferTime");

                    bool success = false;
                    double actualTime = 0;

                    var stateName = $"Transfer_{armId}_{DateTime.Now.Ticks}";

                    try
                    {
                        // 添加活跃状态
                        AddActiveState(
                            stateName: stateName,
                            activateCommand: "搬运",
                            deactivateCommand: "停止搬运",
                            pauseCommand: "暂停搬运",
                            resumeCommand: "恢复搬运",
                            stateData: new { ArmId = armId, Source = sourcePosition, Target = targetPosition }
                        );

                        InfoLog($"开始搬运操作: {armId} 从 {sourcePosition} 到 {targetPosition}");

                        if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp && ConnectionManager != null)
                        {
                            // ModbusTCP模式 - 实际执行CPU密集型操作
                            var stopwatch = Stopwatch.StartNew();

                            await Task.Run(() =>
                            {
                                // CPU密集型计算
                                long iterations = (long)(transferTime * 100000000);
                                double result = 0;

                                for (long i = 0; i < iterations; i++)
                                {
                                    result += Math.Sqrt(i) * Math.Sin(i) * Math.Cos(i);

                                    if (i % 10000000 == 0)
                                    {
                                        Thread.Sleep(1);
                                    }
                                }

                                if (result == double.MaxValue)
                                {
                                    InfoLog("Calculation complete");
                                }
                            });

                            stopwatch.Stop();
                            actualTime = stopwatch.Elapsed.TotalSeconds;
                            success = true;

                            InfoLog($"ModbusTCP模式搬运完成: {armId}, 耗时: {actualTime:F2}秒");
                        }
                        else if (IsSimulationMode)
                        {
                            // 模拟模式 - 简单延时
                            var stopwatch = Stopwatch.StartNew();
                            await Task.Delay(TimeSpan.FromSeconds(transferTime));
                            stopwatch.Stop();

                            actualTime = stopwatch.Elapsed.TotalSeconds;
                            success = true;

                            lock (_stateLock)
                            {
                                _armStates[armId] = true;
                            }

                            InfoLog($"模拟模式搬运完成: {armId}, 耗时: {actualTime:F2}秒");
                        }
                        else
                        {
                            throw new InvalidOperationException("设备未配置为ModbusTCP模式且非模拟模式");
                        }
                    }
                    catch (Exception ex)
                    {
                        ErrorLog($"搬运操作失败: {armId} - {ex.Message}", ex);
                        success = false;
                    }
                    finally
                    {
                        // 移除活跃状态
                        RemoveActiveState(stateName);
                    }

                    return new DeviceParameters
                    {
                        Variables = new ObservableCollection<ParameterBase>
                        {
                            new BooleanParameter("Success", success, "搬运成功") { IsVisibleInVariableManager = true },
                            new StringParameter("ArmId", armId, "机械手ID") { IsVisibleInVariableManager = true },
                            new StringParameter("SourcePosition", sourcePosition, "起始位置") { IsVisibleInVariableManager = true },
                            new StringParameter("TargetPosition", targetPosition, "目标位置") { IsVisibleInVariableManager = true },
                            new NumberParameter("ActualTime", 0, 0, actualTime, "实际耗时(秒)") { IsVisibleInVariableManager = true }
                        }
                    };
                })
            });

            // 获取机械手状态命令
            Commands.Add(new DeviceCommand
            {
                Name = "获取机械手状态",
                ImageLocation = "pack://siteoforigin:,,,/Resources/CommadIcon/status.png",
                HelpText = "获取当前机械手的状态",
                InputParameters = new DeviceParameters(),
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new StringParameter("ArmId", "", "机械手ID") { IsVisibleInVariableManager = true },
                        new BooleanParameter("IsIdle", true, "是否空闲") { IsVisibleInVariableManager = true },
                        new NumberParameter("ActiveTaskCount", 0, 0, 0, "活跃任务数") { IsVisibleInVariableManager = true },
                        new BooleanParameter("Success", false, "读取成功") { IsVisibleInVariableManager = true }
                    }
                },
                Action = WrapAction("获取机械手状态", async delegate (DeviceParameters parameters)
                {
                    string armId = Parameters.GetValue<string>("DeviceId");
                    ComId = armId;

                    bool success = false;
                    bool isIdle = true;
                    int activeTaskCount = 0;

                    try
                    {
                        activeTaskCount = ActiveStates.Count;
                        isIdle = activeTaskCount == 0;

                        success = true;
                        InfoLog($"读取机械手 {armId} 状态: 空闲={isIdle}, 活跃任务={activeTaskCount}");
                    }
                    catch (Exception ex)
                    {
                        ErrorLog($"读取机械手状态失败: {armId} - {ex.Message}", ex);
                        success = false;
                    }

                    return new DeviceParameters
                    {
                        Variables = new ObservableCollection<ParameterBase>
                        {
                            new StringParameter("ArmId", armId, "机械手ID") { IsVisibleInVariableManager = true },
                            new BooleanParameter("IsIdle", isIdle, "是否空闲") { IsVisibleInVariableManager = true },
                            new NumberParameter("ActiveTaskCount", 0, 0, activeTaskCount, "活跃任务数") { IsVisibleInVariableManager = true },
                            new BooleanParameter("Success", success, "读取成功") { IsVisibleInVariableManager = true }
                        }
                    };
                })
            });
        }

        #region 基类重写方法

        public override void Initialize()
        {
            InfoLog("开始初始化ModbusTCP机械手设备");

            try
            {
                base.Initialize();

                lock (_stateLock)
                {
                    _armStates.Clear();
                }

                ClearActiveStates();

                InfoLog("ModbusTCP机械手设备初始化完成");
            }
            catch (Exception ex)
            {
                ErrorLog("ModbusTCP机械手设备初始化失败", ex);
                throw;
            }
        }

        public override void Shutdown()
        {
            InfoLog("开始关闭ModbusTCP机械手设备");

            try
            {
                var stopTask = StopAllActiveStatesAsync();
                stopTask.Wait(TimeSpan.FromSeconds(5));

                InfoLog("ModbusTCP机械手设备关闭完成");
            }
            catch (Exception ex)
            {
                ErrorLog("ModbusTCP机械手设备关闭失败", ex);
                throw;
            }
        }

        protected override async Task<bool> OnConnectAsync()
        {
            InfoLog("ModbusTCP机械手连接");
            await Task.Delay(100);
            return true;
        }

        protected override async Task<bool> OnDisconnectAsync()
        {
            InfoLog("ModbusTCP机械手断开连接");
            await StopAllActiveStatesAsync();
            await Task.Delay(100);
            return true;
        }

        protected override async Task<bool> OnCheckConnectionAsync()
        {
            await Task.Delay(50);
            return true;
        }

        #endregion

        #region 日志辅助方法

        private void InfoLog(string message)
        {
            _logger?.LogInformation($"[{ComId}] {message}");
        }

        private void ErrorLog(string message, Exception ex = null)
        {
            if (ex != null)
            {
                _logger?.LogError($"[{ComId}] {message}", ex);
            }
            else
            {
                _logger?.LogError($"[{ComId}] {message}");
            }
        }

        private void WarnLog(string message)
        {
            _logger?.LogWarning($"[{ComId}] {message}");
        }

        #endregion

        private Func<DeviceParameters, DeviceParameters> WrapAction(string commandName, Func<DeviceParameters, Task<DeviceParameters>> innerAsync)
            => WrapCommand(_logger, "[ModbusTCP机械手命令", commandName, innerAsync);
    }
}