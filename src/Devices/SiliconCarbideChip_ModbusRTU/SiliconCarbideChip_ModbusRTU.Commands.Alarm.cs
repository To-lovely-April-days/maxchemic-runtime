// SiliconCarbideChip_ModbusRTU 的一部分：指令——报警复位、消音、设置报警。整个驱动的说明在 SiliconCarbideChip_ModbusRTU.cs 里。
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
        /// <summary>报警复位、消音、设置报警</summary>
        private void RegisterAlarmCommands()
        {
            // 报警复位
            Commands.Add(new DeviceCommand()
            {
                Name = "报警复位",
                HelpText = "进料系统集成碳化硅芯片报警复位",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "复位成功", true)
                    }
                },

                Action = WrapAction("报警复位", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            success = true;
                            InfoLog($"模拟模式复位进料继承系统碳化硅芯片故障，结果（成功：{success}）");
                        }
                        else
                        {
                            // 发送的指令
                            //byte[] frame = { slaveId, 0x06, 0x00, 0x1B, 0x00, 0x01 };
                            byte[] frame = BuildWriteCmd(27, 1);
                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                            InfoLog($"复位进料系统继承碳化硅芯片故障成功：{success}");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", success, "复位成功", true)
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"复位进料集成系统碳化硅芯片故障失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 设置消音
            Commands.Add(new DeviceCommand()
            {
                Name = "消音",
                HelpText = "进料系统集成碳化硅芯片报警消音",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "消音成功", true)
                    }
                },

                Action = WrapAction("消音", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            success = true;
                            InfoLog($"模拟模式进料继承系统碳化硅芯片报警消音，结果（成功：{success}）");
                        }
                        else
                        {
                            // 发送的指令
                            //byte[] frame = { slaveId, 0x06, 0x00, 0x1C, 0x00, 0x01 };
                            byte[] frame = BuildWriteCmd(28, 1);
                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                            InfoLog($"进料系统继承碳化硅芯片报警消音成功：{success}");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", success, "消音成功", true)
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"进料集成系统碳化硅芯片报警消音失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 设置报警
            Commands.Add(new DeviceCommand()
            {
                Name = "设置报警",
                HelpText = "设置进料系统集成碳化硅芯片报警",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetValue", 0, 1000, 0, "报警目标值", true)
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "设置成功", true),
                        new NumberParameter("SetTargetValue", 0, 1000, 0, "设置报警值", true)
                    }
                },

                Action = WrapAction("设置报警", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        short target = parameter.GetValue<short>("TargetValue");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            success = true;
                            InfoLog($"模拟模式设置进料继承系统碳化硅芯片报警，结果（成功：{success}，目标值：{target}）");
                        }
                        else
                        {
                            // 发送的指令
                            //byte[] frame = { slaveId, 0x06, 0x00, 0x1D, data[0], data[1] };
                            byte[] frame = BuildWriteCmd(29, (ushort)target);
                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                            InfoLog($"设置进料系统继承碳化硅芯片报警成功：{success}，目标值：{target}");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", success, "设置成功", true),
                                new NumberParameter("SetTargetValue", 0, 1000, target, "设置报警值", true)
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"设置进料集成系统碳化硅芯片报警失败：{e.Message}");
                        throw;
                    }
                })
            });
        }
    }
}
