// HighPreactor_ModbusRTU 的一部分：指令——全读、搅拌和加热开关。整个驱动的说明在 HighPreactor_ModbusRTU.cs 里。
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;
using System.IO.Ports;

namespace HighPreactor_ModbusRTU
{
    public partial class HighPreactor_ModbusRTU
    {
        /// <summary>全读、搅拌和加热开关</summary>
        private void RegisterOverviewAndSwitchCommands()
        {
            // 获取可视化界面参数
            Commands.Add(new DeviceCommand()
            {
                Name = "获取可视化界面参数",
                HelpText = "获取微型反应釜可视化界面参数数据",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("BathTemperatureSv",-1000, 10000, 0, "反应釜温度 SV", true, "℃"),
                        new NumberParameter("BathTemperaturePv",-1000, 10000, 0, "反应釜温度 PV", true, "℃"),
                        new NumberParameter("FurnacePv",-1000, 10000, 0, "反应釜炉温 PV", true, "℃"),
                        new NumberParameter("SpeedSv",-1000, 10000, 0, "反应釜搅拌速度 SV", true, "RPM"),
                        new NumberParameter("SpeedPv",-1000, 10000, 0, "反应釜搅拌速度 PV", true, "RPM"),
                        new NumberParameter("Pressure",-1000, 10000, 0, "反应釜压力", true, "Mpa"),
                        new NumberParameter("CtrlMode", 0, 7, 0, "当前控制模式", true),
                        new BooleanParameter("Start/Stop", false,"启动或停止搅拌", true) { Label = "搅拌" }.WithLabels("启动", "停止"),
                        new NumberParameter("Slope", 0.01, 10, 0,"反应釜升温斜率",true,"℃"),
                        new NumberParameter("Threshold", 0.1, 30, 0,"反应釜转换拟合阈值",true,"℃"),
                        new NumberParameter("RunTime", 0, 9999,0,"反应釜已运行时间",true,"MIN"),
                        new NumberParameter("RunningSection", 0, 8,0,"反应釜当前运行段",true),
                        new NumberParameter("SectionRunTime", 0, 3200,0,"当前段运行时间",true,"MIN"),
                        new NumberParameter("SectionRunTotal", 0, 3200,0,"当前段运行总时间",true,"MIN"),
                        new BooleanParameter("Open/Close", false,"加热开或关", true) { Label = "加热" }.WithLabels("开", "关"),
                        new NumberParameter("StatusCode", 0, 100,0,"电机运行状态码",true)
                    }
                },

                AsyncAction = AsyncWrapAction("获取可视化界面参数", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        float tempSv = 0;
                        float tempPv = 0;
                        float pressure = 0;
                        float speedSv = 0;
                        float speedPv = 0;
                        float furPv = 0;
                        int mode = 0;
                        int start = 0;
                        int slope = 0;
                        int threshold = 0;
                        int runTime = 0;
                        int duration = 0;
                        int total = 0;
                        int section = 0;
                        int heat = 0;
                        int status = 0;

                        // 走 MQTT 时网关可能少报个别值：只把那一个空着，别的照常给（串口直连不会走到这里）
                        var missing = new List<string>();
                        async Task<T> Opt<T>(Task<T> read, params string[] names)
                        {
                            try { return await read.ConfigureAwait(false); }
                            catch (MqttValueMissingException e)
                            {
                                missing.AddRange(names);
                                if (_mqttMissingSaid.Add(e.Identifier)) WarnLog($"{e.Message}，界面上这一项空着");
                                return default;
                            }
                        }

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            double bath, setp, stir; bool stirOn, heatOn;
                            lock (_simLock) { bath = SimBathTempNoLock(); setp = _simSetpointC; stir = _simStirRpm; stirOn = _simStirOn; heatOn = _simHeatOn; }
                            tempPv = (float)((bath + SimulationHub.Noise(0.2)) * 100);       // 釜温 PV *100(输出/100→℃)
                            tempSv = (float)(setp * 100);                                    // 釜温 SV *100
                            furPv = (float)((bath + 5.0 + SimulationHub.Noise(0.2)) * 100);  // 炉温略高于釜温
                            pressure = (float)(SimPressureBar(bath) * 100);                  // 釜压 *100(输出/100→Bar)
                            speedPv = stirOn ? (float)(stir + SimulationHub.Noise(3)) : 0;   // 搅拌 PV
                            speedSv = (float)stir;                                           // 搅拌 SV
                            mode = heatOn ? 1 : 0;                                           // 控制模式
                            start = stirOn ? 1 : 0;                                          // 搅拌启停
                            heat = heatOn ? 1 : 0;                                           // 加热开关
                            slope = 100;                                                     // 升温斜率 1.00℃(输出/100)
                            threshold = 500;                                                 // 转换拟合阈值 5.00℃(输出/100)
                        }
                        else
                        {
                            // 釜温 PV
                            byte[] frame = BuildReadCmd(0, 2);
                            tempPv = await Opt(SendAndReceiveWrapperAsync(frame, CancellationToken.None, SendAndParseInt32Async), "BathTemperaturePv");
                            // 釜温 SV
                            frame = BuildReadCmd(0x0032, 2);
                            tempSv = await Opt(SendAndReceiveWrapperAsync(frame, CancellationToken.None, SendAndParseInt32Async), "BathTemperatureSv");
                            // 压力
                            frame = BuildReadCmd(0x0106, 1);
                            pressure = await Opt(SendAndReceiveWrapperAsync(frame, CancellationToken.None, SendAndParseInt16Async), "Pressure");
                            // 搅拌速度 PV
                            frame = BuildReadCmd(251, 1);
                            speedPv = await Opt(SendAndReceiveWrapperAsync(frame, CancellationToken.None, SendAndParseInt16Async), "SpeedPv");
                            // 搅拌速度 SV
                            frame = BuildReadCmd(252, 1);
                            speedSv = await Opt(SendAndReceiveWrapperAsync(frame, CancellationToken.None, SendAndParseInt16Async), "SpeedSv");
                            // 炉温 PV
                            frame = BuildReadCmd(4, 2);
                            furPv = await Opt(SendAndReceiveWrapperAsync(frame, CancellationToken.None, SendAndParseInt32Async), "FurnacePv");
                            // 设备当前控制模式
                            frame = BuildReadCmd(56, 1);
                            mode = await Opt(SendAndReceiveWrapperAsync(frame, CancellationToken.None, SendAndParseInt16Async), "CtrlMode");
                            // 搅拌是启动还是停止
                            frame = BuildReadCmd(253, 1);
                            start = await Opt(SendAndReceiveWrapperAsync(frame, CancellationToken.None, SendAndParseInt16Async), "Start/Stop");
                            // 升温斜率
                            frame = BuildReadCmd(0x0081, 1);
                            slope = await Opt(SendAndReceiveWrapperAsync(frame, CancellationToken.None, SendAndParseInt16Async), "Slope");
                            // 转换拟合阈值
                            frame = BuildReadCmd(0x007F, 1);
                            threshold = await Opt(SendAndReceiveWrapperAsync(frame, CancellationToken.None, SendAndParseInt16Async), "Threshold");
                            // 运行时间
                            frame = BuildReadCmd(0x0104, 1);
                            runTime = await Opt(SendAndReceiveWrapperAsync(frame, CancellationToken.None, SendAndParseInt16Async), "RunTime");
                            // 当前段时间数据
                            frame = BuildReadCmd(0x01F5, 3);
                            short[] result = await Opt(SendAndReceiveWrapperAsync(frame, CancellationToken.None, SendAndParseInt16ArrayAsync), "RunningSection", "SectionRunTime", "SectionRunTotal");
                            if (result != null && result.Length == 3)
                            {
                                section = result[0];
                                duration = result[1];
                                total = result[2];
                            }
                            //加热启动 / 停止
                            frame = BuildReadCmd(54, 1);
                            heat = await Opt(SendAndReceiveWrapperAsync(frame, CancellationToken.None, SendAndParseInt16Async), "Open/Close");
                            // 电机运行状态
                            frame = BuildReadCmd(250, 1);
                            status = await Opt(SendAndReceiveWrapperAsync(frame, CancellationToken.None, SendAndParseInt16Async), "StatusCode");
                        }

                        var output = new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new NumberParameter("BathTemperatureSv",-1000, 10000, tempSv/100.0, "反应釜温度 SV", true, "℃"),
                                new NumberParameter("BathTemperaturePv",-1000, 10000, tempPv/100.0, "反应釜温度 PV", true, "℃"),
                                new NumberParameter("FurnacePv",-1000, 10000, furPv/100.0, "反应釜炉温 PV", true, "℃"),
                                new NumberParameter("SpeedSv",-1000, 10000, speedSv, "反应釜搅拌速度 SV", true, "RPM"),
                                new NumberParameter("SpeedPv",-1000, 10000, speedPv, "反应釜搅拌速度 PV", true, "RPM"),
                                new NumberParameter("Pressure",-1000, 10000, pressure/100.0, "反应釜压力", true, "Mpa"),
                                new NumberParameter("CtrlMode", 0, 7, mode, "当前控制模式", true),
                                new BooleanParameter("Start/Stop", start == 1,"启动或停止搅拌", true) { Label = "搅拌" }.WithLabels("启动", "停止"),
                                new NumberParameter("Slope", 0.01, 10, slope/100.0,"反应釜升温斜率",true,"℃"),
                                new NumberParameter("Threshold", 0.1, 30, threshold/100.0,"反应釜转换拟合阈值",true,"℃"),
                                new NumberParameter("RunTime", 0, 9999,runTime,"反应釜已运行时间",true,"MIN"),
                                new NumberParameter("RunningSection", 0, 8, section,"反应釜当前运行段",true),
                                new NumberParameter("SectionRunTime", 0, 3200, duration/10.0,"当前段运行时间",true,"MIN"),
                                new NumberParameter("SectionRunTotal", 0, 3200, total/10.0,"当前段运行总时间",true,"MIN"),
                                new BooleanParameter("Open/Close", heat == 1,"加热开或关", true) { Label = "加热" }.WithLabels("开", "关"),
                                new NumberParameter("StatusCode", 0, 100, status,"电机运行状态码",true)
                            }
                        };
                        foreach (var gone in output.Variables.Where(v => missing.Contains(v.Name)).ToList()) output.Variables.Remove(gone);
                        return output;
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"微反应釜可视化界面参数获取失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 搅拌启动(0：停止，1：启动)
            Commands.Add(new DeviceCommand()
            {
                Name = "搅拌启动/停止",
                HelpText = "微反应釜搅拌启动或停止",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("Start/Stop", 0, 1, 0,"搅拌", true).WithChoices((1, "启动"), (0, "停止"))
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "成功启动或停止搅拌", true),
                        new NumberParameter("SetValue", 0, 1, 0, "启动/停止搅拌", true)
                    }
                },

                AsyncAction = AsyncWrapAction("搅拌启动/停止", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        ushort value = parameter.GetValue<ushort>("Start/Stop");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            success = true;
                            lock (_simLock) { _simStirOn = (value == 1); }
                            InfoLog($"模拟模式启动或停止搅拌，结果（Success：{success}，SetValue：{value}）");
                        }
                        else
                        {
                            byte[] frame = BuildWriteCmd(253, value);
                            DebugLog($"启动或停止搅拌的求情报文：[{BitConverter.ToString(frame)}]");
                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                            InfoLog($"启动或停止微反应器搅拌，结果（Success：{success}，SetValue：{value}）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", success, "成功启动或停止搅拌", true),
                                new NumberParameter("SetValue", 0, 1, value, "启动/停止搅拌", true)
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"微反应釜搅拌启动或停止失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 获取设备当前控制模式
            Commands.Add(new DeviceCommand()
            {
                Name = "获取当前控制模式",
                HelpText = "获取微反应器设备的控制模式",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                   {
                       new NumberParameter("CtrlMode", 0, 7, 0, "当前控制模式", true)
                   }
                },

                AsyncAction = AsyncWrapAction("获取当前控制模式", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        int mode = 0;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            lock (_simLock) { mode = _simHeatOn ? 1 : 0; }
                            InfoLog($"模拟模式获取设备当前控制模式，结果（Mode：{mode}）");
                        }
                        else
                        {
                            byte[] frame = BuildReadCmd(56, 1);
                            mode = await SendAndReceiveWrapperAsync(frame, CancellationToken.None, SendAndParseInt16Async);
                            InfoLog($"获取微反应器设备当前控制模式，结果（Mode：{mode}）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new NumberParameter("CtrlMode", 0, 7, mode, "当前控制模式", true)
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取微反应器当前控制模式失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 加热开/关
            Commands.Add(new DeviceCommand()
            {
                Name = "加热开/关",
                HelpText = "微反应釜搅拌启动或停止",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("Heat", 0, 1, 0,"加热", true).WithChoices((1, "开"), (0, "关"))
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "加热开/关成功", true),
                        new NumberParameter("SetValue", 0, 1, 0, "是否加热", true)
                    }
                },

                AsyncAction = AsyncWrapAction("加热开/关", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        ushort value = parameter.GetValue<ushort>("Heat");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            success = true;
                            lock (_simLock) { SimReanchorNoLock(); _simHeatOn = (value == 1); }
                            InfoLog($"模拟模式启动加热或停止加热，结果（Success：{success}，SetValue：{value}）");
                        }
                        else
                        {
                            byte[] frame = BuildWriteCmd(54, value);
                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                            InfoLog($"启动或停止微反应器加热，结果（Success：{success}，SetValue：{value}）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", success, "加热开/关成功", true),
                                new NumberParameter("SetValue", 0, 1, value, "是否加热", true)
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"微反应釜加热启动或停止失败：{e.Message}");
                        throw;
                    }
                })
            });
        }
    }
}
