// HighPreactor_ModbusRTU 的一部分：指令——上限、拟合阈值、升温斜率。整个驱动的说明在 HighPreactor_ModbusRTU.cs 里。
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
        /// <summary>上限、拟合阈值、升温斜率</summary>
        private void RegisterLimitCommands()
        {
            // 获取釜温上限
            Commands.Add(new DeviceCommand()
            {
                Name = "获取釜温上限",
                HelpText = "获取微型反应釜的温度上限",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("BathUpperLimit",-200,600,0,"反应釜釜温上限",true,"℃")
                    }
                },

                Action = WrapAction("获取釜温上限", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        byte slaveId = Parameters.GetValue<byte>("SlaveId");
                        int temperature = 0;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            temperature = 30000; // 釜温上限固定 300℃(输出/100)
                            InfoLog($"模拟模式获取微型反应釜温度上限，结果（{temperature / 100.0} ℃）");
                        }
                        else
                        {
                            //byte[] frame = { slaveId, 0x03, 0x01, 0x0E, 0x00, 0x02 };
                            byte[] frame = BuildReadCmd(0x010E, 2);

                            temperature = await SendAndReceiveWrapperAsync(frame, CancellationToken.None, SendAndParseInt32Async);

                            InfoLog($"获取微型反应釜温度上限，结果（{temperature / 100.0} ℃）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new NumberParameter("BathUpperLimit",-200,600,temperature/100.0,"反应釜釜温上限",true,"℃")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取微型反应釜的温度上限失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 设置釜温上限
            Commands.Add(new DeviceCommand()
            {
                Name = "设置釜温上限",
                HelpText = "设置微型反应釜的温度上限",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetTemperature", -200, 600, 0, "温度上限目标值", true, "℃")
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "设置成功", true),
                        new NumberParameter("SetUpperLimit",-200,600,0,"反应釜釜温上限",true,"℃")
                    }
                },

                Action = WrapAction("设置釜温上限", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        byte slaveId = Parameters.GetValue<byte>("SlaveId");
                        float temperature = parameter.GetValue<float>("TargetTemperature");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            success = true;
                            InfoLog($"模拟模式设置微型反应釜温度上限，结果（成功：{success}，设定值：{temperature} ℃）");
                        }
                        else
                        {
                            //byte[] frame = { slaveId, 0x10, 0x01, 0x0E, 0x00, 0x02, 0x04, data[2], data[3], data[0], data[1] };
                            byte[] frame = BuildMultWriteCmd(0x010E, (int)(temperature * 100));

                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                            InfoLog($"设置微型反应釜温度上限，结果（成功：{success}，设定值：{temperature} ℃）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", success, "设置成功", true),
                                new NumberParameter("SetUpperLimit",-200,600,temperature,"反应釜釜温上限",true,"℃")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"设置微型反应釜的温度上限失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 获取炉温上限
            Commands.Add(new DeviceCommand()
            {
                Name = "获取炉温上限",
                HelpText = "获取微型反应釜的炉温上限",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("FuranceUpperLimit",-200,600,0,"反应釜炉温上限",true,"℃")
                    }
                },

                Action = WrapAction("获取炉温上限", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        byte slaveId = Parameters.GetValue<byte>("SlaveId");
                        int temperature = 0;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            temperature = 30000; // 炉温上限固定 300℃(输出/100)
                            InfoLog($"模拟模式获取微型反应釜炉温上限，结果（{temperature / 100.0} ℃）");
                        }
                        else
                        {
                            //byte[] frame = { slaveId, 0x03, 0x01, 0x10, 0x00, 0x02 };
                            byte[] frame = BuildReadCmd(0x0110, 2);

                            temperature = await SendAndReceiveWrapperAsync(frame, CancellationToken.None, SendAndParseInt32Async);

                            InfoLog($"获取微型反应釜炉温上限，结果（{temperature / 100.0} ℃）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new NumberParameter("FuranceUpperLimit",-200,600,temperature/100.0,"反应釜炉温上限",true,"℃")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取微型反应釜的炉温上限失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 设置炉温上限
            Commands.Add(new DeviceCommand()
            {
                Name = "设置炉温上限",
                HelpText = "设置微型反应釜的炉温上限",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetUpperLimit", -200, 600, 0, "炉温上限目标值", true, "℃")
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "设置成功", true),
                        new NumberParameter("SetUpperLimit",-200,600,0,"反应釜炉温上限设定值",true,"℃")
                    }
                },

                Action = WrapAction("设置炉温上限", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        byte slaveId = Parameters.GetValue<byte>("SlaveId");
                        float temperature = parameter.GetValue<float>("TargetUpperLimit");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            success = true;
                            InfoLog($"模拟模式设置微型反应釜炉温上限，结果（成功：{success}，设定值：{temperature} ℃）");
                        }
                        else
                        {
                            //byte[] frame = { slaveId, 0x10, 0x01, 0x10, 0x00, 0x02, 0x04, data[2], data[3], data[0], data[1] };
                            byte[] frame = BuildMultWriteCmd(0x0110, (int)(temperature * 100));

                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                            InfoLog($"设置微型反应釜炉温上限，结果（成功：{success}，设定值：{temperature} ℃）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", success, "设置成功", true),
                                new NumberParameter("SetUpperLimit",-200,600,temperature,"反应釜炉温上限设定值",true,"℃")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"设置微型反应釜的炉温上限失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 获取压力上限
            Commands.Add(new DeviceCommand()
            {
                Name = "获取压力上限",
                HelpText = "获取微型反应釜的压力上限",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("PressureUpperLimit",-1,160,0,"反应釜压力上限",true,"Bar")
                    }
                },

                Action = WrapAction("获取压力上限", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        byte slaveId = Parameters.GetValue<byte>("SlaveId");
                        int temperature = 0;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            temperature = 10000; // 压力上限固定 100Bar(输出/100)
                            InfoLog($"模拟模式获取微型反应釜压力上限，结果（{temperature / 100.0} Bar）");
                        }
                        else
                        {
                            //byte[] frame = { slaveId, 0x03, 0x01, 0x12, 0x00, 0x01 };
                            byte[] frame = BuildReadCmd(0x0112, 1);
                            temperature = await SendAndReceiveWrapperAsync(frame, CancellationToken.None, SendAndParseInt16Async);

                            InfoLog($"获取微型反应釜压力上限，结果（{temperature / 100.0} Bar）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new NumberParameter("PressureUpperLimit",-1,160,temperature/100.0,"反应釜压力上限",true,"Bar")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取微型反应釜的压力上限失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 设置压力上限
            Commands.Add(new DeviceCommand()
            {
                Name = "设置压力上限",
                HelpText = "设置微型反应釜的压力上限",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetPressure", -1, 160, 0, "压力上限目标值", true, "Bar")
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false,"设置成功",true),
                        new NumberParameter("SetTarget", -1, 160, 0, "压力上限设置值", true, "Bar")
                    }
                },

                Action = WrapAction("设置压力上限", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        byte slaveId = Parameters.GetValue<byte>("SlaveId");
                        float temperature = parameter.GetValue<float>("TargetPressure");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            success = true;
                            InfoLog($"模拟模式设置微型反应釜压力上限，结果（成功：{success}，设定值：{temperature} Bar）");
                        }
                        else
                        {
                            // 创建指令
                            //byte[] frame = { slaveId, 0x06, 0x01, 0x12, data[0], data[1] };
                            byte[] frame = BuildWriteCmd(0x0112, (ushort)(temperature * 100));
                            DebugLog($"设置压力上限的求情报文：[{BitConverter.ToString(frame)}]");

                            // 写入指令
                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                            InfoLog($"设置微型反应釜压力上限，结果（成功：{success}，设定值：{temperature} Bar）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", success,"设置成功",true),
                                new NumberParameter("SetTarget", -1, 160, temperature, "压力上限设置值", true, "Bar")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"设置微型反应釜的压力上限失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 获取转换拟合阈值
            Commands.Add(new DeviceCommand()
            {
                Name = "获取转换拟合阈值",
                HelpText = "获取微型反应釜的转换拟合阈值",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TranslateFitThreshold", 0.1, 30, 0,"反应釜转换拟合阈值",true,"℃")
                    }
                },

                Action = WrapAction("获取转换拟合阈值", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        byte slaveId = Parameters.GetValue<byte>("SlaveId");
                        int temperature = 0;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            temperature = 500; // 转换拟合阈值固定 5.0℃(输出/100)
                            InfoLog($"模拟模式获取微型反应釜转换拟合阈值，结果（{temperature / 100.0} ℃）");
                        }
                        else
                        {
                            //byte[] frame = { slaveId, 0x03, 0x00, 0x7F, 0x00, 0x01 };
                            byte[] frame = BuildReadCmd(0x007F, 1);

                            temperature = await SendAndReceiveWrapperAsync(frame, CancellationToken.None, SendAndParseInt16Async);

                            InfoLog($"获取微型反应釜转换拟合阈值，结果（{temperature / 100.0} ℃）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new NumberParameter("TranslateFitThreshold", 0.1, 30, temperature/100.0,"反应釜转换拟合阈值",true,"℃")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取微型反应釜的转换拟合阈值失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 设置转换拟合阈值
            Commands.Add(new DeviceCommand()
            {
                Name = "设置转换拟合阈值",
                HelpText = "设置微型反应釜的转换拟合阈值",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetValue", 0.1, 30, 0, "转换拟合阈值目标值", true, "℃")
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false,"设置成功",true),
                        new NumberParameter("SetTarget", 0.1, 30, 0, "转换拟合阈值设置值", true, "℃")
                    }
                },

                Action = WrapAction("设置转换拟合阈值", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        byte slaveId = Parameters.GetValue<byte>("SlaveId");
                        float temperature = parameter.GetValue<float>("TargetValue");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            success = true;
                            InfoLog($"模拟模式设置微型反应釜转换拟合阈值，结果（成功：{success}，设定值：{temperature} ℃）");
                        }
                        else
                        {
                            // 创建指令
                            //byte[] frame = { slaveId, 0x06, 0x00, 0x7F, data[0], data[1] };
                            byte[] frame = BuildWriteCmd(0x007F, (ushort)(temperature * 100));
                            DebugLog($"设置转换拟合阈值的求情报文：[{BitConverter.ToString(frame)}]");

                            // 写入指令
                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                            InfoLog($"设置微型反应釜转换拟合阈值，结果（成功：{success}，设定值：{temperature} ℃）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", success,"设置成功",true),
                                new NumberParameter("SetTarget", 0.1, 30, temperature, "转换拟合阈值设置值", true, "℃")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"设置微型反应釜的转换拟合阈值失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 获取升温斜率
            Commands.Add(new DeviceCommand()
            {
                Name = "获取升温斜率",
                HelpText = "获取微型反应釜的升温斜率",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TempSlope", 0.01, 10, 0,"反应釜升温斜率",true,"℃")
                    }
                },

                Action = WrapAction("获取升温斜率", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        byte slaveId = Parameters.GetValue<byte>("SlaveId");
                        int temperature = 0;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            temperature = 100; // 升温斜率固定 1.0℃(输出/100)
                            InfoLog($"模拟模式获取微型反应釜升温斜率，结果（{temperature / 100.0} ℃）");
                        }
                        else
                        {
                            //byte[] frame = { slaveId, 0x03, 0x00, 0x81, 0x00, 0x01 };
                            byte[] frame = BuildReadCmd(0x0081, 1);

                            temperature = await SendAndReceiveWrapperAsync(frame, CancellationToken.None, SendAndParseInt16Async);

                            InfoLog($"获取微型反应釜升温斜率，结果（{temperature / 100.0} ℃）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new NumberParameter("TempSlope", 0.01, 10, temperature/100.0,"反应釜升温斜率",true,"℃")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取微型反应釜的升温斜率失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 设置升温斜率
            Commands.Add(new DeviceCommand()
            {
                Name = "设置升温斜率",
                HelpText = "设置升温斜率",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetValue", 0.01, 10, 0, "升温斜率目标值", true, "℃")
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false,"设置成功",true),
                        new NumberParameter("SetTarget", 0.01, 10, 0, "升温斜率设置值", true, "℃")
                    }
                },

                Action = WrapAction("设置升温斜率", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        byte slaveId = Parameters.GetValue<byte>("SlaveId");
                        float temperature = parameter.GetValue<float>("TargetValue");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            success = true;
                            InfoLog($"模拟模式设置微型反应釜升温斜率，结果（成功：{success}，设定值：{temperature} ℃）");
                        }
                        else
                        {
                            // 创建指令
                            //byte[] frame = { slaveId, 0x06, 0x00, 0x81, data[0], data[1] };
                            byte[] frame = BuildWriteCmd(0x0081, (ushort)(temperature * 100));
                            DebugLog($"设置升温斜率的求情报文：[{BitConverter.ToString(frame)}]");

                            // 写入指令
                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                            InfoLog($"设置微型反应釜转升温斜率，结果（成功：{success}，设定值：{temperature} ℃）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", success,"设置成功",true),
                                new NumberParameter("SetTarget", 0.01, 10, temperature, "升温斜率设置值", true, "℃")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"设置微型反应釜的升温斜率失败：{e.Message}");
                        throw;
                    }
                })
            });
        }
    }
}
