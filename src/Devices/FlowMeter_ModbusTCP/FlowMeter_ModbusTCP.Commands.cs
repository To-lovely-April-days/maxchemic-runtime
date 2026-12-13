// FlowMeter_ModbusTCP 的一部分：指令。整个驱动的说明在 FlowMeter_ModbusTCP.cs 里。
using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.IO.Ports;
using System.Linq;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;

namespace FlowMeter_ModbusTCP
{
    public partial class FlowMeter_ModbusTCP
    {
        // ── 命令初始化 ──

        private void InitializeCommands()
        {
            // 1. 获取基准流量
            Commands.Add(new DeviceCommand
            {
                Name = "获取基准流量",
                ImageLocation = "pack://siteoforigin:,,,/Resources/CommadIcon/flowrate.png",
                HelpText = "读取ModbusTCP地址40030获取基准质量流量",
                InputParameters = new DeviceParameters(),
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
        {
            new NumberParameter("BaseFlow", 0, MAX_FLOW_RATE, 0, "基准质量流量",        true, UnitMassFlow),
            new NumberParameter("CurrentDensity", MIN_DENSITY, MAX_DENSITY, 0, "当前液体密度", true, UnitDensity)
        }
                },
                Action = WrapAction("获取基准流量", async delegate (DeviceParameters parameters)
                {
                    ComId = Parameters.GetValue<string>("DeviceId");
                    double baseFlow = 0;
                    double currentDensity;

                    lock (_densityLock)
                    {
                        currentDensity = _currentDensity;
                    }

                    try
                    {
                        if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp && ConnectionManager != null && !IsSimulationMode)
                        {
                            baseFlow = await ConnectionManager.ReadAsync<double>(ComId, "_FT0101_g_m");
                            InfoLog($"从ModbusTCP地址40030获取基准质量流量: {baseFlow} g/min (密度: {currentDensity} g/cm³)");
                        }
                        else if (IsSimulationMode)
                        {
                            lock (_stateLock)
                            {
                                double targetFlow = _currentFlow;

                                // 初始化模拟流量
                                if (_simulatedFlow == 0)
                                {
                                    _simulatedFlow = targetFlow;
                                }

                                // 计算时间间隔
                                var now = DateTime.Now;
                                double deltaTime = (now - _lastSimulationTime).TotalSeconds;
                                _lastSimulationTime = now;

                                // 趋势衰减（逐渐回归目标值）
                                double returnRate = 0.1; // 10% 回归速率
                                _flowTrend += (targetFlow - _simulatedFlow) * returnRate * deltaTime;

                                // 添加随机扰动
                                double randomChange = (Random.Shared.NextDouble() - 0.5) * 2 * targetFlow * 0.01; // ±1%
                                _flowTrend += randomChange;

                                // 限制趋势变化速率
                                double maxTrendChange = targetFlow * 0.05; // 最大 5%/秒
                                _flowTrend = Math.Clamp(_flowTrend, -maxTrendChange, maxTrendChange);

                                // 更新模拟流量
                                _simulatedFlow += _flowTrend * deltaTime;

                                // 限制在合理范围
                                _simulatedFlow = Math.Clamp(_simulatedFlow, targetFlow * 0.7, targetFlow * 1.3);
                                _simulatedFlow = Math.Max(0, _simulatedFlow);

                                baseFlow = _simulatedFlow;
                            }
                            InfoLog($"模拟模式获取基准质量流量: {baseFlow} g/min (密度: {currentDensity} g/cm³)");
                        }
                        else
                        {
                            throw new InvalidOperationException("设备未配置为ModbusTCP模式且非模拟模式");
                        }

                        //  通知UI：当前流量已更新
                        RaiseControlStateChanged("CurrentFlow", baseFlow);
                    }
                    catch (Exception ex)
                    { //  通知UI：命令执行异常
                        RaiseControlStateChanged("CommandState_获取基准流量", CommandExecutionState.Error,
                            new Dictionary<string, object> { ["ErrorMessage"] = ex.Message });
                        ErrorLog($"获取基准流量失败: {ex.Message}");
                        throw;
                    }

                    return new DeviceParameters
                    {
                        Variables = new ObservableCollection<ParameterBase>
        {
            new NumberParameter("BaseFlow", 0, MAX_FLOW_RATE, Math.Round(baseFlow, 2), "基准质量流量",            true, UnitMassFlow),
            new NumberParameter("CurrentDensity", MIN_DENSITY, MAX_DENSITY, Math.Round(currentDensity, 2), "当前液体密度", true, UnitDensity)
        }
                    };
                })
            });


            // 5. 设置液体密度命令
            Commands.Add(new DeviceCommand
            {
                Name = "设置液体密度",
                ImageLocation = "pack://siteoforigin:,,,/Resources/CommadIcon/density.png",
                HelpText = "单独设置液体密度参数，用于不同液体的切换",
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
        {
            new NumberParameter("Density", MIN_DENSITY, MAX_DENSITY, DEFAULT_WATER_DENSITY, "液体密度(g/cm³)")
            {
                HelpText = "常见液体密度：水=1.0，乙醇=0.789，导热油=0.8-0.9，甘油=1.26"
            }
        }
                },
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
{
    new BooleanParameter("Success", false, "设置成功") { IsVisibleInVariableManager = true },
    new NumberParameter("SetDensity", MIN_DENSITY, MAX_DENSITY, 0, "设置的密度",      true, UnitDensity),
    new NumberParameter("PreviousDensity", MIN_DENSITY, MAX_DENSITY, 0, "之前的密度", true, UnitDensity)
}
                },
                Action = WrapAction("设置液体密度", async delegate (DeviceParameters parameters)
                {
                    //  1. 通知UI：开始执行
                    RaiseControlStateChanged("CommandState_设置液体密度", CommandExecutionState.Running);

                    double newDensity = parameters.GetValue<double>("Density");
                    double previousDensity;
                    bool success = false;

                    // 参数验证和限制
                    newDensity = Math.Max(MIN_DENSITY, Math.Min(MAX_DENSITY, newDensity));

                    try
                    {
                        lock (_densityLock)
                        {
                            previousDensity = _currentDensity;
                            _currentDensity = newDensity;
                        }

                        success = true;
                        InfoLog($"液体密度已更新: {previousDensity:F2} → {newDensity:F2} g/cm³");

                        //  2. 通知UI：密度已更新
                        RaiseControlStateChanged("Density", newDensity);

                    }
                    catch (Exception ex)
                    {
                        ErrorLog($"设置液体密度失败: {ex.Message}");

                        lock (_densityLock)
                        {
                            previousDensity = _currentDensity;
                        }

                        //  通知UI：命令执行异常
                        RaiseControlStateChanged("CommandState_设置液体密度", CommandExecutionState.Error,
                            new Dictionary<string, object> { ["ErrorMessage"] = ex.Message });

                        throw;
                    }

                    return new DeviceParameters
                    {
                        Variables = new ObservableCollection<ParameterBase>
{
    new BooleanParameter("Success", success, "设置成功") { IsVisibleInVariableManager = true },
    new NumberParameter("SetDensity", MIN_DENSITY, MAX_DENSITY, newDensity, "设置的密度",        true, UnitDensity),
    new NumberParameter("PreviousDensity", MIN_DENSITY, MAX_DENSITY, previousDensity, "之前的密度", true, UnitDensity)
}
                    };
                })
            });
        }
    }
}
