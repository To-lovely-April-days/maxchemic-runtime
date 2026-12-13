// DigitalScale_ModbusTCP 的一部分：指令。整个驱动的说明在 DigitalScale_ModbusTCP.cs 里。
using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;

namespace DigitalScale_ModbusTCP
{
    public partial class DigitalScale_ModbusTCP
    {
        // ── 命令初始化 ──

        private void InitializeCommands()
        {
            // ── 命令 1：获取称重值 ─────────────────────────────────────────────
            Commands.Add(new DeviceCommand
            {
                Name = "获取称重值",
                HelpText = "获取电子秤当前重量和累计重量",
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new EnumParameter("Unit", typeof(WeightUnit), WeightUnit.Gram, "重量单位"),
                        new BooleanParameter("ApplyTare", true, "是否应用去皮值")
                    }
                },
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
        {
            new StringParameter("Status",        "PENDING", "执行状态")    { IsVisibleInVariableManager = false },
            new NumberParameter("CurrentWeight", -1000, 10000, 0, "当前重量", true, UnitGram),
            new NumberParameter("TotalWeight",   0, 999999, 0, "累计重量",   true, UnitGram),
            new StringParameter("Unit",          "g",       "重量单位")    { IsVisibleInVariableManager = false },
            new StringParameter("Timestamp",     "",        "采集时间")    { IsVisibleInVariableManager = false }
        }
                },
                Action = WrapAction("获取称重值", async delegate (DeviceParameters parameters)
                {
                    var unit = parameters.GetValue<WeightUnit>("Unit");
                    _scaleId = Parameters.GetValue<string>("ScaleId");

                    double currentWeight = 0, totalWeight = 0;
                    try
                    {
                        if (DeviceConnectionConfig.CommunicationMode == CommunicationMode.ModbusTcp
                            && ConnectionManager != null && !IsSimulationMode)
                        {
                            currentWeight = await ConnectionManager.ReadAsync<double>(_scaleId, $"_{_scaleId}_g");
                            totalWeight = await ConnectionManager.ReadAsync<double>(_scaleId, $"_{_scaleId}_Add_g");
                        }
                        else if (IsSimulationMode)
                        {
                            SimAdvanceWeight();   // 持续减重
                            lock (_stateLock) { currentWeight = _currentWeight; totalWeight = _totalWeight; }
                        }
                        else throw new InvalidOperationException("设备未连接且非模拟模式");

                        lock (_stateLock) { _currentWeight = currentWeight; _totalWeight = totalWeight; }
                    }
                    catch (Exception ex)
                    {
                        throw new InvalidOperationException($"获取称重值失败: {ex.Message}", ex);
                    }

                    return new DeviceParameters
                    {
                        Variables = new ObservableCollection<ParameterBase>
        {
            new StringParameter("Status", "OK", "") { IsVisibleInVariableManager = false },
            new NumberParameter("CurrentWeight", -1000, 10000,
                Math.Round(ConvertWeight(currentWeight, WeightUnit.Gram, unit), 3), "当前重量",
                true, GetUnitString(unit)),
            new NumberParameter("TotalWeight", 0, 999999,
                Math.Round(ConvertWeight(totalWeight, WeightUnit.Gram, unit), 2), "累计重量",
                true, GetUnitString(unit)),
            new StringParameter("Unit",      GetUnitString(unit), "") { IsVisibleInVariableManager = false },
            new StringParameter("Timestamp", DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss.fff"), "")
                { IsVisibleInVariableManager = false }
        }
                    };
                }),
                ImageLocation = "pack://siteoforigin:,,,/Resources/CommadIcon/flowrate.png",
            });

            // ── 命令 2：定时计量验证（手动测试工具） ───────────
            Commands.Add(new DeviceCommand
            {
                Name = "定时计量验证",
                HelpText = "手动精确计时：这段时间重量少了多少，折成每分钟多少克（只读，不动任何设备）",
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("MeasureDurationSec", 10, 300, 60, "计量时长(秒)")
                    }
                },
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
        {
            new NumberParameter("W1",             -1000, 99999, 0, "起始重量",      true, UnitGram),
            new NumberParameter("W2",             -1000, 99999, 0, "结束重量",      true, UnitGram),
            new NumberParameter("Consumed",           0,  9999, 0, "消耗重量",      true, UnitGram),
            new NumberParameter("ActualDtSec",        0,  9999, 0, "实际计时",      true, UnitTimeSec),
            new NumberParameter("ActualFlowRate",     0,   500, 0, "实际流量",      true, UnitFlowRate)
        }
                },
                Action = WrapAction("定时计量验证", async delegate (DeviceParameters parameters)
                {
                    double duration = parameters.GetValue<double>("MeasureDurationSec");
                    _scaleId = Parameters.GetValue<string>("ScaleId");

                    double w1 = await ReadWeightAsync();
                    var t1 = DateTime.UtcNow;
                    InfoLog($"[计量验证] 开始 W1={w1:F3}g，等待{duration:F0}秒...");

                    await Task.Delay(TimeSpan.FromSeconds(duration));

                    double w2 = await ReadWeightAsync();
                    var t2 = DateTime.UtcNow;

                    double actualDtSec = (t2 - t1).TotalSeconds;
                    double actualDtMin = actualDtSec / 60.0;
                    double consumed = w1 - w2;
                    double actualFlow = consumed / actualDtMin;

                    InfoLog($"[计量验证] 结束 W2={w2:F3}g");
                    InfoLog($"[计量验证] 实际耗时={actualDtSec:F2}s  消耗={consumed:F3}g  实际流量={actualFlow:F4}g/min");

                    return new DeviceParameters
                    {
                        Variables = new ObservableCollection<ParameterBase>
        {
            new NumberParameter("W1",           -1000, 99999, Math.Round(w1, 3),         "起始重量",      true, UnitGram),
            new NumberParameter("W2",           -1000, 99999, Math.Round(w2, 3),         "结束重量",      true, UnitGram),
            new NumberParameter("Consumed",         0,  9999, Math.Round(consumed, 3),   "消耗重量",      true, UnitGram),
            new NumberParameter("ActualDtSec",      0,  9999, Math.Round(actualDtSec, 2),"实际计时",      true, UnitTimeSec),
            new NumberParameter("ActualFlowRate",   0,   500, Math.Round(actualFlow, 4), "实际流量",      true, UnitFlowRate)
        }
                    };


                }),
                ImageLocation = "pack://siteoforigin:,,,/Resources/CommadIcon/flowrate.png",
            });
        }
    }
}
