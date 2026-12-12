// SiliconCarbideChip_ModbusRTU 的一部分：指令——背压阀的设置。整个驱动的说明在 SiliconCarbideChip_ModbusRTU.cs 里。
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
        /// <summary>背压阀的设置</summary>
        private void RegisterBackPressureValveCommands()
        {
            // 设置背压阀模式
            Commands.Add(new DeviceCommand()
            {
                Name = "设置背压阀模式",
                HelpText = "设置进料系统集成碳化硅芯片背压阀模式",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetValue", 0, 1000, 0, "背压阀模式目标值", true)
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "设置成功", true),
                        new NumberParameter("SetTargetValue", 0, 1000, 0, "设置的背压阀模式", true)
                    }
                },

                Action = WrapAction("设置背压阀模式", async parameter =>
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
                            InfoLog($"模拟模式设置进料继承系统碳化硅芯片背压阀模式，结果（成功：{success}，目标值：{target}）");
                        }
                        else
                        {
                            //byte[] frame = { slaveId, 0x06, 0x00, 0x0E, data[0], data[1] };
                            byte[] frame = BuildWriteCmd(14, (ushort)target);
                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                            InfoLog($"设置进料系统继承碳化硅芯片背压阀模式成功：{success}，目标值：{target}");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", success, "设置成功", true),
                                new NumberParameter("SetTargetValue", 0, 1000, target, "设置的背压阀模式", true)
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"设置进料集成系统碳化硅芯片背压阀模式失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 设置背压阀SV%
            Commands.Add(new DeviceCommand()
            {
                Name = "设置背压阀SV%",
                HelpText = "设置进料系统集成碳化硅芯片背压阀SV%",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetValue", 0, 1000, 0, "背压阀SV%目标值", true)
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "设置成功", true),
                        new NumberParameter("SetTargetValue", 0, 1000, 0, "设置的背压阀SV%", true)
                    }
                },

                Action = WrapAction("设置背压阀SV%", async parameter =>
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
                            InfoLog($"模拟模式设置进料继承系统碳化硅芯片背压阀SV%，结果（成功：{success}，目标值：{target}）");
                        }
                        else
                        {
                            //byte[] frame = { slaveId, 0x06, 0x00, 0x0F, data[0], data[1] };
                            byte[] frame = BuildWriteCmd(15, (ushort)target);
                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                            InfoLog($"设置进料系统继承碳化硅芯片背压阀SV%成功：{success}，目标值：{target}");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", success, "设置成功", true),
                                new NumberParameter("SetTargetValue", 0, 1000, target, "设置的背压阀SV%", true)
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"设置进料集成系统碳化硅芯片背压阀SV%失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 设置背压阀P SV
            Commands.Add(new DeviceCommand()
            {
                Name = "设置背压阀P SV",
                HelpText = "设置进料系统集成碳化硅芯片背压阀P SV",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetValue", 0, 1000, 0, "背压阀P SV目标值", true)
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "设置成功", true),
                        new NumberParameter("SetTargetValue", 0, 1000, 0, "设置的背压阀P SV", true)
                    }
                },

                Action = WrapAction("设置背压阀P SV", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        ushort target = parameter.GetValue<ushort>("TargetValue");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            success = true;
                            InfoLog($"模拟模式设置进料继承系统碳化硅芯片背压阀P SV，结果（成功：{success}，目标值：{target}）");
                        }
                        else
                        {
                            //byte[] frame = { slaveId, 0x06, 0x00, 0x10, data[0], data[1] };
                            byte[] frame = BuildWriteCmd(16, target);
                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                            InfoLog($"设置进料系统继承碳化硅芯片背压阀P SV成功：{success}，目标值：{target}");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", success, "设置成功", true),
                                new NumberParameter("SetTargetValue", 0, 1000, target, "设置的背压阀P SV", true)
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"设置进料集成系统碳化硅芯片背压阀P SV失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 设置背压阀 ON/OFF
            Commands.Add(new DeviceCommand()
            {
                Name = "设置背压阀ON/OFF",
                HelpText = "设置进料系统集成碳化硅芯片背压阀ON/OFF",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetValue", 0, 1000, 0, "背压阀ON/OFF目标值", true)
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "设置成功", true),
                        new NumberParameter("SetTargetValue", 0, 1000, 0, "设置的背压阀ON/OFF", true)
                    }
                },

                Action = WrapAction("设置背压阀ON/OFF", async parameter =>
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
                            InfoLog($"模拟模式设置进料继承系统碳化硅芯片背压阀ON/OFF，结果（成功：{success}，目标值：{target}）");
                        }
                        else
                        {
                            //byte[] frame = { slaveId, 0x06, 0x00, 0x11, data[0], data[1] };
                            byte[] frame = BuildWriteCmd(17, (ushort)target);
                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                            InfoLog($"设置进料系统继承碳化硅芯片背压阀ON/OFF成功：{success}，目标值：{target}");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", success, "设置成功", true),
                                new NumberParameter("SetTargetValue", 0, 1000, target, "设置的背压阀ON/OFF", true)
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"设置进料集成系统碳化硅芯片背压阀ON/OFF失败：{e.Message}");
                        throw;
                    }
                })
            });
        }
    }
}
