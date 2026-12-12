// HighPreactor_ModbusRTU 的一部分：指令——程序段温度 SP1–SP8。整个驱动的说明在 HighPreactor_ModbusRTU.cs 里。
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
        /// <summary>程序段温度 SP1–SP8</summary>
        private void RegisterSegmentTemperatureCommands()
        {
            // 获取SP1、SP2、SP3、SP4、SP5、SP6、SP7、SP8
            Commands.Add(new DeviceCommand()
            {
                Name = "获取SP",
                HelpText = "获取微型反应釜SP",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("SP1",-200,600,0,"",true,"℃"),
                        new NumberParameter("SP2",-200,600,0,"",true,"℃"),
                        new NumberParameter("SP3",-200,600,0,"",true,"℃"),
                        new NumberParameter("SP4",-200,600,0,"",true,"℃"),
                        new NumberParameter("SP5",-200,600,0,"",true,"℃"),
                        new NumberParameter("SP6",-200,600,0,"",true,"℃"),
                        new NumberParameter("SP7",-200,600,0,"",true,"℃"),
                        new NumberParameter("SP8",-200,600,0,"",true,"℃")
                    }
                },

                Action = WrapAction("获取SP", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        byte slaveId = Parameters.GetValue<byte>("SlaveId");
                        float[] sp = new float[8];

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            //sp = new Random().Next(-3, 6) * 100; // 模拟 -200 到 600 度
                            InfoLog($"模拟模式获取微型反应釜SP，结果（{sp} ℃）");
                        }
                        else
                        {
                            //byte[] frame = { slaveId, 0x03, 0x01, 0xFA, 0x00, 0x02 };
                            byte[] frame = BuildReadCmd(0x01FA, 16);

                            var result = await SendAndReceiveWrapperAsync(frame, CancellationToken.None, SendAndParseSingleArrayAsync);
                            if (result.Length == 8)
                            {
                                sp = result;
                            }

                            InfoLog($"获取微型反应釜SP，结果（{string.Join("，", sp)} ℃）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new NumberParameter("SP1",-200,600,sp[0]/100.0,"",true,"℃"),
                                new NumberParameter("SP2",-200,600,sp[1]/100.0,"",true,"℃"),
                                new NumberParameter("SP3",-200,600,sp[2]/100.0,"",true,"℃"),
                                new NumberParameter("SP4",-200,600,sp[3]/100.0,"",true,"℃"),
                                new NumberParameter("SP5",-200,600,sp[4]/100.0,"",true,"℃"),
                                new NumberParameter("SP6",-200,600,sp[5]/100.0,"",true,"℃"),
                                new NumberParameter("SP7",-200,600,sp[6]/100.0,"",true,"℃"),
                                new NumberParameter("SP8",-200,600,sp[7]/100.0,"",true,"℃")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取微型反应釜SP失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 设置SP1
            Commands.Add(new DeviceCommand()
            {
                Name = "设置SP1",
                HelpText = "设置微反应釜SP1",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetValue", -200, 600, 0, "SP1目标值", true, "℃")
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "SP1设置成功", true),
                        new NumberParameter("SetValue", -200, 600, 0, "SP1设置值", true, "℃")
                    }
                },

                Action = WrapAction("设置SP1", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        byte slaveId = Parameters.GetValue<byte>("SlaveId");
                        float target = parameter.GetValue<float>("TargetValue");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            success = true;
                        }
                        else
                        {
                            // 创建发送的指令
                            //byte[] frame = { slaveId, 0x10, 0x01, 0xFA, 0x00, 0x02, 0x04, data[2], data[3], data[0], data[1] };
                            byte[] frame = BuildMultWriteCmd(0x01FA, (int)(target * 100));

                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                            InfoLog($"设置微型反应釜SP1值，结果（成功：{success}，设定值：{target} ℃）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", false, "SP1设置成功", true),
                                new NumberParameter("SetValue", -200, 600, 0, "SP1设置值", true, "℃")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"设置微反应釜SP1失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 设置SP2
            Commands.Add(new DeviceCommand()
            {
                Name = "设置SP2",
                HelpText = "设置微反应釜SP2",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetValue", -200, 600, 0, "SP2目标值", true, "℃")
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "SP2设置成功", true),
                        new NumberParameter("SetValue", -200, 600, 0, "SP2设置值", true, "℃")
                    }
                },

                Action = WrapAction("设置SP2", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        byte slaveId = Parameters.GetValue<byte>("SlaveId");
                        float target = parameter.GetValue<float>("TargetValue");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            success = true;
                        }
                        else
                        {
                            // 创建发送的指令
                            //byte[] frame = { slaveId, 0x10, 0x01, 0xFC, 0x00, 0x02, 0x04, data[2], data[3], data[0], data[1] };
                            byte[] frame = BuildMultWriteCmd(0x01FC, (int)(target * 100));

                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                            InfoLog($"设置微型反应釜SP2值，结果（成功：{success}，设定值：{target} ℃）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", false, "SP2设置成功", true),
                                new NumberParameter("SetValue", -200, 600, 0, "SP2设置值", true, "℃")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"设置微反应釜SP2失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 设置SP3
            Commands.Add(new DeviceCommand()
            {
                Name = "设置SP3",
                HelpText = "设置微反应釜SP3",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetValue", -200, 600, 0, "SP3目标值", true, "℃")
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "SP3设置成功", true),
                        new NumberParameter("SetValue", -200, 600, 0, "SP3设置值", true, "℃")
                    }
                },

                Action = WrapAction("设置SP3", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        byte slaveId = Parameters.GetValue<byte>("SlaveId");
                        float target = parameter.GetValue<float>("TargetValue");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            success = true;
                        }
                        else
                        {
                            // 创建发送的指令
                            //byte[] frame = { slaveId, 0x10, 0x01, 0xFE, 0x00, 0x02, 0x04, data[2], data[3], data[0], data[1] };
                            byte[] frame = BuildMultWriteCmd(0x01FE, (int)(target * 100));

                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                            InfoLog($"设置微型反应釜SP3值，结果（成功：{success}，设定值：{target} ℃）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", false, "SP3设置成功", true),
                                new NumberParameter("SetValue", -200, 600, 0, "SP3设置值", true, "℃")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"设置微反应釜SP3失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 设置SP4
            Commands.Add(new DeviceCommand()
            {
                Name = "设置SP4",
                HelpText = "设置微反应釜SP4",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetValue", -200, 600, 0, "SP4目标值", true, "℃")
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "SP4设置成功", true),
                        new NumberParameter("SetValue", -200, 600, 0, "SP4设置值", true, "℃")
                    }
                },

                Action = WrapAction("设置SP4", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        byte slaveId = Parameters.GetValue<byte>("SlaveId");
                        float target = parameter.GetValue<float>("TargetValue");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            success = true;
                        }
                        else
                        {
                            // 创建发送的指令
                            //byte[] frame = { slaveId, 0x10, 0x02, 0x00, 0x00, 0x02, 0x04, data[2], data[3], data[0], data[1] };
                            byte[] frame = BuildMultWriteCmd(0x0200, (int)(target * 100));

                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                            InfoLog($"设置微型反应釜SP4值，结果（成功：{success}，设定值：{target} ℃）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", false, "SP4设置成功", true),
                                new NumberParameter("SetValue", -200, 600, 0, "SP4设置值", true, "℃")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"设置微反应釜SP4失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 设置SP5
            Commands.Add(new DeviceCommand()
            {
                Name = "设置SP5",
                HelpText = "设置微反应釜SP5",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetValue", -200, 600, 0, "SP5目标值", true, "℃")
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "SP5设置成功", true),
                        new NumberParameter("SetValue", -200, 600, 0, "SP5设置值", true, "℃")
                    }
                },

                Action = WrapAction("设置SP5", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        byte slaveId = Parameters.GetValue<byte>("SlaveId");
                        float target = parameter.GetValue<float>("TargetValue");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            success = true;
                        }
                        else
                        {
                            // 创建发送的指令
                            //byte[] frame = { slaveId, 0x10, 0x02, 0x02, 0x00, 0x02, 0x04, data[2], data[3], data[0], data[1] };
                            byte[] frame = BuildMultWriteCmd(0x0202, (int)(target * 100));

                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                            InfoLog($"设置微型反应釜SP5值，结果（成功：{success}，设定值：{target} ℃）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", false, "SP5设置成功", true),
                                new NumberParameter("SetValue", -200, 600, 0, "SP5设置值", true, "℃")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"设置微反应釜SP5失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 设置SP6
            Commands.Add(new DeviceCommand()
            {
                Name = "设置SP6",
                HelpText = "设置微反应釜SP6",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetValue", -200, 600, 0, "SP6目标值", true, "℃")
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "SP6设置成功", true),
                        new NumberParameter("SetValue", -200, 600, 0, "SP6设置值", true, "℃")
                    }
                },

                Action = WrapAction("设置SP6", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        byte slaveId = Parameters.GetValue<byte>("SlaveId");
                        float target = parameter.GetValue<float>("TargetValue");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            success = true;
                        }
                        else
                        {
                            // 创建发送的指令
                            //byte[] frame = { slaveId, 0x10, 0x02, 0x04, 0x00, 0x02, 0x04, data[2], data[3], data[0], data[1] };
                            byte[] frame = BuildMultWriteCmd(0x0204, (int)(target * 100));

                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                            InfoLog($"设置微型反应釜SP6值，结果（成功：{success}，设定值：{target} ℃）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", false, "SP6设置成功", true),
                                new NumberParameter("SetValue", -200, 600, 0, "SP6设置值", true, "℃")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"设置微反应釜SP6失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 设置SP7
            Commands.Add(new DeviceCommand()
            {
                Name = "设置SP7",
                HelpText = "设置微反应釜SP7",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetValue", -200, 600, 0, "SP7目标值", true, "℃")
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "SP7设置成功", true),
                        new NumberParameter("SetValue", -200, 600, 0, "SP7设置值", true, "℃")
                    }
                },

                Action = WrapAction("设置SP7", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        byte slaveId = Parameters.GetValue<byte>("SlaveId");
                        float target = parameter.GetValue<float>("TargetValue");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            success = true;
                        }
                        else
                        {
                            // 创建发送的指令
                            //byte[] frame = { slaveId, 0x10, 0x02, 0x06, 0x00, 0x02, 0x04, data[2], data[3], data[0], data[1] };
                            byte[] frame = BuildMultWriteCmd(0x0206, (int)(target * 100));

                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                            InfoLog($"设置微型反应釜SP7值，结果（成功：{success}，设定值：{target} ℃）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", false, "SP7设置成功", true),
                                new NumberParameter("SetValue", -200, 600, 0, "SP7设置值", true, "℃")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"设置微反应釜SP7失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 设置SP8
            Commands.Add(new DeviceCommand()
            {
                Name = "设置SP8",
                HelpText = "设置微反应釜SP8",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetValue", -200, 600, 0, "SP8目标值", true, "℃")
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "SP8设置成功", true),
                        new NumberParameter("SetValue", -200, 600, 0, "SP8设置值", true, "℃")
                    }
                },

                Action = WrapAction("设置SP8", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        byte slaveId = Parameters.GetValue<byte>("SlaveId");
                        float target = parameter.GetValue<float>("TargetValue");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            success = true;
                        }
                        else
                        {
                            // 创建发送的指令
                            //byte[] frame = { slaveId, 0x10, 0x02, 0x08, 0x00, 0x02, 0x04, data[2], data[3], data[0], data[1] };
                            byte[] frame = BuildMultWriteCmd(0x0208, (int)(target * 100));

                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                            InfoLog($"设置微型反应釜SP8值，结果（成功：{success}，设定值：{target} ℃）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", false, "SP8设置成功", true),
                                new NumberParameter("SetValue", -200, 600, 0, "SP8设置值", true, "℃")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"设置微反应釜SP8失败：{e.Message}");
                        throw;
                    }
                })
            });
        }
    }
}
