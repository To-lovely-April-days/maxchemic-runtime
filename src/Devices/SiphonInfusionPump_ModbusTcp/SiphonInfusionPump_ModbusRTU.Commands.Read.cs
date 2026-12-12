// SiphonInfusionPump_ModbusRTU 的一部分：指令——读。整个驱动的说明在 SiphonInfusionPump_ModbusRTU.cs 里。
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;

namespace SiphonInfusionPump_ModbusTcp
{
    public partial class SiphonInfusionPump_ModbusRTU
    {
        /// <summary>读</summary>
        private void RegisterReadCommands()
        {
            // 获取实时压力 0x04
            Commands.Add(new DeviceCommand()
            {
                Name = "获取实时压力",
                ImageLocation = "",
                HelpText = "获取平流输液泵的实时压力",
                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("Pressure", 0, 5000, 0, "实时压力", true, "Mpa")
                    }
                },
                AsyncAction = AsyncWrapAction("获取实时压力", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        double pressure = 0;
                        if (IsSimulationMode)
                        {
                            await Task.Delay(2000);
                            lock (_simPumpLock) { pressure = _simPumpOn ? 20 + SimulationHub.Noise(1) : 0; } // 输出/10→运行时~2.0MPa
                            InfoLog($"模拟模式获取平流输液泵实时压力,结果({pressure})");
                        }
                        else
                        {
                            byte[] sendCmd = BuildReadCmd(register: 0x0004, count: 0x0001);
                            pressure = await SendAndParseInt16Async(sendCmd, CancellationToken.None);
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new NumberParameter("Pressure", 0, 5000, pressure / 10.0, "实时压力", true, "Mpa")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取平流输液泵实时压力失败:{e.Message}");
                        throw;
                    }
                })
            });

            // 获取压力上限 0x02
            Commands.Add(new DeviceCommand()
            {
                Name = "获取压力上限",
                ImageLocation = "",
                HelpText = "获取平流输液泵的压力上限",
                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("UpperLimit", 0, 5000, 0, "压力上限", true, "Mpa")
                    }
                },
                AsyncAction = AsyncWrapAction("获取压力上限", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        double pressure = 0;
                        if (IsSimulationMode)
                        {
                            await Task.Delay(2000);
                            pressure = 100; // 输出/10→10.0MPa 压力上限
                            InfoLog($"模拟模式获取平流输液泵压力上限,结果({pressure})");
                        }
                        else
                        {
                            byte[] sendCmd = BuildReadCmd(register: 0x0002, count: 0x0001);
                            pressure = await SendAndParseInt16Async(sendCmd, CancellationToken.None);
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new NumberParameter("UpperLimit", 0, 25, pressure / 10.0, "压力上限", true, "Mpa")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取平流输液泵压力上限失败:{e.Message}");
                        throw;
                    }
                })
            });

            // 获取压力下限 0x03
            Commands.Add(new DeviceCommand()
            {
                Name = "获取压力下限",
                ImageLocation = "",
                HelpText = "获取平流输液泵的压力下限",
                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("LowerLimit", 0, 420, 0, "压力下限", true, "Mpa")
                    }
                },
                AsyncAction = AsyncWrapAction("获取压力下限", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        double pressure = 0;
                        if (IsSimulationMode)
                        {
                            await Task.Delay(2000);
                            pressure = 0; // 压力下限 0.0MPa
                            InfoLog($"模拟模式获取平流输液泵压力下限,结果({pressure})");
                        }
                        else
                        {
                            byte[] sendCmd = BuildReadCmd(register: 0x0003, count: 0x0001);
                            pressure = await SendAndParseInt16Async(sendCmd, CancellationToken.None);
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new NumberParameter("LowerLimit", 0, 25, pressure / 10.0, "压力下限", true, "Mpa")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取平流输液泵压力下限失败:{e.Message}");
                        throw;
                    }
                })
            });

            // 获取流量 0x00
            Commands.Add(new DeviceCommand()
            {
                Name = "获取流量",
                ImageLocation = "",
                HelpText = "获取平流输液泵的流量",
                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("Flow", 0, 9999, 0, "流量", true, "ml/min")
                    }
                },
                AsyncAction = AsyncWrapAction("获取流量", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        double flow = 0;
                        if (IsSimulationMode)
                        {
                            await Task.Delay(2000);
                            lock (_simPumpLock) { flow = _simPumpOn ? _simPumpFlow * 100 : 0; } // 输出/100→ml/min
                            InfoLog($"模拟模式获取平流输液泵流量,结果({flow})");
                        }
                        else
                        {
                            byte[] sendCmd = BuildReadCmd(register: 0x0000, count: 0x0001);
                            flow = await SendAndParseInt16Async(sendCmd, CancellationToken.None);
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new NumberParameter("Flow", 0, 9999, flow / 100.0, "流量", true, "ml/min")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取平流输液泵流量:{e.Message}");
                        throw;
                    }
                })
            });

            // 获取流量2 0x01
            Commands.Add(new DeviceCommand()
            {
                Name = "获取流量2",
                ImageLocation = "",
                HelpText = "获取平流输液泵的流量2",
                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("Flow2", 0, 9999, 0, "流量", true, "ml/min")
                    }
                },
                AsyncAction = AsyncWrapAction("获取流量2", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        double flow = 0;
                        if (IsSimulationMode)
                        {
                            await Task.Delay(2000);
                            flow = 0; // 流量2(未使用)
                            InfoLog($"模拟模式获取平流输液泵流量2,结果({flow})");
                        }
                        else
                        {
                            byte[] sendCmd = BuildReadCmd(register: 0x0001, count: 0x0001);
                            flow = await SendAndParseInt16Async(sendCmd, CancellationToken.None);
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new NumberParameter("Flow2", 0, 9999, flow / 10.0, "流量2", true, "ml/min")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取平流输液泵流量2失败:{e.Message}");
                        throw;
                    }
                })
            });

            // 获取所有数据，可视化见面轮询用
            Commands.Add(new DeviceCommand()
            {
                Name = "获取所有数据",
                HelpText = "获取平流输液泵所有数据",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("Flow", -10000, 100000, 0,"平流输液泵当前流量", true, "Ml/Min"),
                        new NumberParameter("Pressure", -10000, 100000, 0,"平流输液泵当前压力", true, "Mpa"),
                        new NumberParameter("Run", -10000, 100000, 0,"平流输液泵是否启动", true),
                        new NumberParameter("Stop", -10000, 100000, 0,"平流输液泵是否停止", true)
                    }
                },

                AsyncAction = AsyncWrapAction("获取所有数据", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        short flow = 0;
                        short pressure = 0;
                        short run = 0;
                        short stop = 0;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            lock (_simPumpLock)
                            {
                                flow = (short)(_simPumpOn ? _simPumpFlow * 100 : 0); // 输出/100→ml/min
                                run = (short)(_simPumpOn ? 1 : 0);
                            }
                            pressure = 0;                        // 流量2(未使用)
                            stop = (short)(run == 1 ? 0 : 1);
                        }
                        else
                        {
                            byte[] frame = BuildReadCmd(register: 0x0000, count: 0x0008);
                            short[] result = await SendAndParseInt16ArrayAsync(frame, CancellationToken.None);
                            if (result?.Length == 8)
                            {
                                flow = result[0];    // 寄存器地址 0
                                pressure = result[4];// 寄存器地址 4
                                run = result[5];     // 寄存器地址 5
                                stop = result[7];    // 寄存器地址 7
                            }
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new NumberParameter("Flow", -10000, 100000, flow/100.0,"平流输液泵当前流量", true, "Ml/Min"),
                                new NumberParameter("Pressure", -10000, 100000, pressure/10.0,"平流输液泵当前压力", true, "Mpa"),
                                new NumberParameter("Run", -10000, 100000, run,"平流输液泵是否启动", true),
                                new NumberParameter("Stop", -10000, 100000, stop,"平流输液泵是否停止", true)
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取平流输液泵所有数据失败：{e.Message}");
                        throw;
                    }
                })
            });
        }
    }
}
