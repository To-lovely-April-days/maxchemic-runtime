// HighLowTemperature_ModbusTCP 的一部分：指令——定值、程式的启动和停止。整个驱动的说明在 HighLowTemperature_ModbusTCP.cs 里。
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;

namespace HighLowTemperature_ModbusTCP
{
    public partial class HighLowTemperature_ModbusTCP
    {
        /// <summary>定值、程式的启动和停止</summary>
        private void RegisterStartStopCommands()
        {
            // 定值启动
            Commands.Add(new DeviceCommand()
            {
                Name = "定值启动/停止",
                HelpText = "",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("TargetValue",false,"定值启动停止",true)
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success",false,"启动成功",true),
                        new BooleanParameter("SetValue",false,"定值启动停止设定值",true)
                    }
                },

                AsyncAction = AsyncWrapAction("定值启动/停止", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        bool mode = parameter.GetValue<bool>("TargetValue");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            success = true;
                            InfoLog($"模拟模式设置高低温设备定值启动/停止，结果（On/Off：{mode}）");
                        }
                        else if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp && ConnectionManager != null)
                        {
                            success = await ConnectionManager.WriteAsync(ComId, "启动/停止", mode);

                            InfoLog($"设置ModbusTCP高低温设备定值启动/停止，结果（Success:{success}, On/Off：{mode}）");
                        }
                        else
                        {
                            throw new InvalidOperationException("设备未配置为ModbusTCP模式且非模拟模式");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", success, "启动成功", true),
                                new BooleanParameter("SetValue",mode,"定值启动/停止设定值",true)
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"高低温设备定值启动/停止失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 程式启动
            Commands.Add(new DeviceCommand()
            {
                Name = "程式启动/停止",
                HelpText = "",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("TargetValue",false,"程式启动停止",true)
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success",false,"启动成功",true),
                        new BooleanParameter("SetValue",false,"程式启动停止设定值",true)
                    }
                },

                AsyncAction = AsyncWrapAction("程式启动/停止", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        bool mode = parameter.GetValue<bool>("TargetValue");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            success = true;
                            InfoLog($"模拟模式设置高低温设备程式启动/停止，结果（On/Off：{mode}）");
                        }
                        else if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp && ConnectionManager != null)
                        {
                            success = await ConnectionManager.WriteAsync(ComId, "程式启动/停止", mode);

                            InfoLog($"设置ModbusTCP高低温设备程式启动/停止，结果（Success:{success}, On/Off：{mode}）");
                        }
                        else
                        {
                            throw new InvalidOperationException("设备未配置为ModbusTCP模式且非模拟模式");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", success, "启动成功", true),
                                new BooleanParameter("SetValue",mode,"程式启动/停止设定值",true)
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"高低温设备程式启动/停止失败：{e.Message}");
                        throw;
                    }
                })
            });
        }
    }
}
