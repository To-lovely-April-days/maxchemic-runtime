// PeristalticPumps_CY 的一部分：指令。整个驱动的说明在 PeristalticPumps_CY.cs 里。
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
    public partial class PeristalticPumps_CY
    {
        private void InitializeCommands()
        {
            // 1. 获取温度值命令
            Commands.Add(new DeviceCommand
            {
                Name = "获取温度值",
                ImageLocation = "pack://siteoforigin:,,,/Resources/CommadIcon/temperature.png",
                HelpText = "获取蠕动泵当前温度值",
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new BooleanParameter("UseCalibration", true, "是否使用校准值"),
                        new NumberParameter("Offset", -10, 10, 0, "温度偏移校准值")
                    }
                },
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new StringParameter("Status", "PENDING", "执行状态") { IsVisibleInVariableManager = false },
                        new NumberParameter("Temperature", -50, 200, 0, "当前温度", true, UnitTemperature),
                        new StringParameter("Unit", "℃", "温度单位") { IsVisibleInVariableManager = false },
                        new StringParameter("Timestamp", "", "采集时间") { IsVisibleInVariableManager = false },
                        new BooleanParameter("IsWarning", false, "是否超温警告") { IsVisibleInVariableManager = true },
                        new StringParameter("Message", "", "附加信息") { IsVisibleInVariableManager = false }
                    }
                },
                Action = WrapAction("获取温度值", async delegate (DeviceParameters parameters)
                {
                    

                    bool useCalibration = parameters.GetValue<bool>("UseCalibration");
                    double offset = parameters.GetValue<double>("Offset");

                    double actualTemperature = 25.0;
                    string rawResponse = "";

                    try
                    {
                        if (DeviceConnectionConfig.UsePLCMode && ConnectionManager != null)
                        {
                            await ConnectionManager.WriteAsync<double>(ComId, "设置温度值", offset);
                            // PLC模式：从PLC读取温度
                            actualTemperature = await ConnectionManager.ReadAsync<double>(ComId, "获取温度值");
                            InfoLog($"从PLC获取到温度: {actualTemperature}°C");
                        }
                        else
                        {
                            // 串口模式：使用原有逻辑
                            rawResponse = await SendCommandAndWaitResponseAsync("获取温度指令", 5000);
                            actualTemperature = ParseTemperatureFromResponse(rawResponse);
                            InfoLog($"从串口获取到温度: {actualTemperature}°C");
                        }

                        // 更新内部状态
                        lock (_stateLock)
                        {
                            _currentTemperature = actualTemperature;
                        }
                    }
                    catch (Exception ex)
                    {
                        if (IsSimulationMode)
                        {
                            // 模拟模式下使用模拟温度
                            lock (_stateLock)
                            {
                                if (_isRunning)
                                {
                                    _currentTemperature += new Random().NextDouble() * 2 - 1;
                                    _currentTemperature = Math.Min(_currentTemperature, 85);
                                }
                                else
                                {
                                    _currentTemperature += (25 - _currentTemperature) * 0.1;
                                }
                                actualTemperature = _currentTemperature;
                            }
                            WarnLog($"模拟模式获取温度: {actualTemperature}°C");
                        }
                        else
                        {
                            ErrorLog($"获取温度失败: {ex.Message}");
                            throw new InvalidOperationException($"获取设备温度失败: {ex.Message}", ex);
                        }
                    }

                    // 应用校准
                    double finalTemp = offset;
                    bool isWarning = finalTemp > 80;

                    return new DeviceParameters
                    {
                        Variables = new ObservableCollection<ParameterBase>
                {
                    new StringParameter("Status", "OK", "") { IsVisibleInVariableManager = false },
                    new NumberParameter("Temperature", -50, 200, Math.Round(_currentTemperature, 2), "当前温度", true, UnitTemperature),
                    new StringParameter("Unit", "℃", "") { IsVisibleInVariableManager = false },
                    new StringParameter("Timestamp", DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss.fff"), "") { IsVisibleInVariableManager = false },
                    new BooleanParameter("IsWarning", isWarning, "") { IsVisibleInVariableManager = true },
                    new StringParameter("Message", isWarning ? "温度过高警告！" : "温度正常", "") { IsVisibleInVariableManager = false },
                    new StringParameter("RawResponse", rawResponse, "原始响应数据") { IsVisibleInVariableManager = false }
                }
                    };
                })
            });

            // 2. 获取流量值命令
            Commands.Add(new DeviceCommand
            {
                Name = "获取流量值",
                ImageLocation = "pack://siteoforigin:,,,/Resources/CommadIcon/flowrate.png",
                HelpText = "获取蠕动泵当前流量值",
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new EnumParameter("Unit", typeof(FlowRateUnit), FlowRateUnit.MLPerMin, "流量单位"),
                        new NumberParameter("AveragingTime", 1, 60, 5, "平均时间(秒)")
                    }
                },
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new StringParameter("Status", "PENDING", "执行状态") { IsVisibleInVariableManager = false },
                        new NumberParameter("FlowRate",     0, 1000,   0, "当前流量",     true, UnitFlow),
                        new StringParameter("Unit", "mL/min", "流量单位") { IsVisibleInVariableManager = false },
                        new NumberParameter("TotalVolume",  0, 999999, 0, "累计流量",     true, UnitVolume),
                        new NumberParameter("CurrentSpeed", 0, 10000,  0, "当前转速",     true, UnitPumpSpeed),
                        new StringParameter("Timestamp", "", "采集时间") { IsVisibleInVariableManager = false }
                    }
                },
                Action = WrapAction("获取流量值", async delegate (DeviceParameters parameters)
                {
                    await Task.Delay(new Random().Next(100, 300));

                    var unit = parameters.GetValue<FlowRateUnit>("Unit");

                    double currentFlowRate;
                    double totalVolume;
                    double currentSpeed;

                    lock (_stateLock)
                    {
                        if (_isRunning)
                        {
                            // 简单的流量计算：转速 * 0.085 mL/min/RPM
                            _currentFlowRate = _currentSpeed * 0.085;

                            // 累计体积
                            var runTime = (DateTime.Now - _startTime).TotalMinutes;
                            _totalVolume = _currentFlowRate * runTime;
                        }
                        else
                        {
                            _currentFlowRate = 0;
                        }

                        currentFlowRate = _currentFlowRate;
                        totalVolume = _totalVolume;
                        currentSpeed = _currentSpeed;
                    }

                    // 单位转换
                    // 单位转换(仅供 Unit 字段显示给用户用,FlowRate 输出始终为 mL/min)
                    string unitStr = unit switch
                    {
                        FlowRateUnit.LPerMin => "L/min",
                        FlowRateUnit.MLPerSec => "mL/s",
                        _ => "mL/min"
                    };

                    return new DeviceParameters
                    {
                        Variables = new ObservableCollection<ParameterBase>
                        {
                            new StringParameter("Status", "OK", "") { IsVisibleInVariableManager = false },
                            new NumberParameter("FlowRate",     0, 1000,   Math.Round(currentFlowRate, 3), "当前流量",     true, UnitFlow),
                            new StringParameter("Unit", unitStr, "") { IsVisibleInVariableManager = false },
                            new NumberParameter("TotalVolume",  0, 999999, Math.Round(totalVolume, 2),     "累计流量",     true, UnitVolume),
                            new NumberParameter("CurrentSpeed", 0, 10000,  Math.Round(currentSpeed, 1),    "当前转速",     true, UnitPumpSpeed),
                            new StringParameter("Timestamp", DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss.fff"), "") { IsVisibleInVariableManager = false }
                        }
                    };
                })
            });

            // 3. 获取压力值命令
            Commands.Add(new DeviceCommand
            {
                Name = "获取压力值",
                ImageLocation = "pack://siteoforigin:,,,/Resources/CommadIcon/pressure.png",
                HelpText = "获取蠕动泵当前压力值",
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new EnumParameter("Unit", typeof(PressureUnit), PressureUnit.KPa, "压力单位"),
                        new BooleanParameter("RelativePressure", false, "是否为相对压力")
                    }
                },
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new StringParameter("Status", "PENDING", "执行状态") { IsVisibleInVariableManager = false },
                        new NumberParameter("Pressure", -1, 10, 0, "当前压力", true, UnitPressure),
                        new StringParameter("Unit", "MPa", "压力单位") { IsVisibleInVariableManager = false },
                        new BooleanParameter("IsOverPressure", false, "是否超压") { IsVisibleInVariableManager = true },
                        new StringParameter("Timestamp", "", "采集时间") { IsVisibleInVariableManager = false }
                    }
                },
                Action = WrapAction("获取压力值", async delegate (DeviceParameters parameters)
                {
                    await Task.Delay(new Random().Next(100, 300));

                    var unit = parameters.GetValue<PressureUnit>("Unit");
                    bool isRelative = parameters.GetValue<bool>("RelativePressure");

                    // 简单的压力模拟
                    lock (_stateLock)
                    {
                        if (_isRunning)
                        {
                            var basePressure = isRelative ? 0 : 101.325;
                            var flowPressure = _currentFlowRate * 0.8; // 流量产生的压力
                            _currentPressure = basePressure + flowPressure + new Random().NextDouble() * 10 - 5; // ±5kPa噪声
                        }
                        else
                        {
                            _currentPressure = isRelative ? 0 : 101.325;
                        }
                    }

                    // 内部 _currentPressure 单位是 kPa,统一转换为 MPa 输出(与全项目压力单位对齐)
                    double pressureInMPa = _currentPressure / 1000.0;

                    bool isOverPressure = _currentPressure > 500;  // 判定阈值仍以内部 kPa 为准

                    return new DeviceParameters
                    {
                        Variables = new ObservableCollection<ParameterBase>
                        {
                            new StringParameter("Status", "OK", "") { IsVisibleInVariableManager = false },
                            new NumberParameter("Pressure", -1, 10, Math.Round(pressureInMPa, 4), "当前压力", true, UnitPressure),
                            new StringParameter("Unit", "MPa", "") { IsVisibleInVariableManager = false },
                            new BooleanParameter("IsOverPressure", isOverPressure, "") { IsVisibleInVariableManager = true },
                            new StringParameter("Timestamp", DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss.fff"), "") { IsVisibleInVariableManager = false }
                        }
                    };
                })
            });

            // 4. 开启命令 - 带状态跟踪
            Commands.Add(new DeviceCommand
            {
                Name = "开启",
                ImageLocation = "pack://siteoforigin:,,,/Resources/CommadIcon/open.png",
                HelpText = "开启蠕动泵",
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("TargetSpeed", 0, 5000, 1000, "目标转速(RPM)"),
                        new NumberParameter("RampTime", 0, 60, 5, "加速时间(秒)"),
                        new EnumParameter("Direction", typeof(PumpDirection), PumpDirection.Forward, "泵送方向"),
                        new BooleanParameter("EnablePulseFree", false, "启用无脉动模式")
                    }
                },
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new StringParameter("Status", "PENDING", "执行状态") { IsVisibleInVariableManager = false },
                        new BooleanParameter("IsRunning", false, "运行状态") { IsVisibleInVariableManager = true },
                        new NumberParameter("ActualSpeed", 0, 10000, 0, "实际转速", true, UnitPumpSpeed),
                        new StringParameter("Direction", "Forward", "运行方向") { IsVisibleInVariableManager = false },
                        new StringParameter("StartTime", "", "启动时间") { IsVisibleInVariableManager = false },
                        new StringParameter("Message", "", "状态信息") { IsVisibleInVariableManager = false }
                    }
                },
                Action = WrapAction("开启", async delegate (DeviceParameters parameters)
                {
                    double targetSpeed = parameters.GetValue<double>("TargetSpeed");
                    double rampTime = parameters.GetValue<double>("RampTime");
                    var direction = parameters.GetValue<PumpDirection>("Direction");
                    bool pulseFree = parameters.GetValue<bool>("EnablePulseFree");

                    // 模拟加速时间
                    int simulatedRampTime = Math.Min((int)(rampTime * 1000), 5000);
                    await Task.Delay(simulatedRampTime);

                    double actualSpeed;
                    lock (_stateLock)
                    {
                        _isRunning = true;
                        _currentSpeed = targetSpeed * (0.95 + new Random().NextDouble() * 0.1); // 95-105%效率
                        _startTime = DateTime.Now;
                        _totalVolume = 0; // 重置累计流量
                        actualSpeed = _currentSpeed;
                    }

                    // *** 关键：添加活跃状态跟踪 ***
                    var stateData = new PumpStateData
                    {
                        TargetSpeed = 500,
                        RampTime = 20.0,
                        Direction = direction,
                        EnablePulseFree = true
                    };

                    AddActiveState(
                        stateName: "PumpRunning",
                        activateCommand: "开启", //激活命令 - 如何启动这个状态
                        deactivateCommand: "关闭",  // 停止命令 - 如何完全停止这个状态
                        pauseCommand: "关闭",    // 蠕动泵暂停时直接关闭
                        resumeCommand: "开启",   // 恢复时重新开启
                        stateData: stateData
                    );
                    byte[] data = System.Text.Encoding.GetEncoding("GBK").GetBytes("开启指令");
                    _serialPort.Write(data, 0, data.Length);
                    return new DeviceParameters
                    {
                        Variables = new ObservableCollection<ParameterBase>
                        {
                            new StringParameter("Status", "OK", "") { IsVisibleInVariableManager = false },
                            new BooleanParameter("IsRunning", true, "") { IsVisibleInVariableManager = true },
                            new NumberParameter("ActualSpeed", 0, 10000, Math.Round(actualSpeed, 1), "实际转速", true, UnitPumpSpeed),
                            new StringParameter("Direction", direction.ToString(), "") { IsVisibleInVariableManager = false },
                            new StringParameter("StartTime", _startTime.ToString("yyyy-MM-dd HH:mm:ss"), "") { IsVisibleInVariableManager = false },
                            new StringParameter("Message", $"泵已启动，{(pulseFree ? "无脉动模式" : "标准模式")}", "") { IsVisibleInVariableManager = false }
                        }
                    };
                })
            });

            // 5. 关闭命令 - 带状态跟踪
            Commands.Add(new DeviceCommand
            {
                Name = "关闭",
                ImageLocation = "pack://siteoforigin:,,,/Resources/CommadIcon/off.png",
                HelpText = "关闭蠕动泵",
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new BooleanParameter("QuickStop", false, "是否紧急停止"),
                        new NumberParameter("DecelerationTime", 0, 30, 3, "减速时间(秒)")
                    }
                },
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new StringParameter("Status", "PENDING", "执行状态") { IsVisibleInVariableManager = false },
                        new BooleanParameter("IsRunning", true, "运行状态") { IsVisibleInVariableManager = true },
                        new StringParameter("StopTime", "", "停止时间") { IsVisibleInVariableManager = false },
                        new NumberParameter("TotalRunTime", 0, 999999, 0, "总运行时间", false, UnitTimeMin),
                        new NumberParameter("TotalVolume",  0, 999999, 0, "总泵送量",   true,  UnitVolume),
                        new StringParameter("Message", "", "状态信息") { IsVisibleInVariableManager = false }
                    }
                },
                Action = WrapAction("关闭", async delegate (DeviceParameters parameters)
                {
                    bool quickStop = parameters.GetValue<bool>("QuickStop");
                    double decelTime = parameters.GetValue<double>("DecelerationTime");

                    double totalRunTime = 0;
                    double totalVolume = 0;

                    lock (_stateLock)
                    {
                        if (_isRunning)
                        {
                            TimeSpan runTime = DateTime.Now - _startTime;
                            totalRunTime = runTime.TotalMinutes;
                            totalVolume = _totalVolume;
                        }
                    }

                    // 模拟减速时间
                    if (!quickStop)
                    {
                        int simulatedDecelTime = Math.Min((int)(decelTime * 1000), 3000);
                        await Task.Delay(simulatedDecelTime);
                    }
                    else
                    {
                        await Task.Delay(100);
                    }

                    lock (_stateLock)
                    {
                        _isRunning = false;
                        _currentSpeed = 0;
                        _currentFlowRate = 0;
                    }
                    byte[] data = System.Text.Encoding.GetEncoding("GBK").GetBytes("关闭指令");
                    _serialPort.Write(data, 0, data.Length);
                    // *** 关键：移除活跃状态跟踪 ***
                    RemoveActiveState("PumpRunning");

                    return new DeviceParameters
                    {
                        Variables = new ObservableCollection<ParameterBase>
                        {
                            new StringParameter("Status", "OK", "") { IsVisibleInVariableManager = false },
                            new BooleanParameter("IsRunning", false, "") { IsVisibleInVariableManager = true },
                            new StringParameter("StopTime", DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss"), "") { IsVisibleInVariableManager = false },
                            new NumberParameter("TotalRunTime", 0, 999999, Math.Round(totalRunTime, 2), "总运行时间", false, UnitTimeMin),
                            new NumberParameter("TotalVolume",  0, 999999, Math.Round(totalVolume, 2),  "总泵送量",   true,  UnitVolume),
                            new StringParameter("Message", quickStop ? "紧急停止完成" : "正常停止完成", "") { IsVisibleInVariableManager = false }
                        }
                    };
                })
            });
        }
    }
}
