// DynamicTubularReactor_ModbusRTU 的一部分：指令——搅拌、釜温、压力的设置。整个驱动的说明在 DynamicTubularReactor_ModbusRTU.cs 里。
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
        /// <summary>搅拌、釜温、压力的设置</summary>
        private void RegisterSetCommands()
        {
            // 设置 SV
            Commands.Add(new DeviceCommand()
            {
                Name = "设置 SV",
                HelpText = "设置100ml动态管反的搅拌 SV",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetValue",0,1000,0,"SV 设置值",true)
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success",false,"设置成功",true),
                        new NumberParameter("Set SV Value",0,1000,0,"SV 设置值",true)
                    }
                },

                AsyncAction = AsyncWrapAction("设置 SV", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        float targetValue = parameter.GetValue<float>("TargetValue");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(2000);
                            success = true;
                        }
                        else
                        {
                            byte[] data = BitConverter.GetBytes(targetValue);
                            if (BitConverter.IsLittleEndian)
                            {
                                ReverseArray(data);
                            }
                            // 发送的指令报文
                            //byte[] frame = { slaveId, 16, 0, 0, 0, 2, 4, data[0], data[1], data[2], data[3] };

                            byte[] frame = BuildMultWriteCmd(0, targetValue);
                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success",success,"设置成功",true),
                                new NumberParameter("Set SV Value",0,1000,targetValue,"SV 设置值",true)
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"100ml动态管反的搅拌 SV 设置失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 设置 PV
            Commands.Add(new DeviceCommand()
            {
                Name = "设置 PV",
                HelpText = "设置100ml动态管反的搅拌 PV",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetValue",0,1000,0,"PV 设置值",true)
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success",false,"设置成功",true),
                        new NumberParameter("Set PV Value",0,1000,0,"PV 设置值",true)
                    }
                },

                AsyncAction = AsyncWrapAction("设置 PV", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        float targetValue = parameter.GetValue<float>("TargetValue");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(2000);
                            success = true;
                        }
                        else
                        {
                            // 发送的指令报文
                            //byte[] frame = { slaveId, 16, 0, 2, 0, 2, 4, data[0], data[1], data[2], data[3] };
                            byte[] frame = BuildMultWriteCmd(2, targetValue);
                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success",success,"设置成功",true),
                                new NumberParameter("Set PV Value",0,1000,targetValue,"PV 设置值",true)
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"100ml动态管反的搅拌 PV 设置失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 设置釜温
            Commands.Add(new DeviceCommand()
            {
                Name = "设置釜温",
                HelpText = "设置100ml动态管反的温度",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetValue",0,1000,0,"目标温度值",true, "℃")
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success",false,"设置成功",true),
                        new NumberParameter("SetTemperature",0,1000,0,"釜温设置值",true, "℃")
                    }
                },

                AsyncAction = AsyncWrapAction("设置釜温", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        float targetValue = parameter.GetValue<float>("TargetValue");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(2000);
                            success = true;
                        }
                        else
                        {
                            // 发送的指令报文
                            //byte[] frame = { slaveId, 16, 0, 4, 0, 2, 4, data[0], data[1], data[2], data[3] };
                            byte[] frame = BuildMultWriteCmd(4, targetValue);
                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success",success,"设置成功",true),
                                new NumberParameter("SetTemperature",0,1000,targetValue,"釜温设置值",true, "℃")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"100ml动态管反的釜温设置失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 设置反应釜压力
            Commands.Add(new DeviceCommand()
            {
                Name = "设置压力",
                HelpText = "设置100ml动态管反的压力",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetValue",0,1000,0,"目标压力值",true, "Mpa")
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success",false,"设置成功",true),
                        new NumberParameter("SetPressure",0,1000,0,"压力设置值",true, "Mpa")
                    }
                },

                AsyncAction = AsyncWrapAction("设置压力", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        float targetValue = parameter.GetValue<float>("TargetValue");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(2000);
                            success = true;
                        }
                        else
                        {
                            // 发送的指令报文
                            //byte[] frame = { slaveId, 16, 0, 6, 0, 2, 4, data[0], data[1], data[2], data[3] };
                            byte[] frame = BuildMultWriteCmd(6, targetValue);
                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success",success,"设置成功",true),
                                new NumberParameter("SetPressure",0,1000,targetValue,"压力设置值",true, "Mpa")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"100ml动态管反压力设置失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 设置 ON/OFF
            Commands.Add(new DeviceCommand()
            {
                Name = "设置 ON/OFF",
                HelpText = "设置100ml动态管反 ON/OFF",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        // 哪个数是运行：照「获取搅拌 ON/OFF」读同一个寄存器(8)时写的说明——1：停止，0：运行
                        new NumberParameter("TargetValue",0,1,0,"搅拌",true).WithChoices((0, "运行"), (1, "停止"))
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success",false,"设置成功",true),
                        new NumberParameter("Set ON/OFF",0,1,0,"ON/OFF 设置值",true)
                    }
                },

                AsyncAction = AsyncWrapAction("设置 ON/OFF", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        byte targetValue = parameter.GetValue<byte>("TargetValue");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(2000);
                            success = true;
                        }
                        else
                        {
                            // 发送的指令报文
                            //byte[] frame = { slaveId, 6, 0, 8, 0, targetValue };
                            byte[] frame = BuildWriteCmd(8, targetValue);
                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success",success,"设置成功",true),
                                new NumberParameter("Set ON/OFF",0,1,targetValue,"ON/OFF 设置值",true)
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"100ml动态管反 ON/OFF 设置失败：{e.Message}");
                        throw;
                    }
                })
            });
        }
    }
}
