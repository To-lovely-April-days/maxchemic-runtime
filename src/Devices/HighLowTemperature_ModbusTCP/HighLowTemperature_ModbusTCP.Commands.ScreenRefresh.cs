// HighLowTemperature_ModbusTCP 的一部分：指令——定值 / 程式画面刷新的启动和停止。整个驱动的说明在 HighLowTemperature_ModbusTCP.cs 里。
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
        /// <summary>定值 / 程式画面刷新的启动和停止</summary>
        private void RegisterScreenRefreshCommands()
        {
            // 定值刷新画面启动
            Commands.Add(new DeviceCommand()
            {
                Name = "定值刷新画面启动",
                HelpText = "ModbusTCP高低温设备定值刷新画面启动",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "启动成功", true)
                    }
                },

                AsyncAction = AsyncWrapAction("定值刷新画面启动", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            success = true;
                            InfoLog($"模拟模式设置高低温设备定值刷新画面启动，结果（Success：{success}）");
                        }
                        else if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp && ConnectionManager != null)
                        {
                            if (await ConnectionManager.WriteAsync(ComId, "启动/停止", true))
                            {
                                success = await ConnectionManager.WriteAsync(ComId, "启动界面", true);
                            }

                            InfoLog($"ModbusTCP高低温设备定值刷新画面启动，结果（Success:{success}）");
                        }
                        else
                        {
                            throw new InvalidOperationException("设备未配置为ModbusTCP模式且非模拟模式");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", success, "启动成功", true)
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"ModbusTCP高低温设备定值刷新画面启动失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 定值刷新画面停止
            Commands.Add(new DeviceCommand()
            {
                Name = "定值刷新画面停止",
                HelpText = "ModbusTCP高低温设备定值刷新画面停止",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "停止成功", true)
                    }
                },

                AsyncAction = AsyncWrapAction("定值刷新画面停止", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            success = true;
                            InfoLog($"模拟模式设置高低温设备定值刷新画面停止，结果（Success：{success}）");
                        }
                        else if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp && ConnectionManager != null)
                        {
                            if (await ConnectionManager.WriteAsync(ComId, "启动/停止", false))
                            {
                                success = await ConnectionManager.WriteAsync(ComId, "停止界面", true);
                            }

                            InfoLog($"ModbusTCP高低温设备定值刷新画面停止，结果（Success:{success}）");
                        }
                        else
                        {
                            throw new InvalidOperationException("设备未配置为ModbusTCP模式且非模拟模式");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", success, "停止成功", true)
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"ModbusTCP高低温设备定值刷新画面停止失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 程式刷新画面启动
            Commands.Add(new DeviceCommand()
            {
                Name = "程式刷新画面启动",
                HelpText = "ModbusTCP高低温设备程式刷新画面启动",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "启动成功", true)
                    }
                },

                AsyncAction = AsyncWrapAction("程式刷新画面启动", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            success = true;
                            InfoLog($"模拟模式设置高低温设备程式刷新画面启动，结果（Success：{success}）");
                        }
                        else if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp && ConnectionManager != null)
                        {
                            if (await ConnectionManager.WriteAsync(ComId, "程式启动/停止", true))
                            {
                                success = await ConnectionManager.WriteAsync(ComId, "程式启动界面", true);
                            }

                            InfoLog($"ModbusTCP高低温设备程式刷新画面启动，结果（Success:{success}）");
                        }
                        else
                        {
                            throw new InvalidOperationException("设备未配置为ModbusTCP模式且非模拟模式");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", success, "启动成功", true)
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"ModbusTCP高低温设备程式刷新画面启动失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 程式刷新画面停止
            Commands.Add(new DeviceCommand()
            {
                Name = "程式刷新画面停止",
                HelpText = "ModbusTCP高低温设备程式刷新画面停止",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "停止成功", true)
                    }
                },

                AsyncAction = AsyncWrapAction("程式刷新画面停止", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            success = true;
                            InfoLog($"模拟模式设置高低温设备程式刷新画面停止，结果（Success：{success}）");
                        }
                        else if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp && ConnectionManager != null)
                        {
                            if (await ConnectionManager.WriteAsync(ComId, "程式启动/停止", false))
                            {
                                success = await ConnectionManager.WriteAsync(ComId, "程式停止界面", true);
                            }

                            InfoLog($"ModbusTCP高低温设备程式刷新画面停止，结果（Success:{success}）");
                        }
                        else
                        {
                            throw new InvalidOperationException("设备未配置为ModbusTCP模式且非模拟模式");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", success, "停止成功", true)
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"ModbusTCP高低温设备程式刷新画面停止失败：{e.Message}");
                        throw;
                    }
                })
            });
        }
    }
}
