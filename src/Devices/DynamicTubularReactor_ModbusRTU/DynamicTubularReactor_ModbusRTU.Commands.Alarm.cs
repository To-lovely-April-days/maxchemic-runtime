// DynamicTubularReactor_ModbusRTU 的一部分：指令——报警复位、消音、设置报警状态。整个驱动的说明在 DynamicTubularReactor_ModbusRTU.cs 里。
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
        /// <summary>报警复位、消音、设置报警状态</summary>
        private void RegisterAlarmCommands()
        {
            // 设置 报警复位
            Commands.Add(new DeviceCommand()
            {
                Name = "报警复位",
                HelpText = "复位100ml动态管反报警",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "复位100ml动态管反报警成功", true)
                    }
                },

                AsyncAction = AsyncWrapAction("报警复位", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(2000);

                        }
                        else
                        {
                            // 发送的指令报文
                            //byte[] frame = { slaveId, 6, 0, 13, 0, 1 };
                            byte[] frame = BuildWriteCmd(13, 1);
                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", success, "复位100ml动态管反报警成功", true)
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"复位100ml动态管反报警失败:{e.Message}");
                        throw;
                    }
                })
            });

            // 设置 报警消音
            Commands.Add(new DeviceCommand()
            {
                Name = "报警消音",
                HelpText = "100ml动态管反报警消音",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetValue",0,1,0,"目标值",true)
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success",false,"设置成功",true),
                        new NumberParameter("Set silence",0,1,0,"报警消音设置值",true)
                    }
                },

                AsyncAction = AsyncWrapAction("报警消音", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        ushort targetValue = parameter.GetValue<ushort>("TargetValue");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(2000);
                            success = true;
                        }
                        else
                        {
                            // 发送的指令报文
                            //byte[] frame = { slaveId, 6, 0, 14, 0, value };
                            byte[] frame = BuildWriteCmd(14, targetValue);
                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success",success,"设置成功",true),
                                new NumberParameter("Set silence",0,1,targetValue,"报警消音设置值",true)
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"100ml动态管反报警消音设置失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 设置 报警
            Commands.Add(new DeviceCommand()
            {
                Name = "设置报警状态",
                HelpText = "设置100ml动态管反报警",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetValue",0,1,0,"目标值",true)
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success",false,"设置成功",true),
                        new NumberParameter("SetStatus",0,1,0,"报警消音设置值",true)
                    }
                },

                AsyncAction = AsyncWrapAction("设置报警状态", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        ushort targetValue = parameter.GetValue<ushort>("TargetValue");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(2000);
                            success = true;
                        }
                        else
                        {
                            // 发送的指令报文
                            //byte[] frame = { slaveId, 6, 0, 15, 0, value };
                            byte[] frame = BuildWriteCmd(15, targetValue);
                            success = await WriteAsync(frame, 0, frame.Length, CancellationToken.None);
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success",success,"设置成功",true),
                                new NumberParameter("SetStatus",0,1,targetValue,"报警状态设置值",true)
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"100ml动态管反设置报警状态失败：{e.Message}");
                        throw;
                    }
                })
            });
        }
    }
}
