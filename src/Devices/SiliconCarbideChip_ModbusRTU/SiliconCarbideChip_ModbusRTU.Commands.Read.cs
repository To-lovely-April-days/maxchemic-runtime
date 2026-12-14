// SiliconCarbideChip_ModbusRTU 的一部分：指令——读。整个驱动的说明在 SiliconCarbideChip_ModbusRTU.cs 里。
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;
using System.IO.Ports;

namespace SiliconCarbideChip_ModbusRTU
{
    public partial class SiliconCarbideChip_ModbusRTU
    {
        /// <summary>读</summary>
        private void RegisterReadCommands()
        {
            // 获取温度
            Commands.Add(new DeviceCommand()
            {
                Name = "获取温度",
                HelpText = "获取进料系统集成碳化硅芯片温度",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("T1",0,1000,0,"温度 T1",true,"℃"),
                        new NumberParameter("T2",0,1000,0,"温度 T2",true,"℃"),
                        new NumberParameter("T3",0,1000,0,"温度 T3",true,"℃"),
                        new NumberParameter("T4",0,1000,0,"温度 T4",true,"℃"),
                        new NumberParameter("T5",0,1000,0,"温度 T5",true,"℃"),
                        new NumberParameter("T6",0,1000,0,"温度 T6",true,"℃")
                    }
                },

                AsyncAction = AsyncWrapAction("获取温度", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        float[] temperature = new float[6];

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            // 关键物理耦合：碳化硅芯片温度由高低温载热流体决定。
                            // 跟随模拟中枢的回路温度(高低温 SV 一阶趋近值)，各测点带微小固定偏差与噪声。
                            double[] offsets = { 0.0, -1.0, 1.0, -1.5, 1.5, -0.5 };
                            for (int i = 0; i < 6; i++)
                                temperature[i] = (float)SimulationHub.GetReactorTemperatureC(offsets[i], 0.3);
                            InfoLog($"模拟模式获取进料系统集成碳化硅芯片温度，T1~T6 跟随高低温回路温度（{SimulationHub.LoopTemperatureC:F1} ℃）");
                        }
                        else
                        {
                            byte[] buffers = BuildReadCmd(0, 12);
                            temperature = await SendAndReceiveWrapperAsync(buffers, CancellationToken.None, SendAndParseSingleArrayAsync);
                            if (temperature == null || temperature.Length != 6)
                            {
                                temperature = new float[6];
                            }
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new NumberParameter("T1",0,1000, Math.Round(temperature[0], 1),"温度 T1",true,"℃"),
                                new NumberParameter("T2",0,1000, Math.Round(temperature[1], 1),"温度 T2",true,"℃"),
                                new NumberParameter("T3",0,1000, Math.Round(temperature[2], 1),"温度 T3",true,"℃"),
                                new NumberParameter("T4",0,1000, Math.Round(temperature[3], 1),"温度 T4",true,"℃"),
                                new NumberParameter("T5",0,1000, Math.Round(temperature[4], 1),"温度 T5",true,"℃"),
                                new NumberParameter("T6",0,1000, Math.Round(temperature[5], 1),"温度 T6",true,"℃")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取进料系统集成碳化硅芯片温度失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 获取背压阀压力P
            Commands.Add(new DeviceCommand()
            {
                Name = "获取背压阀压力P",
                HelpText = "获取进料系统集成碳化硅芯片背压阀压力P",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("Pressure",0,1000,0,"背压阀压力P",true,"Bar")
                    }
                },

                Action = WrapAction("获取背压阀压力P", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        float pressure = 0;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            pressure = (float)(3.0 + SimulationHub.Noise(0.1));   // 背压阀压力稳定在 ~3 Bar
                            InfoLog($"模拟模式获取进料系统集成碳化硅芯片背压阀压力P，结果（{pressure} Bar）");
                        }
                        else
                        {
                            byte[] buffers = BuildReadCmd(0x0C, 2);
                            pressure = await SendAndReceiveWrapperAsync(buffers, CancellationToken.None, SendAndParseSingleAsync);
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new NumberParameter("Pressure",0,1000, Math.Round(pressure, 2),"背压阀压力P",true,"Bar")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取进料系统集成碳化硅芯片背压阀压力P失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 获取背压阀模式
            Commands.Add(new DeviceCommand()
            {
                Name = "获取背压阀模式",
                HelpText = "获取进料系统集成碳化硅芯片背压阀模式",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("Mode",0,1000,0,"背压阀模式",true)
                    }
                },

                Action = WrapAction("获取背压阀模式", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        int mode = 0;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            mode = 4;   // 背压阀模式(固定)
                            InfoLog($"模拟模式获取进料系统集成碳化硅芯片背压阀模式，结果（{mode}）");
                        }
                        else
                        {
                            byte[] buffers = BuildReadCmd(0x0E, 1);
                            mode = await SendAndReceiveWrapperAsync(buffers, CancellationToken.None, SendAndParseInt16Async);
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new NumberParameter("Mode",0,1000,mode,"背压阀模式",true)
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取进料系统集成碳化硅芯片背压阀模式失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 获取背压阀SV%
            Commands.Add(new DeviceCommand()
            {
                Name = "获取背压阀SV%",
                HelpText = "获取进料系统集成碳化硅芯片背压阀SV%",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("SV%",0,1000,0,"背压阀SV%",true)
                    }
                },

                Action = WrapAction("获取背压阀SV%", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        int mode = 0;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            mode = 50;   // 背压阀开度 SV%
                            InfoLog($"模拟模式获取进料系统集成碳化硅芯片背压阀SV%，结果（{mode}）");
                        }
                        else
                        {
                            byte[] buffers = BuildReadCmd(0x0F, 1);
                            mode = await SendAndReceiveWrapperAsync(buffers, CancellationToken.None, SendAndParseInt16Async);
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new NumberParameter("SV%",0,1000,mode,"背压阀SV%",true)
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取进料系统集成碳化硅芯片背压阀SV%失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 获取背压阀P SV
            Commands.Add(new DeviceCommand()
            {
                Name = "获取背压阀P SV",
                HelpText = "获取进料系统集成碳化硅芯片背压阀P SV",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("P SV",0,1000,0,"背压阀P SV",true)
                    }
                },

                Action = WrapAction("获取背压阀P SV", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        int mode = 0;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            mode = 30;   // 背压阀 P SV
                            InfoLog($"模拟模式获取进料系统集成碳化硅芯片背压阀P SV，结果（{mode}）");
                        }
                        else
                        {
                            //byte[] frame = { slaveId, 0x03, 0x00, 0x10, 0x00, 0x01 };
                            byte[] buffers = BuildReadCmd(16, 1);
                            mode = await SendAndReceiveWrapperAsync(buffers, CancellationToken.None, SendAndParseInt16Async);
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new NumberParameter("P SV",0,1000,mode,"背压阀P SV",true)
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取进料系统集成碳化硅芯片背压阀P SV失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 获取背压阀 ON OFF
            Commands.Add(new DeviceCommand()
            {
                Name = "获取背压阀ON/OFF",
                HelpText = "获取进料系统集成碳化硅芯片背压阀ON/OFF",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("ON/OFF",0,1000,0,"背压阀ON/OFF",true)
                    }
                },

                Action = WrapAction("获取背压阀ON/OFF", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        int mode = 0;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            mode = 0;   // 0:运行
                            InfoLog($"模拟模式获取进料系统集成碳化硅芯片背压阀ON/OFF，结果（{mode}）");
                        }
                        else
                        {
                            //byte[] frame = { slaveId, 0x03, 0x00, 0x11, 0x00, 0x01 };
                            byte[] buffers = BuildReadCmd(17, 1);
                            mode = await SendAndReceiveWrapperAsync(buffers, CancellationToken.None, SendAndParseInt16Async);
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new NumberParameter("ON/OFF",0,1000,mode,"背压阀ON/OFF",true)
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取进料系统集成碳化硅芯片背压阀ON/OFF失败：{e.Message}");
                        throw;
                    }
                })
            });
            // 获取所有数据（屏幕轮询用，一条读全部 18 个寄存器）
            Commands.Add(new DeviceCommand()
            {
                Name = "获取所有数据",
                HelpText = "一次读取 T1~T6、背压阀压力P、模式、SV%、P_SV、ON/OFF（屏幕轮询用，共18寄存器）",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("T1",0,1000,0,"温度 T1",true,"℃"),
                        new NumberParameter("T2",0,1000,0,"温度 T2",true,"℃"),
                        new NumberParameter("T3",0,1000,0,"温度 T3",true,"℃"),
                        new NumberParameter("T4",0,1000,0,"温度 T4",true,"℃"),
                        new NumberParameter("T5",0,1000,0,"温度 T5",true,"℃"),
                        new NumberParameter("T6",0,1000,0,"温度 T6",true,"℃"),
                        new NumberParameter("Pressure",0,1000,0,"背压阀压力P",true,"Bar"),
                        new NumberParameter("Mode",0,1000,0,"背压阀模式",true),
                        new NumberParameter("SV%",0,1000,0,"背压阀SV%",true),
                        new NumberParameter("P SV",0,1000,0,"背压阀P SV",true),
                        new NumberParameter("ON/OFF",0,1,0,"背压阀ON/OFF(0:运行,1:停止)",true) { Label = "背压阀" }.WithChoices((0, "运行"), (1, "停止")),
                    }
                },

                AsyncAction = AsyncWrapAction("获取所有数据", async parameter =>
                {
                    ComId = Parameters.GetValue<string>("DeviceId");
                    float[] t = new float[6];
                    float press = 0;
                    int mode = 0, svp = 0, psv = 0, onoff = 0;

                    if (IsSimulationMode)
                    {
                        await Task.Delay(200);
                        // T1~T6 跟随高低温载热流体温度(模拟中枢回路温度)，各测点带微小偏差。
                        double[] offsets = { 0.0, -1.0, 1.0, -1.5, 1.5, -0.5 };
                        for (int i = 0; i < 6; i++) t[i] = (float)Math.Round(SimulationHub.GetReactorTemperatureC(offsets[i], 0.3), 1);
                        press = (float)Math.Round(3.0 + SimulationHub.Noise(0.1), 2);   // 背压阀压力稳定在 ~3 Bar
                        mode = 4;                                                        // 背压阀模式(固定)
                        svp = 50;                                                        // 背压阀开度 SV%
                        psv = 30;                                                        // 背压阀 P SV
                        onoff = 0;                                                       // 0:运行
                    }
                    else
                    {
                        // 一次读 18 个寄存器（地址 0~17）
                        byte[] frame = BuildReadCmd(0, 18);
                        ushort[] regs = await SendAndReceiveWrapperAsync(frame, CancellationToken.None, SendAndParseUInt16ArrayAsync);

                        if (regs != null && regs.Length >= 18)
                        {
                            // T1~T6：寄存器 0~11，每 2 个一组解 float（与 ByteArrayToSingleArray 同字节序 DCBA）
                            for (int i = 0; i < 6; i++)
                                t[i] = (float)Math.Round(RegsToFloat(regs[i * 2], regs[i * 2 + 1]), 1);
                            // 压力：寄存器 12~13
                            press = (float)Math.Round(RegsToFloat(regs[12], regs[13]), 2);
                            // Int 项
                            mode = (short)regs[14];
                            svp = (short)regs[15];
                            psv = (short)regs[16];
                            onoff = (short)regs[17];
                        }
                    }

                    return new DeviceParameters()
                    {
                        Variables = new ObservableCollection<ParameterBase>()
                        {
                            new NumberParameter("T1",0,1000,t[0],"温度 T1",true,"℃"),
                            new NumberParameter("T2",0,1000,t[1],"温度 T2",true,"℃"),
                            new NumberParameter("T3",0,1000,t[2],"温度 T3",true,"℃"),
                            new NumberParameter("T4",0,1000,t[3],"温度 T4",true,"℃"),
                            new NumberParameter("T5",0,1000,t[4],"温度 T5",true,"℃"),
                            new NumberParameter("T6",0,1000,t[5],"温度 T6",true,"℃"),
                            new NumberParameter("Pressure",0,1000,press,"背压阀压力P",true,"Bar"),
                            new NumberParameter("Mode",0,1000,mode,"背压阀模式",true),
                            new NumberParameter("SV%",0,1000,svp,"背压阀SV%",true),
                            new NumberParameter("P SV",0,1000,psv,"背压阀P SV",true),
                            new NumberParameter("ON/OFF",0,1,onoff,"背压阀ON/OFF(0:运行,1:停止)",true) { Label = "背压阀" }.WithChoices((0, "运行"), (1, "停止")),
                        }
                    };
                })
            });


            // 报警状态
            Commands.Add(new DeviceCommand()
            {
                Name = "获取报警状态",
                HelpText = "获取进料系统集成碳化硅芯片报警状态",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("AlarmStatus",false,"报警状态",true)
                    }
                },

                Action = WrapAction("获取报警状态", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        int mode = 0;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            mode = 0;   // 0:无报警
                            InfoLog($"模拟模式获取进料系统集成碳化硅芯片报警状态，结果（{mode == 1}）");
                        }
                        else
                        {
                            //byte[] frame = { slaveId, 0x03, 0x00, 0x1D, 0x00, 0x01 };
                            byte[] buffers = BuildReadCmd(29, 1);
                            mode = await SendAndReceiveWrapperAsync(buffers, CancellationToken.None, SendAndParseInt16Async);
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("AlarmStatus", mode == 1, "报警状态", true)
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取进料系统集成碳化硅芯片报警状态失败：{e.Message}");
                        throw;
                    }
                })
            });
        }
    }
}
