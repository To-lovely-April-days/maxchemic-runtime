// MagneticStirrer_ModbusRTU 的一部分：界面联动。整个驱动的说明在 MagneticStirrer_ModbusRTU.cs 里。
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;

namespace MagneticStirrer_ModbusRTU
{
    public partial class MagneticStirrer_ModbusRTU
    {
        // ── UI 双向联动(设备 ↔ 画布自定义控件 MagneticStirrerControl) ──

        /// <summary>设备状态变化事件(设备 → UI)。</summary>
        public event EventHandler<DeviceControlStateChangedEventArgs> ControlStateChanged;

        private void RaiseControlStateChanged(string stateName, object stateValue)
        {
            try
            {
                ControlStateChanged?.Invoke(this, new DeviceControlStateChangedEventArgs
                {
                    DeviceId = DeviceId,
                    ComId = ComId,
                    StateName = stateName,
                    StateValue = stateValue
                });
            }
            catch (Exception ex)
            {
                // UI 侧异常不能影响设备通信
                _logger?.LogWarning("推送状态到 UI 失败:{State} {Message}", stateName, ex.Message);
            }
        }

        /// <summary>把一轮读数推给 UI。只推变化项,避免每 2 秒刷一遍全量。</summary>
        private void PushReadingsToUI(double extTemp, double tempSv, int speedMeasured,
                                     int speedSv, bool tempOn, bool speedOn)
        {
            if (Math.Abs(extTemp - _lastExtTemp) >= 0.05)
            {
                _lastExtTemp = extTemp;
                RaiseControlStateChanged("ExternalTemperature", extTemp);
            }
            if (Math.Abs(tempSv - _lastTempSv) >= 0.05)
            {
                _lastTempSv = tempSv;
                RaiseControlStateChanged("TemperatureSV", tempSv);
            }
            if (speedMeasured != _lastSpeed)
            {
                _lastSpeed = speedMeasured;
                RaiseControlStateChanged("SpeedMeasured", (double)speedMeasured);
            }
            if (speedSv != _lastSpeedSv)
            {
                _lastSpeedSv = speedSv;
                RaiseControlStateChanged("SpeedSV", (double)speedSv);
            }
            if (tempOn != _lastTempOn)
            {
                _lastTempOn = tempOn;
                RaiseControlStateChanged("TemperatureSwitch", tempOn);
            }
            if (speedOn != _lastSpeedOn)
            {
                _lastSpeedOn = speedOn;
                RaiseControlStateChanged("SpeedSwitch", speedOn);
            }
        }

        /// <summary>
        /// 从 UI 接收命令(UI → 设备)。控件上的三个触控键点下来走这里,
        /// 最终仍然只调用「温度控制」「搅拌控制」这两条写指令。
        /// </summary>
        public async Task<CommandExecutionResult> ExecuteUICommandAsync(
            string commandName, Dictionary<string, object> parameters = null)
        {
            try
            {
                InfoLog($"收到UI命令: {commandName}");

                switch (commandName)
                {
                    case "温度控制":
                        {
                            double sv = GetParam(parameters, "TargetTemperature", _lastTempSv);
                            bool onOff = GetParam(parameters, "TemperatureSwitch", !_lastTempOn);
                            return await InvokeCommandFromUIAsync("温度控制", new DeviceParameters()
                            {
                                Variables = new ObservableCollection<ParameterBase>()
                                {
                                    new NumberParameter("TargetTemperature", 0, 600, sv, "温度设定值", true, "℃"),
                                    new BooleanParameter("TemperatureSwitch", onOff, "温度开关", true).WithLabels("启动", "停止")
                                }
                            });
                        }

                    case "搅拌控制":
                        {
                            double sv = GetParam(parameters, "TargetSpeed", _lastSpeedSv);
                            bool onOff = GetParam(parameters, "SpeedSwitch", !_lastSpeedOn);
                            double h = GetParam(parameters, "TimeHour", 0.0);
                            double m = GetParam(parameters, "TimeMinute", 0.0);
                            double s = GetParam(parameters, "TimeSecond", 0.0);
                            return await InvokeCommandFromUIAsync("搅拌控制", new DeviceParameters()
                            {
                                Variables = new ObservableCollection<ParameterBase>()
                                {
                                    new NumberParameter("TimeHour", 0, 99, h, "时间设定-小时", true, "小时"),
                                    new NumberParameter("TimeMinute", 0, 59, m, "时间设定-分钟", true, "分钟"),
                                    new NumberParameter("TimeSecond", 0, 59, s, "时间设定-秒", true, "秒"),
                                    new NumberParameter("TargetSpeed", 0, 6000, sv, "速度设定值", true, "RPM"),
                                    new BooleanParameter("SpeedSwitch", onOff, "速度开关", true).WithLabels("启动", "停止")
                                }
                            });
                        }

                    case "获取所有数据":
                        return await InvokeCommandFromUIAsync("获取所有数据", new DeviceParameters());

                    default:
                        return new CommandExecutionResult { Success = false, Message = $"未识别的命令: {commandName}" };
                }
            }
            catch (Exception ex)
            {
                ErrorLog($"执行UI命令失败: {commandName}", ex);
                return new CommandExecutionResult { Success = false, Message = ex.Message, Exception = ex };
            }
        }

        /// <summary>按名字找到已注册的 DeviceCommand 并执行,把输出打包成 CommandExecutionResult。</summary>
        private async Task<CommandExecutionResult> InvokeCommandFromUIAsync(string commandName, DeviceParameters input)
        {
            var cmd = Commands.FirstOrDefault(c => c.Name == commandName);
            if (cmd?.AsyncAction == null)
                return new CommandExecutionResult { Success = false, Message = $"命令不可用: {commandName}" };

            var output = await cmd.AsyncAction(input);

            var result = new CommandExecutionResult { Success = true, Message = $"{commandName} 完成" };
            if (output?.Variables != null)
            {
                foreach (var v in output.Variables)
                    result.OutputData[v.Name] = v.Value;

                // 写指令带 Success 输出,以它为准
                if (result.OutputData.TryGetValue("Success", out var ok) && ok is bool okFlag)
                {
                    result.Success = okFlag;
                    if (!okFlag) result.Message = $"{commandName} 失败";
                }
            }
            return result;
        }

        private static double GetParam(Dictionary<string, object> parameters, string key, double fallback)
        {
            if (parameters != null && parameters.TryGetValue(key, out var v) && v != null
                && double.TryParse(v.ToString(), out var d)) return d;
            return fallback;
        }

        private static bool GetParam(Dictionary<string, object> parameters, string key, bool fallback)
        {
            if (parameters != null && parameters.TryGetValue(key, out var v) && v != null
                && bool.TryParse(v.ToString(), out var b)) return b;
            return fallback;
        }

        /// <summary>当前状态快照,供控件初始化显示。</summary>
        public override DeviceState GetCurrentState()
        {
            return new DeviceState
            {
                States = new Dictionary<string, object>
                {
                    ["ExternalTemperature"] = _lastExtTemp,
                    ["TemperatureSV"] = _lastTempSv,
                    ["SpeedMeasured"] = (double)_lastSpeed,
                    ["SpeedSV"] = (double)_lastSpeedSv,
                    ["TemperatureSwitch"] = _lastTempOn,
                    ["SpeedSwitch"] = _lastSpeedOn
                }
            };
        }
    }
}
