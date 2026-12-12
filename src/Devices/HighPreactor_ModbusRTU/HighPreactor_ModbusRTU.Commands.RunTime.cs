// HighPreactor_ModbusRTU 的一部分：指令——运行时间和运行段。整个驱动的说明在 HighPreactor_ModbusRTU.cs 里。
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
        /// <summary>运行时间和运行段</summary>
        private void RegisterRunTimeCommands()
        {
            // 获取已运行时间
            Commands.Add(new DeviceCommand()
            {
                Name = "获取已运行时间",
                HelpText = "获取微型反应釜的已运行时间",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("RunTime", 0, 9999,0,"反应釜已运行时间",true,"MIN")
                    }
                },

                Action = WrapAction("获取已运行时间", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        byte slaveId = Parameters.GetValue<byte>("SlaveId");
                        int temperature = 0;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            temperature = 0; // 已运行时间(演示初值)
                            InfoLog($"模拟模式获取微型反应釜已运行时间，结果（{temperature} MIN）");
                        }
                        else
                        {
                            //byte[] frame = { slaveId, 0x03, 0x01, 0x04, 0x00, 0x01 };
                            byte[] frame = BuildReadCmd(0x0104, 1);

                            temperature = await SendAndReceiveWrapperAsync(frame, CancellationToken.None, SendAndParseInt16Async);

                            InfoLog($"获取微型反应釜已运行时间，结果（{temperature} MIN）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new NumberParameter("RunTime", 0, 9999,temperature,"反应釜已运行时间",true,"MIN")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取微型反应釜的已运行时间失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 设定运行时间
            Commands.Add(new DeviceCommand()
            {
                Name = "设定运行时间",
                HelpText = "设置微型反应釜的运行时间",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetTime", 0, 9999,0,"设置运行时间目标值",true,"MIN")
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "设置成功", true),
                        new NumberParameter("SetTime", 0, 9999,0,"运行时间设置值",true,"MIN")
                    }
                },

                Action = WrapAction("设定运行时间", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        byte slaveId = Parameters.GetValue<byte>("SlaveId");
                        ushort temperature = parameter.GetValue<ushort>("TargetTime");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            success = true;
                            InfoLog($"模拟模式设置微型反应釜运行时间，结果（成功：{success}，设定值：{temperature} MIN）");
                        }
                        else
                        {
                            // 创建指令
                            //byte[] frame = { slaveId, 0x06, 0x01, 0x04, data[0], data[1] };
                            byte[] frame = BuildWriteCmd(0x0104, temperature);

                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                            InfoLog($"设置微型反应釜运行时间，结果（成功：{success}，设定值：{temperature} MIN）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", success, "设置成功", true),
                                new NumberParameter("SetTime", 0, 9999,temperature,"运行时间设置值",true,"MIN")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"设置微型反应釜的运行时间失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 设置当前运行段
            Commands.Add(new DeviceCommand()
            {
                Name = "设置当前运行段",
                HelpText = "设置微型反应釜的当前运行段",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetValue", 0, 8, 0, "当前运行段目标值", true)
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("SetTargetValue", 0, 8,0,"反应釜当前运行段的设定值",true),
                        new BooleanParameter("Success", false, "设置当前运行段是否成功", true)
                    }
                },

                AsyncAction = AsyncWrapAction("设置当前运行段", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        ushort temperature = parameter.GetValue<ushort>("TargetValue");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            success = true;
                            InfoLog($"模拟模式设置微型反应釜当前运行段，结果（TargetValue：{temperature}，Success：{success}）");
                        }
                        else
                        {
                            //byte[] frame = { slaveId, 0x03, 0x01, 0xF5, 0x00, 0x01 };
                            byte[] frame = BuildWriteCmd(0x01F5, temperature);

                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);

                            InfoLog($"设置微型反应釜当前运行段，结果（TargetValue：{temperature}，Success：{success}）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new NumberParameter("SetTargetValue", 0, 8,temperature,"反应釜当前运行段",true),
                                new BooleanParameter("Success", success, "设置当前运行段是否成功", true)
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"设置微型反应釜的当前运行段失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 设置当前段运行时间
            Commands.Add(new DeviceCommand()
            {
                Name = "设置当前段运行时间",
                HelpText = "设置微型反应釜的当前段运行时间",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetValue", 0, 8, 0, "当前段运行时间目标值", true)
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("SetTargetValue", 0, 8,0,"反应釜当前段运行时间的设定值",true),
                        new BooleanParameter("Success", false, "设置当前段运行时间是否成功", true)
                    }
                },

                AsyncAction = AsyncWrapAction("设置当前段运行时间", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        ushort temperature = parameter.GetValue<ushort>("TargetValue");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            success = true;
                            InfoLog($"模拟模式设置微型反应釜当前段运行时间，结果（TargetValue：{temperature}，Success：{success}）");
                        }
                        else
                        {
                            //byte[] frame = { slaveId, 0x03, 0x01, 0xF5, 0x00, 0x01 };
                            byte[] frame = BuildWriteCmd(502, temperature);

                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);

                            InfoLog($"设置微型反应釜当前段运行时间，结果（TargetValue：{temperature}，Success：{success}）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new NumberParameter("SetTargetValue", 0, 8,temperature,"反应釜当前段运行时间的设定值",true),
                                new BooleanParameter("Success", success, "设置当前段运行时间是否成功", true)
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"设置微型反应釜的当前段运行时间失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 获取当前段时间数据
            Commands.Add(new DeviceCommand()
            {
                Name = "获取当前段时间数据",
                HelpText = "获取微型反应釜当前段运行时间数据",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("RunningSection", 0, 8,0,"反应釜当前运行段",true),
                        new NumberParameter("SectionRunTime", 0, 3200,0,"当前段运行时间",true,"MIN"),
                        new NumberParameter("SectionRunTotal", 0, 3200,0,"当前段运行总时间",true,"MIN")
                    }
                },

                Action = WrapAction("获取当前段时间数据", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        int duration = 0;
                        int total = 0;
                        int section = 0;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            InfoLog($"模拟模式获取微型反应釜当前段运行时间数据，结果（Section:{section}, Run:{duration}，Total:{total} MIN）");
                        }
                        else
                        {
                            //byte[] frame = { slaveId, 0x03, 0x01, 0xF6, 0x00, 0x02 };
                            byte[] frame = BuildReadCmd(0x01F5, 3);

                            short[] result = await SendAndReceiveWrapperAsync(frame, CancellationToken.None, SendAndParseInt16ArrayAsync);
                            if (result.Length == 3)
                            {
                                section = result[0];
                                duration = result[1];
                                total = result[2];
                            }

                            InfoLog($"获取微型反应釜当前段运行时间数据，结果（Section:{section}, Run:{duration / 10.0}，Total:{total / 10.0} MIN）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new NumberParameter("RunningSection", 0, 8, section, "反应釜当前运行段", true),
                                new NumberParameter("SectionRunTime", 0, 3200,duration/10.0,"当前段运行时间",true,"MIN"),
                                new NumberParameter("SectionRunTotal", 0, 3200,total/10.0,"当前段运行总时间",true,"MIN")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取微型反应釜的当前段时间数据失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 获取实时设定值
            Commands.Add(new DeviceCommand()
            {
                Name = "获取实时设定值",
                HelpText = "获取微型反应釜实时设定值",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("RealTimeSetValue",-200,600,0,"实时设定值",true,"℃")
                    }
                },

                Action = WrapAction("获取实时设定值", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        byte slaveId = Parameters.GetValue<byte>("SlaveId");
                        int temperature = 0;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            lock (_simLock) { temperature = (int)(_simSetpointC * 100); } // 实时设定值=当前设定温度
                            InfoLog($"模拟模式获取微型反应釜实时设定值，结果（{temperature / 100.0} ℃）");
                        }
                        else
                        {
                            //byte[] frame = { slaveId, 0x03, 0x01, 0xF8, 0x00, 0x02 };
                            byte[] frame = BuildReadCmd(0x01F8, 2);
                            temperature = await SendAndReceiveWrapperAsync(frame, CancellationToken.None, SendAndParseInt32Async);

                            InfoLog($"获取微型反应釜实时设定值，结果（{temperature / 100.0} ℃）");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new NumberParameter("RealTimeSetValue",-200,600,temperature/100.0,"实时设定值",true,"℃")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取微型反应釜的实时设定值失败：{e.Message}");
                        throw;
                    }
                })
            });
        }
    }
}
