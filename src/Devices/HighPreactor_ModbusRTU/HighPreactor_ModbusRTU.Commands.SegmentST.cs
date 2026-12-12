// HighPreactor_ModbusRTU 的一部分：指令——程序段时间 ST1–ST8。整个驱动的说明在 HighPreactor_ModbusRTU.cs 里。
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
        /// <summary>程序段时间 ST1–ST8</summary>
        private void RegisterSegmentTimeCommands()
        {
            // 获取时间设定值 ST1、ST2、ST3、ST4、ST5、ST6、ST7、ST8
            Commands.Add(new DeviceCommand()
            {
                Name = "获取时间设定值",
                HelpText = "获取微型反应釜时间设定值",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("ST1", -2, 3200,0,"",true,"MIN"),
                        new NumberParameter("ST2", -2, 3200,0,"",true,"MIN"),
                        new NumberParameter("ST3", -2, 3200,0,"",true,"MIN"),
                        new NumberParameter("ST4", -2, 3200,0,"",true,"MIN"),
                        new NumberParameter("ST5", -2, 3200,0,"",true,"MIN"),
                        new NumberParameter("ST6", -2, 3200,0,"",true,"MIN"),
                        new NumberParameter("ST7", -2, 3200,0,"",true,"MIN"),
                        new NumberParameter("ST8", -2, 3200,0,"",true,"MIN")
                    }
                },

                Action = WrapAction("获取时间设定值", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        byte slaveId = Parameters.GetValue<byte>("SlaveId");
                        int st1 = 0;
                        int st2 = 0;
                        int st3 = 0;
                        int st4 = 0;
                        int st5 = 0;
                        int st6 = 0;
                        int st7 = 0;
                        int st8 = 0;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            //InfoLog($"模拟模式获取微型反应釜当前段运行时间数据，结果（ MIN）");
                        }
                        else
                        {
                            //byte[] frame = { slaveId, 0x03, 0x02, 0x4A, 0x00, 0x08 };
                            byte[] frame = BuildReadCmd(0x024A, 8);
                            var result = await SendAndReceiveWrapperAsync(frame, CancellationToken.None, SendAndParseInt16ArrayAsync);
                            if (result.Length == 8)
                            {
                                st1 = result[0];
                                st2 = result[1];
                                st3 = result[2];
                                st4 = result[3];
                                st5 = result[4];
                                st6 = result[5];
                                st7 = result[6];
                                st8 = result[7];
                            }
                            InfoLog($"获取微型反应釜时间设定值，结果（{st1},{st2},{st3},{st4},{st5},{st6},{st7},{st8} MIN）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new NumberParameter("ST1", -2, 3200, st1 / 10.0,"",true,"MIN"),
                                new NumberParameter("ST2", -2, 3200, st2 / 10.0,"",true,"MIN"),
                                new NumberParameter("ST3", -2, 3200, st3 / 10.0,"",true,"MIN"),
                                new NumberParameter("ST4", -2, 3200, st4 / 10.0,"",true,"MIN"),
                                new NumberParameter("ST5", -2, 3200, st5 / 10.0,"",true,"MIN"),
                                new NumberParameter("ST6", -2, 3200, st6 / 10.0,"",true,"MIN"),
                                new NumberParameter("ST7", -2, 3200, st7 / 10.0,"",true,"MIN"),
                                new NumberParameter("ST8", -2, 3200, st8 / 10.0,"",true,"MIN")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取微型反应釜时间设定值失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 设置ST1
            Commands.Add(new DeviceCommand()
            {
                Name = "设置ST1",
                HelpText = "设置微型反应釜ST1",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetValue", -2, 3200,0,"ST1目标值",true,"MIN")
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "设置成功", true),
                        new NumberParameter("SetValue", 0, 9999,0,"ST1设置值",true,"MIN")
                    }
                },

                Action = WrapAction("设置ST1", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        byte slaveId = Parameters.GetValue<byte>("SlaveId");
                        float st = parameter.GetValue<float>("TargetValue");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            success = true;
                            InfoLog($"模拟模式设置微型反应釜ST1，结果（成功：{success}，设定值：{st} MIN）");
                        }
                        else
                        {
                            // 创建指令
                            //byte[] frame = { slaveId, 0x06, 0x02, 0x4A, data[0], data[1] };
                            byte[] frame = BuildWriteCmd(0x024A, (ushort)(st * 10));
                            DebugLog($"设置ST1的求情报文：[{BitConverter.ToString(frame)}]");
                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);

                            InfoLog($"设置微型反应釜ST1，结果（成功：{success}，设定值：{st} MIN）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", success, "设置成功", true),
                                new NumberParameter("SetValue", 0, 9999,st,"ST1设置值",true,"MIN")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"设置微型反应釜ST1失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 设置ST2
            Commands.Add(new DeviceCommand()
            {
                Name = "设置ST2",
                HelpText = "设置微型反应釜ST2",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetValue", -2, 3200,0,"ST2目标值",true,"MIN")
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "设置成功", true),
                        new NumberParameter("SetValue", 0, 9999,0,"ST2设置值",true,"MIN")
                    }
                },

                Action = WrapAction("设置ST2", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        byte slaveId = Parameters.GetValue<byte>("SlaveId");
                        float st = parameter.GetValue<float>("TargetValue");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            success = true;
                            InfoLog($"模拟模式设置微型反应釜ST2，结果（成功：{success}，设定值：{st} MIN）");
                        }
                        else
                        {
                            // 创建指令
                            //byte[] frame = { slaveId, 0x06, 0x02, 0x4B, data[0], data[1] };
                            byte[] frame = BuildWriteCmd(0x024B, (ushort)(st * 10));
                            DebugLog($"设置ST2的求情报文：[{BitConverter.ToString(frame)}]");

                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                            InfoLog($"设置微型反应釜ST2，结果（成功：{success}，设定值：{st} MIN）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", success, "设置成功", true),
                                new NumberParameter("SetValue", 0, 9999,st,"ST2设置值",true,"MIN")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"设置微型反应釜ST2失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 设置ST3
            Commands.Add(new DeviceCommand()
            {
                Name = "设置ST3",
                HelpText = "设置微型反应釜ST3",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetValue", -2, 3200,0,"ST3目标值",true,"MIN")
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "设置成功", true),
                        new NumberParameter("SetValue", 0, 9999,0,"ST3设置值",true,"MIN")
                    }
                },

                Action = WrapAction("设置ST3", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        byte slaveId = Parameters.GetValue<byte>("SlaveId");
                        float st = parameter.GetValue<float>("TargetValue");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            success = true;
                            InfoLog($"模拟模式设置微型反应釜ST3，结果（成功：{success}，设定值：{st} MIN）");
                        }
                        else
                        {
                            // 创建指令
                            //byte[] frame = { slaveId, 0x06, 0x02, 0x4C, data[0], data[1] };
                            byte[] frame = BuildWriteCmd(0x024C, (ushort)(st * 10));
                            DebugLog($"设置ST3的求情报文：[{BitConverter.ToString(frame)}]");

                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                            InfoLog($"设置微型反应釜ST3，结果（成功：{success}，设定值：{st} MIN）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", success, "设置成功", true),
                                new NumberParameter("SetValue", 0, 9999,st,"ST3设置值",true,"MIN")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"设置微型反应釜ST3失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 设置ST4
            Commands.Add(new DeviceCommand()
            {
                Name = "设置ST4",
                HelpText = "设置微型反应釜ST4",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetValue", -2, 3200,0,"ST4目标值",true,"MIN")
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "设置成功", true),
                        new NumberParameter("SetValue", 0, 9999,0,"ST4设置值",true,"MIN")
                    }
                },

                Action = WrapAction("设置ST4", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        byte slaveId = Parameters.GetValue<byte>("SlaveId");
                        float st = parameter.GetValue<float>("TargetValue");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            success = true;
                            InfoLog($"模拟模式设置微型反应釜ST4，结果（成功：{success}，设定值：{st} MIN）");
                        }
                        else
                        {
                            // 创建指令
                            //byte[] frame = { slaveId, 0x06, 0x02, 0x4D, data[0], data[1] };
                            byte[] frame = BuildWriteCmd(0x024D, (ushort)(st * 10));
                            DebugLog($"设置ST4的求情报文：[{BitConverter.ToString(frame)}]");

                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                            InfoLog($"设置微型反应釜ST4，结果（成功：{success}，设定值：{st} MIN）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", success, "设置成功", true),
                                new NumberParameter("SetValue", 0, 9999,st,"ST4设置值",true,"MIN")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"设置微型反应釜ST4失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 设置ST5
            Commands.Add(new DeviceCommand()
            {
                Name = "设置ST5",
                HelpText = "设置微型反应釜ST5",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetValue", -2, 3200,0,"ST5目标值",true,"MIN")
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "设置成功", true),
                        new NumberParameter("SetValue", 0, 9999,0,"ST5设置值",true,"MIN")
                    }
                },

                Action = WrapAction("设置ST5", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        byte slaveId = Parameters.GetValue<byte>("SlaveId");
                        float st = parameter.GetValue<float>("TargetValue");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            success = true;
                            InfoLog($"模拟模式设置微型反应釜ST5，结果（成功：{success}，设定值：{st} MIN）");
                        }
                        else
                        {
                            // 创建指令
                            //byte[] frame = { slaveId, 0x06, 0x02, 0x4E, data[0], data[1] };
                            byte[] frame = BuildWriteCmd(0x024E, (ushort)(st * 10));
                            DebugLog($"设置ST5的求情报文：[{BitConverter.ToString(frame)}]");

                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                            InfoLog($"设置微型反应釜ST5，结果（成功：{success}，设定值：{st} MIN）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", success, "设置成功", true),
                                new NumberParameter("SetValue", 0, 9999,st,"ST5设置值",true,"MIN")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"设置微型反应釜ST5失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 设置ST6
            Commands.Add(new DeviceCommand()
            {
                Name = "设置ST6",
                HelpText = "设置微型反应釜ST6",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetValue", -2, 3200,0,"ST6目标值",true,"MIN")
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "设置成功", true),
                        new NumberParameter("SetValue", 0, 9999,0,"ST6设置值",true,"MIN")
                    }
                },

                Action = WrapAction("设置ST6", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        byte slaveId = Parameters.GetValue<byte>("SlaveId");
                        float st = parameter.GetValue<float>("TargetValue");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            success = true;
                            InfoLog($"模拟模式设置微型反应釜ST6，结果（成功：{success}，设定值：{st} MIN）");
                        }
                        else
                        {
                            // 创建指令
                            //byte[] frame = { slaveId, 0x06, 0x02, 0x4F, data[0], data[1] };
                            byte[] frame = BuildWriteCmd(0x024F, (ushort)(st * 10));
                            DebugLog($"设置ST6的求情报文：[{BitConverter.ToString(frame)}]");

                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                            InfoLog($"设置微型反应釜ST6，结果（成功：{success}，设定值：{st} MIN）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", success, "设置成功", true),
                                new NumberParameter("SetValue", 0, 9999,st,"ST6设置值",true,"MIN")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"设置微型反应釜ST6失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 设置ST7
            Commands.Add(new DeviceCommand()
            {
                Name = "设置ST7",
                HelpText = "设置微型反应釜ST7",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetValue", -2, 3200,0,"ST7目标值",true,"MIN")
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "设置成功", true),
                        new NumberParameter("SetValue", 0, 9999,0,"ST7设置值",true,"MIN")
                    }
                },

                Action = WrapAction("设置ST7", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        byte slaveId = Parameters.GetValue<byte>("SlaveId");
                        float st = parameter.GetValue<float>("TargetValue");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            success = true;
                            InfoLog($"模拟模式设置微型反应釜ST7，结果（成功：{success}，设定值：{st} MIN）");
                        }
                        else
                        {
                            // 创建指令
                            //byte[] frame = { slaveId, 0x06, 0x02, 0x50, data[0], data[1] };
                            byte[] frame = BuildWriteCmd(0x0250, (ushort)(st * 10));
                            DebugLog($"设置ST7的求情报文：[{BitConverter.ToString(frame)}]");

                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                            InfoLog($"设置微型反应釜ST7，结果（成功：{success}，设定值：{st} MIN）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", success, "设置成功", true),
                                new NumberParameter("SetValue", 0, 9999,st,"ST7设置值",true,"MIN")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"设置微型反应釜ST7失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 设置ST8
            Commands.Add(new DeviceCommand()
            {
                Name = "设置ST8",
                HelpText = "设置微型反应釜ST8",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetValue", -2, 3200,0,"ST8目标值",true,"MIN")
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "设置成功", true),
                        new NumberParameter("SetValue", 0, 9999,0,"ST8设置值",true,"MIN")
                    }
                },

                Action = WrapAction("设置ST8", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        byte slaveId = Parameters.GetValue<byte>("SlaveId");
                        float st = parameter.GetValue<float>("TargetValue");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            success = true;
                            InfoLog($"模拟模式设置微型反应釜ST8，结果（成功：{success}，设定值：{st} MIN）");
                        }
                        else
                        {
                            // 创建指令
                            //byte[] frame = { slaveId, 0x06, 0x02, 0x51, data[0], data[1] };
                            byte[] frame = BuildWriteCmd(0x0251, (ushort)(st * 10));
                            DebugLog($"设置ST8的求情报文：[{BitConverter.ToString(frame)}]");
                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                            InfoLog($"设置微型反应釜ST8，结果（成功：{success}，设定值：{st} MIN）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", success, "设置成功", true),
                                new NumberParameter("SetValue", 0, 9999,st,"ST8设置值",true,"MIN")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"设置微型反应釜ST8失败：{e.Message}");
                        throw;
                    }
                })
            });
        }
    }
}
