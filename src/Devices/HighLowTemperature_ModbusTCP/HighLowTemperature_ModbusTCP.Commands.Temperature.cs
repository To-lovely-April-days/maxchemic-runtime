// HighLowTemperature_ModbusTCP 的一部分：指令——读温度、读写设定温度。整个驱动的说明在 HighLowTemperature_ModbusTCP.cs 里。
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
        /// <summary>读温度、读写设定温度</summary>
        private void RegisterTemperatureCommands()
        {
            // 获取出口温度、物料温度、回口温度
            Commands.Add(new DeviceCommand()
            {
                Name = "获取温度数据",
                HelpText = "获取ModbusTCP高低温设备的出口温度、物料温度、回口温度",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("OutletTemperature",-1000,10000,0,"出口温度",true,"℃"),
                        new NumberParameter("MaterialTemperature",-1000,10000,0,"物料温度",true,"℃"),
                        new NumberParameter("BackTemperature",-1000,10000,0,"回口温度",true,"℃")
                    }
                },

                AsyncAction = AsyncWrapAction("获取温度数据", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        float outlet = 0;
                        float material = 0;
                        float back = 0;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            // 从模拟中枢读取当前载热流体(回路)温度：随高低温 SV 一阶趋近，非随机噪声。
                            // 注意标度：输出会把原始值 /10 得到 ℃，故这里回写 温度*10。
                            double loop = SimulationHub.LoopTemperatureC;
                            outlet = (float)((loop + 0.6) * 10 + SimulationHub.Noise(2));   // 出口(供给)温度略高
                            material = (float)(loop * 10 + SimulationHub.Noise(2));         // 物料温度≈回路温度
                            back = (float)((loop - 0.8) * 10 + SimulationHub.Noise(2));     // 回口温度略低
                            InfoLog($"模拟模式获取高低温设备温度数据，结果（出口温度：{outlet / 10.0}，物料温度：{material / 10.0}，回口温度：{back / 10.0}）");
                        }
                        else if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp && ConnectionManager != null)
                        {
                            outlet = await ConnectionManager.ReadAsync<short>(ComId, "出口温度");
                            material = await ConnectionManager.ReadAsync<short>(ComId, "物料温度");
                            back = await ConnectionManager.ReadAsync<short>(ComId, "回口温度");

                            InfoLog($"获取ModbusTCP高低温设备温度数据，结果（出口温度：{outlet}，物料温度：{material}，回口温度：{back}）");
                        }
                        else
                        {
                            throw new InvalidOperationException("设备未配置为ModbusTCP模式且非模拟模式");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new NumberParameter("OutletTemperature", -1000, 10000, outlet/10.0, "出口温度",true,"℃"),
                                new NumberParameter("MaterialTemperature", -1000, 10000, material/10.0, "物料温度",true,"℃"),
                                new NumberParameter("BackTemperature", -1000, 10000, back/10.0, "回口温度",true,"℃")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取ModbusTCP高低温设备温度数据失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 获取SV
            Commands.Add(new DeviceCommand()
            {
                Name = "获取温度SV",
                HelpText = "获取ModbusTCP高低温设备温度SV",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("SV",-1000,10000,0,"温度SV",true,"℃")
                    }
                },

                AsyncAction = AsyncWrapAction("获取温度SV", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        float outlet = 0;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            // 温度设定值 SV 即模拟中枢中的目标温度(输出会 /10，故 *10 回写)。
                            outlet = (float)(SimulationHub.TargetTemperatureC * 10);
                            InfoLog($"模拟模式获取高低温设备温度SV，结果（SV：{outlet / 10.0}）");
                        }
                        else if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp && ConnectionManager != null)
                        {
                            outlet = await ConnectionManager.ReadAsync<short>(ComId, "温度SV");

                            InfoLog($"获取ModbusTCP高低温设备温度SV，结果（SV：{outlet}）");
                        }
                        else
                        {
                            throw new InvalidOperationException("设备未配置为ModbusTCP模式且非模拟模式");
                        }

                        return new DeviceParameters()
                        {
                            Variables = new ObservableCollection<ParameterBase>()
                            {
                                new NumberParameter("SV", -1000, 10000, outlet/10.0, "温度SV",true,"℃")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"获取ModbusTCP高低温设备温度SV失败：{e.Message}");
                        throw;
                    }
                })
            });

            // 设置SV
            Commands.Add(new DeviceCommand()
            {
                Name = "设置温度SV",
                HelpText = "设置ModbusTCP高低温设备温度SV",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetValue", -1000, 10000, 0, "温度SV目标值", true, "℃")
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "设置成功", true),
                        new NumberParameter("Set SV", -1000, 10000, 0, "温度SV设定值", true, "℃")
                    }
                },

                AsyncAction = AsyncWrapAction("设置温度SV", async parameter =>
                {
                    try
                    {
                        ComId = Parameters.GetValue<string>("DeviceId");
                        float outlet = parameter.GetValue<float>("TargetValue");
                        bool success = false;

                        if (IsSimulationMode)
                        {
                            await Task.Delay(1000);
                            success = true;
                            // 关键物理耦合：高低温 SV 决定载热流体温度，进而决定碳化硅微反应器温度。
                            // 将目标温度发布到模拟中枢，供碳化硅/其它读取方跟随。
                            SimulationHub.PublishTargetTemperature(outlet);
                            InfoLog($"模拟模式设置高低温设备温度SV，结果（SV：{outlet}）");
                        }
                        else if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp && ConnectionManager != null)
                        {
                            int temp = (int)(outlet * 10);
                            if (temp < 0)
                            {
                                temp = 65535 + temp;
                            }
                            success = await ConnectionManager.WriteAsync(ComId, "温度SV", (ushort)temp);

                            InfoLog($"设置ModbusTCP高低温设备温度SV，结果（Success:{success}, SV：{outlet}）");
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
                                new NumberParameter("SV", -1000, 10000, outlet, "温度SV",true,"℃")
                            }
                        };
                    }
                    catch (Exception e)
                    {
                        ErrorLog($"设置ModbusTCP高低温设备温度SV失败：{e.Message}");
                        throw;
                    }
                })
            });
        }
    }
}
