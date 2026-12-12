// HighPreactor_ModbusRTU 的一部分：指令——读数和设定值。整个驱动的说明在 HighPreactor_ModbusRTU.cs 里。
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
        /// <summary>读数和设定值</summary>
        private void RegisterReadingAndSetpointCommands()
        {
            // 获取釜温 PV
            Commands.Add(new DeviceCommand()
            {
                Name = "获取釜温",
                HelpText = "获取微型反应釜的温度",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("BathTemperature",-200,600,0,"反应釜釜温",true,"℃")
                    }
                },

                Action = WrapAction("获取釜温", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        float temperature = 0;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            temperature = (float)((SimBathTemperatureC() + SimulationHub.Noise(0.2)) * 100); // 釜温*100(输出/100→℃)
                            InfoLog($"模拟模式获取微型反应釜温度，结果（{temperature / 100.0} ℃）");
                        }
                        else
                        {
                            //byte[] frame = { slaveId, 0x03, 0x00, 0x00, 0x00, 0x02 };
                            byte[] frame = BuildReadCmd(0, 2);

                            temperature = await SendAndReceiveWrapperAsync(frame, CancellationToken.None, SendAndParseInt32Async);

                            InfoLog($"获取微型反应釜温度，结果（{temperature / 100} ℃）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new NumberParameter("BathTemperature",-200,600,temperature/100,"反应釜釜温",true,"℃")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取微型反应釜的温度失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 获取炉温 PV
            Commands.Add(new DeviceCommand()
            {
                Name = "获取炉温",
                HelpText = "获取微型反应釜的炉温",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("FurnaceTemperature",-200,600,0,"反应釜炉温",true,"℃")
                    }
                },

                Action = WrapAction("获取炉温", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        byte slaveId = Parameters.GetValue<byte>("SlaveId");
                        int temperature = 0;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            temperature = (int)((SimFurnaceTemperatureC() + SimulationHub.Noise(0.2)) * 100);
                            InfoLog($"模拟模式获取微型反应釜炉温，结果（{temperature / 100.0} ℃）");
                        }
                        else
                        {
                            //byte[] frame = { slaveId, 0x03, 0x00, 0x04, 0x00, 0x02 };
                            byte[] frame = BuildReadCmd(4, 2);
                            temperature = await SendAndReceiveWrapperAsync(frame, CancellationToken.None, SendAndParseInt32Async);

                            InfoLog($"获取微型反应釜炉温，结果（{temperature / 100.0} ℃）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new NumberParameter("FurnaceTemperature",-200,600,temperature/100.0,"反应釜炉温",true,"℃")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取微型反应釜的炉温失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 获取压力 PV
            Commands.Add(new DeviceCommand()
            {
                Name = "获取压力",
                HelpText = "获取微型反应釜的压力",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("Pressure",-200,600,0,"反应釜压力",true,"Bar")
                    }
                },

                Action = WrapAction("获取压力", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        int temperature = 0;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            temperature = (int)(SimPressureBar(SimBathTemperatureC()) * 100 + SimulationHub.Noise(5));
                            InfoLog($"模拟模式获取微型反应釜压力，结果（{temperature / 100.0} Bar）");
                        }
                        else
                        {
                            //byte[] frame = { slaveId, 0x03, 0x01, 0x06, 0x00, 0x01 };
                            byte[] frame = BuildReadCmd(0x0106, 1);
                            temperature = await SendAndReceiveWrapperAsync(frame, CancellationToken.None, SendAndParseInt16Async);

                            InfoLog($"获取微型反应釜压力，结果（{temperature / 100.0} Bar）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new NumberParameter("Pressure",-200,600,temperature/100.0,"反应釜压力",true,"Bar")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取微型反应釜的压力失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 获取搅拌速度 PV
            Commands.Add(new DeviceCommand()
            {
                Name = "获取搅拌速度",
                HelpText = "获取微型反应釜的搅拌速度",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("Speed PV", 0, 1500,0,"反应釜搅拌速度",true,"RPM")
                    }
                },

                Action = WrapAction("获取搅拌速度", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        int temperature = 0;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            lock (_simLock) { temperature = (int)(_simStirOn ? _simStirRpm + SimulationHub.Noise(3) : 0); }
                            InfoLog($"模拟模式获取微型反应釜搅拌速度，结果（{temperature} RPM）");
                        }
                        else
                        {
                            //byte[] frame = { slaveId, 0x03, 0x00, 0xFB, 0x00, 0x01 };
                            byte[] frame = BuildReadCmd(251, 1);
                            temperature = await SendAndReceiveWrapperAsync(frame, CancellationToken.None, SendAndParseInt16Async);

                            InfoLog($"获取微型反应釜搅拌速度，结果（{temperature} RPM）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new NumberParameter("Speed PV", 0, 1500,temperature,"反应釜搅拌速度",true,"RPM")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取微型反应釜的搅拌速度失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 获取设定温度
            Commands.Add(new DeviceCommand()
            {
                Name = "获取设定温度",
                HelpText = "获取微型反应釜的设定温度",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("SettingTemperature",-200,600,0,"反应釜设定温度",true,"℃")
                    }
                },

                Action = WrapAction("获取设定温度", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        int temperature = 0;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            lock (_simLock) { temperature = (int)(_simSetpointC * 100); }
                            InfoLog($"模拟模式获取微型反应釜设定温度，结果（{temperature / 100.0} ℃）");
                        }
                        else
                        {
                            //byte[] frame = { slaveId, 0x03, 0x00, 0x32, 0x00, 0x02 };
                            byte[] frame = BuildReadCmd(0x0032, 2);
                            temperature = await SendAndReceiveWrapperAsync(frame, CancellationToken.None, SendAndParseInt32Async);

                            InfoLog($"获取微型反应釜设定温度，结果（{temperature / 100.0} ℃）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new NumberParameter("SettingTemperature",-200,600,temperature/100.0,"反应釜设定温度",true,"℃")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取微型反应釜的设定温度失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 设置设定温度
            Commands.Add(new DeviceCommand()
            {
                Name = "设置设定温度",
                HelpText = "设置微型反应釜的设定温度",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetTemperature", -200, 600, 0, "设定温度的目标值", true, "℃")
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "设置成功", true),
                        new NumberParameter("SetTargetValue",-200,600,0,"设定温度的设定值",true,"℃")
                    }
                },

                Action = WrapAction("设置设定温度", async parameter =>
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
                            // 记录设定温度并启用加热,使釜温朝设定值一阶爬升(演示时"设了就升温")。
                            lock (_simLock) { SimReanchorNoLock(); _simSetpointC = temperature; _simHeatOn = true; }
                            InfoLog($"模拟模式设置微型反应釜设定温度，结果（成功：{success}，设定值：{temperature} ℃）");
                        }
                        else
                        {
                            //byte[] frame = { slaveId, 0x10, 0x00, 0x32, 0x00, 0x02, 0x04, data[2], data[3], data[0], data[1] };
                            byte[] frame = BuildMultWriteCmd(0x0032, (int)(temperature * 100));

                            // 写入指令
                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                            InfoLog($"设置微型反应釜设定温度，结果（成功：{success}，设定值：{temperature} ℃）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", success, "设置成功", true),
                                new NumberParameter("SetTargetValue",-200,600,temperature,"设定温度的设定值",true,"℃")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"设置微型反应釜的设定温度失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 获取搅拌速度 SV
            Commands.Add(new DeviceCommand()
            {
                Name = "获取搅拌速度 SV",
                HelpText = "获取微型反应釜的搅拌速度 SV",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("Speed SV", 0, 1500,0,"反应釜搅拌速度 SV",true,"RPM")
                    }
                },

                Action = WrapAction("获取搅拌速度 SV", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        int temperature = 0;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            lock (_simLock) { temperature = (int)_simStirRpm; }
                            InfoLog($"模拟模式获取微型反应釜搅拌速度 SV，结果（{temperature} RPM）");
                        }
                        else
                        {
                            //byte[] frame = { slaveId, 0x03, 0x00, 0xFC, 0x00, 0x01 };
                            byte[] frame = BuildReadCmd(252, 1);
                            temperature = await SendAndReceiveWrapperAsync(frame, CancellationToken.None, SendAndParseInt16Async);

                            InfoLog($"获取微型反应釜搅拌速度 SV，结果（{temperature} RPM）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new NumberParameter("Speed SV", 0, 1500,temperature,"反应釜搅拌速度 SV",true,"RPM")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取微型反应釜的搅拌速度 SV 失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 设置搅拌速度 SV
            Commands.Add(new DeviceCommand()
            {
                Name = "设置搅拌速度 SV",
                HelpText = "设置微型反应釜的搅拌速度 SV",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetSpeed", 0, 1500, 0, "搅拌速度 SV 目标值", true, "RPM")
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false,"设置成功",true),
                        new NumberParameter("SetTargetSpeed", 0, 1500, 0, "搅拌速度 SV 设置值", true, "RPM")
                    }
                },

                Action = WrapAction("设置搅拌速度 SV", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        byte slaveId = Parameters.GetValue<byte>("SlaveId");
                        ushort temperature = parameter.GetValue<ushort>("TargetSpeed");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            success = true;
                            lock (_simLock) { _simStirRpm = temperature; _simStirOn = true; }
                            InfoLog($"模拟模式设置微型反应釜搅拌速度 SV，结果（成功：{success}，设定值：{temperature} RPM）");
                        }
                        else
                        {
                            // 创建指令

                            //byte[] frame = { slaveId, 0x06, 0x00, 0xFC, data[0], data[1] };
                            byte[] frame = BuildWriteCmd(252, temperature);
                            DebugLog($"设置搅拌速度SV的请求报文：[{BitConverter.ToString(frame)}]");
                            // 写入指令
                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                            InfoLog($"设置微型反应釜设定温度，结果（成功：{success}，设定值：{temperature} RPM）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", success,"设置成功",true),
                                new NumberParameter("SetTargetSpeed", 0, 1500, temperature, "搅拌速度 SV 设置值", true, "RPM")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"设置微型反应釜的搅拌速度 SV 失败：{e.Message}");
                        throw;
                    }
                })
            });
        }
    }
}
