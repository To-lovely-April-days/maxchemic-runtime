// HighLowTemperature_ModbusTCP 的一部分：指令——运行模式、画面状态、全读。整个驱动的说明在 HighLowTemperature_ModbusTCP.cs 里。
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
        /// <summary>运行模式、画面状态、全读</summary>
        private void RegisterModeAndStatusCommands()
        {
            // 运行模式（ON：定值，OFF：程式）
            Commands.Add(new DeviceCommand()
            {
                Name = "设置运行模式",
                HelpText = "设置ModbusTCP高低温设备运行模式",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("TargetValue", false, "运行模式", true).WithLabels("定值", "程式")
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "设置成功", true),
                        new BooleanParameter("SetOnOff", false, "设定的运行模式", true).WithLabels("定值", "程式")
                    }
                },

                AsyncAction = AsyncWrapAction("设置运行模式", async parameter =>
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
                            InfoLog($"模拟模式设置高低温设备运行模式，结果（On/Off：{mode}）");
                        }
                        else if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp && ConnectionManager != null)
                        {
                            success = await ConnectionManager.WriteAsync(ComId, "运行模式", mode);

                            InfoLog($"设置ModbusTCP高低温设备运行模式，结果（Success:{success}, On/Off：{mode}）");
                        }
                        else
                        {
                            throw new InvalidOperationException("设备未配置为ModbusTCP模式且非模拟模式");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("Success", success, "设置成功", true),
                                new BooleanParameter("SetOnOff", mode, "设定的运行模式",true).WithLabels("定值", "程式")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"设置ModbusTCP高低温设备运行模式失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 获取运行模式
            Commands.Add(new DeviceCommand()
            {
                Name = "获取运行模式",
                HelpText = "获取ModbusTCP高低温设备运行模式",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("On/Off", false,"运行模式",true).WithLabels("定值", "程式")
                    }
                },

                AsyncAction = AsyncWrapAction("获取运行模式", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        bool outlet = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            outlet = true;   // 模拟演示中恒为运行
                            InfoLog($"模拟模式获取高低温设备运行模式，结果（On/Off：{outlet}）");
                        }
                        else if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp && ConnectionManager != null)
                        {
                            outlet = await ConnectionManager.ReadAsync<bool>(ComId, "运行模式");

                            InfoLog($"获取ModbusTCP高低温设备运行模式，结果（On/Off：{outlet}）");
                        }
                        else
                        {
                            throw new InvalidOperationException("设备未配置为ModbusTCP模式且非模拟模式");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("On/Off", outlet, "运行模式",true).WithLabels("定值", "程式")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取ModbusTCP高低温设备运行模式失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 获取画面启动、停止状态
            Commands.Add(new DeviceCommand()
            {
                Name = "获取画面启动、停止状态",
                HelpText = "获取ModbusTCP高低温设备画面启动、停止状态",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("FixedOnOff", false,"定值启动/停止",true),
                        new BooleanParameter("FixedOff", false,"刷新停止",true),
                        new BooleanParameter("FixedOn", false,"刷新启动",true),
                        new BooleanParameter("PatternOnOff", false,"程式启动/停止",true),
                        new BooleanParameter("PatternOff", false,"停止",true),
                        new BooleanParameter("PatternOn", false,"启动",true)
                    }
                },

                AsyncAction = AsyncWrapAction("获取画面启动、停止状态", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        bool[] result = new bool[6];

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            // 模拟演示：定值模式启动中，程式模式停止。
                            result[0] = true;    // 定值 启动/停止 = 启动
                            result[1] = true;    // 定值 刷新启动
                            result[2] = false;   // 定值 刷新停止
                            result[3] = false;   // 程式 启动/停止
                            result[4] = false;   // 程式 启动界面
                            result[5] = false;   // 程式 停止界面
                            InfoLog($"模拟模式获取高低温设备画面启动、停止状态，结果（{string.Join(", ", result)}）");
                        }
                        else if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp && ConnectionManager != null)
                        {
                            Task<bool>[] tasks = new Task<bool>[6];
                            tasks[0] = ConnectionManager.ReadAsync<bool>(ComId, "启动/停止");//4
                            tasks[1] = ConnectionManager.ReadAsync<bool>(ComId, "启动界面");//3
                            tasks[2] = ConnectionManager.ReadAsync<bool>(ComId, "停止界面");//5
                            tasks[3] = ConnectionManager.ReadAsync<bool>(ComId, "程式启动/停止");//7
                            tasks[4] = ConnectionManager.ReadAsync<bool>(ComId, "程式启动界面");//6
                            tasks[5] = ConnectionManager.ReadAsync<bool>(ComId, "程式停止界面");//8

                            await Task.WhenAll(tasks);

                            for(int i = 0; i < result.Length; i++)
                            {
                                result[i] = await tasks[i];
                            }

                            InfoLog($"获取ModbusTCP高低温设备画面启动、停止状态，结果（{string.Join(", ", result)}）");
                        }
                        else
                        {
                            throw new InvalidOperationException("设备未配置为ModbusTCP模式且非模拟模式");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new BooleanParameter("FixedOnOff", result[0],"定值启动/停止",true),
                                new BooleanParameter("FixedOn", result[1],"刷新启动",true),
                                new BooleanParameter("FixedOff", result[2],"刷新停止",true),
                                new BooleanParameter("PatternOnOff", result[3],"程式启动/停止",true),
                                new BooleanParameter("PatternOn", result[4],"启动",true),
                                new BooleanParameter("PatternOff", result[5],"停止",true)
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取ModbusTCP高低温设备画面启动、停止状态失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 获取可视化界面数据（设备属性界面）
            Commands.Add(new DeviceCommand()
            {
                Name = "获取可视化数据",
                HelpText = "",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("OutletTemperature",-1000,10000,0,"出口温度",true,"℃"),
                        new NumberParameter("MaterialTemperature",-1000,10000,0,"物料温度",true,"℃"),
                        new NumberParameter("BackTemperature",-1000,10000,0,"回口温度",true,"℃"),
                        new NumberParameter("SV", -1000, 10000, 0, "温度设定值SV", true, "℃"),
                        new BooleanParameter("Run", false, "定值启动", true)
                    }
                },

                AsyncAction = AsyncWrapAction("获取可视化数据", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        float outlet = 0;
                        float material = 0;
                        float back = 0;
                        float sv = 0;
                        bool on = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            double loop = SimulationHub.LoopTemperatureC;
                            outlet = (float)((loop + 0.6) * 10 + SimulationHub.Noise(2));   // 出口(供给)温度略高
                            material = (float)(loop * 10 + SimulationHub.Noise(2));         // 物料温度≈回路温度
                            back = (float)((loop - 0.8) * 10 + SimulationHub.Noise(2));     // 回口温度略低
                            sv = (float)(SimulationHub.TargetTemperatureC * 10);           // 设定值=目标温度
                            on = true;                                                     // 模拟演示中恒为运行
                            InfoLog($"模拟模式获取可视化界面数据，结果（出口温度：{outlet / 10.0}，物料温度：{material / 10.0}，回口温度：{back / 10.0}，温度设定值SV：{sv / 10.0}）");
                        }
                        else if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp && ConnectionManager != null)
                        {
                            Task<short>[] tasks = new Task<short>[4];
                            tasks[0] = ConnectionManager.ReadAsync<short>(ComId, "出口温度");
                            tasks[1] = ConnectionManager.ReadAsync<short>(ComId, "物料温度");
                            tasks[2] = ConnectionManager.ReadAsync<short>(ComId, "回口温度");
                            tasks[3] = ConnectionManager.ReadAsync<short>(ComId, "温度SV");

                            await Task.WhenAll(tasks);
                            on = await ConnectionManager.ReadAsync<bool>(ComId, "启动/停止");

                            outlet = await tasks[0];
                            material = await tasks[1];
                            back = await tasks[2];
                            sv = await tasks[3];

                            InfoLog($"获取ModbusTCP高低温设备可视化界面数据，结果（出口温度：{outlet}，物料温度：{material}，回口温度：{back}，温度设定值SV：{sv}）");
                        }
                        else
                        {
                            throw new InvalidOperationException("设备未配置为ModbusTCP模式且非模拟模式");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new NumberParameter("OutletTemperature",-1000,10000,outlet/10,"出口温度",true,"℃"),
                                new NumberParameter("MaterialTemperature",-1000,10000,material/10,"物料温度",true,"℃"),
                                new NumberParameter("BackTemperature",-1000,10000,back/10,"回口温度",true,"℃"),
                                new NumberParameter("SV", -1000, 10000, sv/10, "温度设定值SV", true, "℃"),
                                new BooleanParameter("Run", on, "定值启动", true)
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取可视化界面数据失败：{e.Message}");
                        throw;
                    }
                })
            });
        }
    }
}
