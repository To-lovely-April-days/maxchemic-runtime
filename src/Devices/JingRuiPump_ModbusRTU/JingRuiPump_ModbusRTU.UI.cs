// JingRuiPump_ModbusRTU 的一部分：界面联动。整个驱动的说明在 JingRuiPump_ModbusRTU.cs 里。
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;

namespace JingRuiPump_ModbusRTU
{
    public partial class JingRuiPump_ModbusRTU
    {
        // ── UI 联动(设备 → 设备屏幕 / 命令面板) ──

        /// <summary>把一轮读数推给 UI。只推变化项,避免每秒刷一遍全量。</summary>
        private void PushReadingsToUI(double flowPv, double flowSv, double pressure,
                                      bool running, bool dosing, int fault)
        {

            if (Math.Abs(flowPv - _lastFlowPv) >= 0.005)
            {
                _lastFlowPv = flowPv;
                OnStateChanged("Flow", flowPv);
            }
            if (Math.Abs(flowSv - _lastFlowSv) >= 0.005)
            {
                _lastFlowSv = flowSv;
                OnStateChanged("FlowSV", flowSv);
            }
            if (Math.Abs(pressure - _lastPressure) >= 0.0005)
            {
                _lastPressure = pressure;
                OnStateChanged("Pressure", pressure);
            }
            if (running != _lastRunning)
            {
                _lastRunning = running;
                OnStateChanged("IsRunning", running);
            }
            if (dosing != _lastDosing)
            {
                _lastDosing = dosing;
                OnStateChanged("IsDosing", dosing);
            }
            if (fault != _lastFault)
            {
                _lastFault = fault;
                OnStateChanged("FaultCode", (double)fault);
            }
        }

        /// <summary>
        /// 从 UI 接收命令(UI → 设备)。画布控件与设备屏幕上的按钮走这里,
        /// 最终仍然只调用上面注册的那几条命令,不另开一套通讯路径。
        /// </summary>
        public override async Task<CommandExecutionResult> ExecuteUICommandAsync(
            string commandName, Dictionary<string, object> parameters = null)
        {
            try
            {
                InfoLog($"收到UI命令: {commandName}");

                switch (commandName)
                {
                    case "设置流量":
                    case "按流量启动":
                        {
                            double flow = GetParam(parameters, "TargetFlow", _lastFlowSv);
                            return await InvokeCommandFromUIAsync(commandName, new DeviceParameters()
                            {
                                Variables = new ObservableCollection<ParameterBase>()
                                {
                                    new NumberParameter("TargetFlow", 0, 299.99, flow, "流量设定值", true, "mL/min")
                                }
                            });
                        }

                    case "定量输送":
                        {
                            double volume = GetParam(parameters, "Volume", _lastDoseVolume > 0 ? _lastDoseVolume : 10);
                            double flow = GetParam(parameters, "TargetFlow", 0.0);
                            return await InvokeCommandFromUIAsync("定量输送", new DeviceParameters()
                            {
                                Variables = new ObservableCollection<ParameterBase>()
                                {
                                    new NumberParameter("Volume", 0.1, 2999.9, volume, "定量体积", true, "mL"),
                                    new NumberParameter("TargetFlow", 0, 299.99, flow, "定量流量", true, "mL/min")
                                }
                            });
                        }

                    case "设置压力上下限":
                        {
                            double pMax = GetParam(parameters, "PressureMax", _lastPressureMax);
                            double pMin = GetParam(parameters, "PressureMin", _lastPressureMin);
                            return await InvokeCommandFromUIAsync("设置压力上下限", new DeviceParameters()
                            {
                                Variables = new ObservableCollection<ParameterBase>()
                                {
                                    new NumberParameter("PressureMax", 0, 19.9, pMax, "压力上限", true, "MPa"),
                                    new NumberParameter("PressureMin", 0, 19.9, pMin, "压力下限", true, "MPa")
                                }
                            });
                        }

                    case "启动泵":
                    case "停止泵":
                    case "压力校零":
                    case "故障消除":
                    case "读序列号后四位":
                    case "获取所有数据":
                        return await InvokeCommandFromUIAsync(commandName, new DeviceParameters());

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

        /// <summary>当前状态快照,供控件与屏幕初始化显示。</summary>
        public override DeviceState GetCurrentState()
        {
            return new DeviceState
            {
                States = new Dictionary<string, object>
                {
                    ["Flow"] = _lastFlowPv,
                    ["FlowSV"] = _lastFlowSv,
                    ["Pressure"] = _lastPressure,
                    ["PressureMax"] = _lastPressureMax,
                    ["PressureMin"] = _lastPressureMin,
                    ["IsRunning"] = _lastRunning,
                    ["IsDosing"] = _lastDosing,
                    ["FaultCode"] = (double)_lastFault
                }
            };
        }
    }
}
