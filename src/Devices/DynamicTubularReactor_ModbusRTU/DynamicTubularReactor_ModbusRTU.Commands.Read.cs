// DynamicTubularReactor_ModbusRTU 的一部分：指令——读、全读。整个驱动的说明在 DynamicTubularReactor_ModbusRTU.cs 里。
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;
using System.IO.Ports;

namespace DynamicTubularReactor_ModbusRTU
{
    public partial class DynamicTubularReactor_ModbusRTU
    {
        /// <summary>读</summary>
        private void RegisterReadCommands()
        {
            // SV
            Commands.Add(new DeviceCommand()
            {
                Name = "获取搅拌 SV",
                HelpText = "获取100ml动态管反的搅拌 SV",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("SV", 0 , 1000, 0, "100ml动态管反的搅拌 SV", true, "RPM")
                    }
                },

                AsyncAction = AsyncWrapAction("获取搅拌 SV", async parameter =>
                {
                    float value = 0;
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");

                        if (IsSimulationMode)
                        {
                            await Task.Delay(2000);
                            value = new Random().Next(19, 100);
                        }
                        else
                        {
                            // 发送的指令报文
                            //byte[] frame = new byte[6];
                            //frame[0] = slaveId; // 从站地址
                            //frame[1] = 3;       // 功能码
                            //frame[2] = 0;       // 起始地址
                            //frame[3] = 0;
                            //frame[4] = 0;       // 读取数量
                            //frame[5] = 2;
                            byte[] frame = BuildReadCmd(0, 2);
                            value = await SendAndReceiveWrapperAsync(frame, CancellationToken.None, SendAndParseSingleAsync);
                        }
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取100ml动态官反搅拌 SV 失败：{e.Message}");
                        throw;
                    }

                    return new DeviceParameters()
                    {
                        Variables = new ObservableCollection<ParameterBase>()
                        {
                            new NumberParameter("SV", 0 , 1000, value, "100ml动态管反的搅拌 SV", true, "RPM")
                        }
                    };
                })
            });

            // PV
            Commands.Add(new DeviceCommand()
            {
                Name = "获取搅拌 PV",
                //ImageLocation = "",
                HelpText = "获取动态管反的搅拌 PV",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("PV", 0, 100, 0, "搅拌 PV", true, "RPM")
                    }
                },

                AsyncAction = AsyncWrapAction("获取搅拌 PV", async parameter =>
                {
                    float speed = 0;
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");

                        if (IsSimulationMode)
                        {
                            await Task.Delay(2000);
                            speed = new Random().Next(19, 100);
                        }
                        else
                        {
                            // 发送的指令报文
                            //byte[] frame = new byte[6] { slaveId, 3, 0, 2, 0, 2 };
                            byte[] frame = BuildReadCmd(2, 2);
                            speed = await SendAndReceiveWrapperAsync(frame, CancellationToken.None, SendAndParseSingleAsync);
                        }
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取100ml动态管式反应釜搅拌 PV 失败：{e.Message}");
                        throw;
                    }

                    return new DeviceParameters()
                    {
                        Variables = new ObservableCollection<ParameterBase>()
                        {
                            new NumberParameter("PV", 0 , 1000, speed, "搅拌 PV", true, "RPM")
                        }
                    };
                })
            });

            // 获取釜温
            Commands.Add(new DeviceCommand()
            {
                Name = "获取反应釜温度",
                HelpText = "获取100ml动态管反的温度",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("Temperature", 0, 1000, 0, "反应釜温度", true, "℃")
                    }
                },

                AsyncAction = AsyncWrapAction("获取反应釜温度", async parameter =>
                {
                    float temperature = 0;
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");

                        if (IsSimulationMode)
                        {
                            await Task.Delay(2000);
                            temperature = new Random().Next(19, 100);
                        }
                        else
                        {
                            // 发送的指令报文
                            //byte[] frame = new byte[6] { slaveId, 3, 0, 4, 0, 2 };
                            byte[] frame = BuildReadCmd(4, 2);
                            temperature = await SendAndReceiveWrapperAsync(frame, CancellationToken.None, SendAndParseSingleAsync);
                            
                        }
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取100ml动态管式反应釜温度失败:{e.Message}");
                        throw;
                    }

                    return new DeviceParameters()
                    {
                        Variables = new ObservableCollection<ParameterBase>()
                        {
                            new NumberParameter("Temperature", 0, 1000, temperature, "反应釜温度", true, "℃")
                        }
                    };
                })
            });

            // 获取反应釜压力
            Commands.Add(new DeviceCommand()
            {
                Name = "获取反应釜压力",
                HelpText = "获取100ml动态管反的压力",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("Pressure", 0, 1000, 0, "反应釜压力", true, "Mpa")
                    }
                },

                AsyncAction = AsyncWrapAction("获取反应釜压力", async parameter =>
                {
                    float pressure = 0;
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");

                        if (IsSimulationMode)
                        {
                            await Task.Delay(2000);
                            pressure = new Random().Next(19, 100);
                        }
                        else
                        {
                            // 发送的指令报文
                            //byte[] frame = new byte[6] { slaveId, 3, 0, 6, 0, 2 };
                            byte[] frame = BuildReadCmd(6, 2);
                            pressure = await SendAndReceiveWrapperAsync(frame, CancellationToken.None, SendAndParseSingleAsync);
                        }
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取100ml动态管式反应釜压力失败:{e.Message}");
                        throw;
                    }

                    return new DeviceParameters()
                    {
                        Variables = new ObservableCollection<ParameterBase>()
                        {
                            new NumberParameter("Pressure", 0, 1000, pressure, "反应釜压力", true, "Mpa")
                        }
                    };
                })
            });

            // 获取搅拌 ON/OFF
            Commands.Add(new DeviceCommand()
            {
                Name = "获取搅拌 ON/OFF",
                HelpText = "获取100ml动态管反的搅拌 ON/OFF",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("ON/OFF", 0, 1, 0, "100ml动态管反 搅拌 ON/OFF(1：停止，0：运行)", true) { Label = "搅拌" }.WithChoices((0, "运行"), (1, "停止"))
                    }
                },

                AsyncAction = AsyncWrapAction("获取搅拌 ON/OFF", async parameter =>
                {
                    int pressure = 0;
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");

                        if (IsSimulationMode)
                        {
                            await Task.Delay(2000);
                            pressure = new Random().Next(19, 100);
                        }
                        else
                        {
                            // 发送的指令报文
                            //byte[] frame = new byte[6] { slaveId, 3, 0, 8, 0, 1 };
                            byte[] frame = BuildReadCmd(8, 1);
                            pressure = await SendAndReceiveWrapperAsync(frame, CancellationToken.None, SendAndParseInt16Async);
                        }
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取100ml动态管反搅拌 ON/OFF 失败：{e.Message}");
                        throw;
                    }

                    return new DeviceParameters()
                    {
                        Variables = new ObservableCollection<ParameterBase>()
                        {
                            new NumberParameter("ON/OFF", 0, 1, pressure, "100ml动态管反 搅拌 ON/OFF(1：停止，0：运行)", true) { Label = "搅拌" }.WithChoices((0, "运行"), (1, "停止"))
                        }
                    };
                })
            });

            // 获取 报警
            Commands.Add(new DeviceCommand()
            {
                Name = "获取报警数据",
                HelpText = "获取100ml动态管反的报警数据（釜温上限报警、压力上限报警、釜温通信故障、压力通信故障）",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Alarm1", false, "釜温上限报警", true),
                        new BooleanParameter("Alarm2", false, "压力上限报警", true),
                        new BooleanParameter("Alarm3", false, "釜温通信故障", true),
                        new BooleanParameter("Alarm4", false, "压力通讯故障", true)
                    }
                },

                AsyncAction = AsyncWrapAction("获取报警数据", async parameter =>
                {
                    int alarm1 = 0;
                    int alarm2 = 0;
                    int alarm3 = 0;
                    int alarm4 = 0;
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");

                        if (IsSimulationMode)
                        {
                            await Task.Delay(2000);
                        }
                        else
                        {
                            // 发送的指令报文
                            //byte[] frame = { slaveId, 3, 0, 9, 0, 4 };
                            byte[] frame = BuildReadCmd(9, 4);
                            ushort[] arr = await SendAndReceiveWrapperAsync(frame, CancellationToken.None, SendAndParseUInt16ArrayAsync);
                            if (arr.Length == 4)
                            {
                                alarm1 = arr[0];
                                alarm2 = arr[1];
                                alarm3 = arr[2];
                                alarm4 = arr[3];
                            }
                        }
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取100ml动态管式反应釜报警数据失败：{e.Message}");
                        throw;
                    }

                    return new DeviceParameters()
                    {
                        Variables = new ObservableCollection<ParameterBase>()
                        {
                            new BooleanParameter("Alarm1", alarm1 == 0 ? false : true, "釜温上限报警", true),
                            new BooleanParameter("Alarm2", alarm2 == 0 ? false : true, "压力上限报警", true),
                            new BooleanParameter("Alarm3", alarm3 == 0 ? false : true, "釜温通信故障", true),
                            new BooleanParameter("Alarm4", alarm4 == 0 ? false : true, "压力通讯故障", true)
                        }
                    };
                })
            });


            // 获取 报警状态
            Commands.Add(new DeviceCommand()
            {
                Name = "获取报警状态",
                HelpText = "获取100ml动态管反的报警状态",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("AlarmStatus", false, "获取100ml动态管反报警状态(0:无报警，1:有报警)", true) { Label = "报警状态" }.WithLabels("有报警", "无报警")
                    }
                },

                AsyncAction = AsyncWrapAction("获取报警状态", async parameter =>
                {
                    int pressure = 0;
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");

                        if (IsSimulationMode)
                        {
                            await Task.Delay(2000);
                            pressure = new Random().Next(-1, 1);
                        }
                        else
                        {
                            // 发送的指令报文
                            //byte[] frame = new byte[6] { slaveId, 3, 0, 15, 0, 1 };
                            byte[] frame = BuildReadCmd(15, 1);
                            pressure = await SendAndReceiveWrapperAsync(frame, CancellationToken.None, SendAndParseInt16Async);
                        }
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取100ml动态管反报警状态失败：{e.Message}");
                        throw;
                    }

                    return new DeviceParameters()
                    {
                        Variables = new ObservableCollection<ParameterBase>()
                        {
                            new BooleanParameter("AlarmStatus", pressure == 0 ? false : true, "获取100ml动态管反报警状态(0:无报警，1:有报警)", true) { Label = "报警状态" }.WithLabels("有报警", "无报警")
                        }
                    };
                })
            });
        }

        /// <summary>全读</summary>
        private void RegisterReadAllCommand()
        {
            // 获取所有数据（屏幕轮询用，一条读全部）
            Commands.Add(new DeviceCommand()
            {
                Name = "获取所有数据",
                HelpText = "一次读取 搅拌SV/PV、釜温、压力、搅拌ON/OFF（屏幕轮询用，共9个寄存器）",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("SV",          0, 1000, 0, "搅拌 SV",  true, "RPM"),
                        new NumberParameter("PV",          0, 1000, 0, "搅拌 PV",  true, "RPM"),
                        new NumberParameter("Temperature", 0, 1000, 0, "釜温",     true, "℃"),
                        new NumberParameter("Pressure",    0, 1000, 0, "压力",     true, "MPa"),
                        new NumberParameter("ON/OFF",      0, 1,    0, "搅拌 ON/OFF(0:运行,1:停止)", true) { Label = "搅拌" }.WithChoices((0, "运行"), (1, "停止")),
                    }
                },

                AsyncAction = AsyncWrapAction("获取所有数据", async parameter =>
                {
                    ComId = Parameters.GetValue<string>("DeviceId");
                    float sv = 0, pv = 0, temp = 0, press = 0;
                    int onoff = 0;

                    if (IsSimulationMode)
                    {
                        await Task.Delay(200);
                        var rnd = new Random();
                        sv = rnd.Next(0, 300);
                        pv = sv + rnd.Next(-5, 5);
                        temp = rnd.Next(20, 200);
                        press = (float)(rnd.NextDouble() * 5);
                        onoff = rnd.Next(0, 2);
                    }
                    else
                    {
                        // 一次读 9 个寄存器（地址 0~8）
                        byte[] frame = BuildReadCmd(0, 9);
                        ushort[] regs = await SendAndReceiveWrapperAsync(frame, CancellationToken.None, SendAndParseUInt16ArrayAsync);

                        if (regs != null && regs.Length >= 9)
                        {
                            sv = RegsToFloat(regs[0], regs[1]);
                            pv = RegsToFloat(regs[2], regs[3]);
                            temp = RegsToFloat(regs[4], regs[5]);
                            press = RegsToFloat(regs[6], regs[7]);
                            onoff = (short)regs[8];
                        }
                    }

                    return new DeviceParameters()
                    {
                        Variables = new ObservableCollection<ParameterBase>()
                        {
                            new NumberParameter("SV",          0, 1000, sv,    "搅拌 SV",  true, "RPM"),
                            new NumberParameter("PV",          0, 1000, pv,    "搅拌 PV",  true, "RPM"),
                            new NumberParameter("Temperature", 0, 1000, temp,  "釜温",     true, "℃"),
                            new NumberParameter("Pressure",    0, 1000, press, "压力",     true, "MPa"),
                            new NumberParameter("ON/OFF",      0, 1,    onoff, "搅拌 ON/OFF(0:运行,1:停止)", true) { Label = "搅拌" }.WithChoices((0, "运行"), (1, "停止")),
                        }
                    };
                })
            });
        }
    }
}
