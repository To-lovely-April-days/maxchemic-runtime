// PhMeter_TouchScreen 的一部分：指令。整个驱动的说明在 PhMeter_TouchScreen.cs 里。
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;
using System.IO.Ports;
using System.Text;

namespace PhMeter_TouchScreen
{
    public partial class PhMeter_TouchScreen
    {
        // ── 命令 ──

        private void InitializeCommands()
        {
            // ── 读:直接抄后台缓存的最新推包 ──────────────────────────
            Commands.Add(new DeviceCommand
            {
                Name = "获取测量数据",
                HelpText = "读取仪器最近一次推送的测量参数(PH / mV / 电导率 / 溶解氧及各自温度与状态)",
                OutputParameters = new DeviceParameters { Variables = BuildMeasureOutputs() },
                AsyncAction = AsyncWrapAction("获取测量数据", _ => Task.FromResult(ReadMeasure()))
            });

            // ── 写:系统参数设置包 ────────────────────────────────────
            AddSettingCommand("设置水类型", "0=普通水,1=纯水,2=加氨纯水",
                TouchPhProtocol.SettingH2oType, 0, 2);

            AddSettingCommand("设置PH温度源", "0=自动温度补偿(ATC),1=手动温度补偿(MTC)",
                TouchPhProtocol.SettingPhTempSource, 0, 1);

            AddSettingCommand("设置PH标液系列", "0=国标系列,1=NIST 系列,2=USA 欧美系列",
                TouchPhProtocol.SettingPhStdSeries, 0, 2);

            AddSettingCommand("设置PH分辨率",
                "低精度酸度计:1=0.1 pH,2=0.01 pH;高精度酸度计:2=0.01 pH,3=0.001 pH。请按仪器型号选择",
                TouchPhProtocol.SettingPhResolution, 1, 3);

            AddSettingCommand("设置PH手动温度", "手动温度补偿值,范围 0.0~99.9 ℃",
                TouchPhProtocol.SettingPhMtcTemp, 0, 99.9, unit: "℃", decimals: 1);

            AddTriggerCommand("清除PH记录", "清除仪器内保存的全部 PH 记录(不可撤销)",
                TouchPhProtocol.SettingClearRecords);

            AddTriggerCommand("保存当前PH数据", "把当前测量的 PH 数据存为一条记录",
                TouchPhProtocol.SettingSavePhData);

            AddTriggerCommand("PH恢复出厂", "PH 参数恢复出厂设置",
                TouchPhProtocol.SettingPhFactoryReset);

            // ── 记录上传:发一条命令,收 N 个记录包,直到结束包 ────────
            Commands.Add(new DeviceCommand
            {
                Name = "查询PH记录",
                HelpText = "让仪器上传全部 PH 记录。仪器会逐条推送记录包,收到结束包后一次性返回",
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("TimeoutSec", 1, 120, 15, "等待上传完成的超时(秒)", false, "s")
                    }
                },
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("Count", 0, 100000, 0, "记录条数", true),
                        new StringParameter("Records", "", "记录明细,每行:编号/PH/mV/温度/时间"),
                        new BooleanParameter("Success", false, "是否成功")
                    }
                },
                AsyncAction = AsyncWrapAction("查询PH记录", QueryRecordsAsync)
            });
        }

        private static ObservableCollection<ParameterBase> BuildMeasureOutputs() => new()
        {
            new NumberParameter("PH",          -2, 20,     0, "PH 值",              true, "pH"),
            new NumberParameter("MV",       -2000, 2000,   0, "电位",               true, "mV"),
            new NumberParameter("PH_TEMP",   -10, 150,     0, "PH 通道温度",        true, "℃"),
            new NumberParameter("COND",        0, 1000000, 0, "电导率",             true),
            new NumberParameter("COND_TEMP", -10, 150,     0, "电导率通道温度",     true, "℃"),
            new NumberParameter("DO",          0, 100,     0, "溶解氧",             true),
            new NumberParameter("DO_SAT",      0, 500,     0, "溶解氧饱和度",       true, "%"),
            new NumberParameter("DO_TEMP",   -10, 150,     0, "溶解氧通道温度",     true, "℃"),
            new NumberParameter("DO_CURRENT",  0, 100000,  0, "溶解氧电极电流",     true),

            new BooleanParameter("PH_STABLE",   false, "PH 读数是否稳定",     true),
            new BooleanParameter("COND_STABLE", false, "电导率读数是否稳定",  true),
            new BooleanParameter("DO_STABLE",   false, "溶解氧读数是否稳定",  true),
            new BooleanParameter("PH_ATC",      false, "PH 当前是否处于自动温补", true),

            // ph_tmp_src 与 is_ph_atc 是协议里两个不同的字段:前者是"温度源设定",
            // 后者是"当前实际是否在自动温补"。正常两者一致,但要回读设置项就该用
            // 前者 —— 万一仪器设了 ATC 却因为没插温度探头而实际走 MTC,
            // 拿 is_ph_atc 回填下拉框会把用户的设定显示反。
            new NumberParameter("PH_TEMP_SRC", 0, 1, 0, "PH 温度源设定 0=ATC 1=MTC", true) { Label = "PH 温度源" }.WithChoices((0, "ATC"), (1, "MTC")),

            new NumberParameter("PH_RESOLUTION", 0, 3, 2, "PH 分辨率编码(=小数位数)", true),
            new NumberParameter("PH_STD_TYPE",   0, 3, 0, "PH 标液系列 0国标/1NIST/2USA", true),
            new NumberParameter("PH_H2O_TYPE",   0, 3, 0, "水类型 0普通水/1纯水/2加氨纯水", true) { Label = "水类型" }.WithChoices((0, "普通水"), (1, "纯水"), (2, "加氨纯水")),
            new NumberParameter("PH_MTC_TEMP",   0, 100, 0, "PH 手动温度设定值", true, "℃"),
            new NumberParameter("COND_REF_TEMP", 0, 31, 25, "电导率基准温度", true, "℃"),
            new NumberParameter("COND_K",        0, 100, 0, "电导电极常数", true),
            new NumberParameter("MODEL",         0, 15, 0, "仪器型号码", true),

            new StringParameter("TEMP_UNIT", "℃", "温度单位"),
            new BooleanParameter("Success", false, "是否取到有效数据", true),
        };

        /// <summary>
        /// 读命令的实现:抄快照。
        /// 注意 Success=false 时其余数值保持为 0 而不是抛异常 ——
        /// 刚连上还没收到第一包是很正常的状态,屏幕那边会显示 "--"。
        /// </summary>
        private DeviceParameters ReadMeasure()
        {
            var output = new DeviceParameters { Variables = BuildMeasureOutputs() };

            TouchPhSnapshot? s = _latest;

            if (IsSimulationMode)
                s = MakeSimulatedSnapshot();

            if (s is null)
            {
                output.SetValue("Success", false);
                return output;
            }

            output.SetValue("PH", Math.Round((double)s.Ph, s.PhDecimals));
            output.SetValue("MV", Math.Round((double)s.Mv, 1));
            output.SetValue("PH_TEMP", Math.Round((double)s.PhTemp, 1));
            output.SetValue("COND", Math.Round((double)s.Cond, 2));
            output.SetValue("COND_TEMP", Math.Round((double)s.CondTemp, 1));
            output.SetValue("DO", Math.Round((double)s.Do, s.DoDecimals));
            output.SetValue("DO_SAT", Math.Round((double)s.DoSaturation, 1));
            output.SetValue("DO_TEMP", Math.Round((double)s.DoTemp, 1));
            output.SetValue("DO_CURRENT", Math.Round((double)s.DoCurrent, 3));

            output.SetValue("PH_STABLE", s.IsPhStable);
            output.SetValue("COND_STABLE", s.IsCondStable);
            output.SetValue("DO_STABLE", s.IsDoStable);
            output.SetValue("PH_ATC", s.IsPhAtc);
            output.SetValue("PH_TEMP_SRC", (double)s.PhTempSource);

            output.SetValue("PH_RESOLUTION", (double)s.PhResolution);
            output.SetValue("PH_STD_TYPE", (double)s.PhStdType);
            output.SetValue("PH_H2O_TYPE", (double)s.PhH2oType);
            output.SetValue("PH_MTC_TEMP", Math.Round((double)s.PhMtcTemp, 1));
            output.SetValue("COND_REF_TEMP", (double)s.CondRefTemp);
            output.SetValue("COND_K", Math.Round((double)s.CondCellConstant, 3));
            output.SetValue("MODEL", (double)s.Model);

            output.SetValue("TEMP_UNIT", s.TempUnitText);
            output.SetValue("Success", true);
            return output;
        }

        /// <summary>模拟模式下造一份看起来合理的读数,方便无仪器时调流程和屏幕。</summary>
        private TouchPhSnapshot MakeSimulatedSnapshot()
        {
            // 用时间做一个缓慢漂移,比纯随机更像真实电极
            double t = Environment.TickCount64 / 1000.0;
            float ph = (float)(7.00 + 0.15 * Math.Sin(t / 7.0));
            return new TouchPhSnapshot
            {
                Model = 1,
                Ph = ph,
                Mv = (float)((7.00 - ph) * 59.16),
                PhTemp = (float)(25.0 + 0.3 * Math.Sin(t / 11.0)),
                Cond = (float)(1408 + 20 * Math.Sin(t / 13.0)),
                CondTemp = 25.0f,
                Do = (float)(8.2 + 0.2 * Math.Sin(t / 9.0)),
                DoSaturation = 98.5f,
                DoTemp = 25.0f,
                PhResolution = 2,
                DoResolution = 2,
                IsPhStable = true,
                IsCondStable = true,
                IsDoStable = true,
                IsPhAtc = true,
                CondRefTemp = 25,
                CondCellConstant = 1.0f,
                PhMtcTemp = 25.0f,
            };
        }

        /// <summary>数值型设置项:一个 TargetValue 输入,组包发出去。</summary>
        private void AddSettingCommand(string name, string help, byte settingNo,
                                       double min, double max, string? unit = null, int decimals = 0)
        {
            var input = new NumberParameter("TargetValue", min, max, min, help, false, unit);
            input.DecimalPlaces = decimals;
            input.WithChoices(help, ParameterChoice.NameOf(name));

            Commands.Add(new DeviceCommand
            {
                Name = name,
                HelpText = help,
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase> { input }
                },
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new BooleanParameter("Success", false, "是否下发成功")
                    }
                },
                AsyncAction = AsyncWrapAction(name, p =>
                {
                    double v = p?.GetNullableValue<double>("TargetValue") ?? min;
                    return Task.FromResult(SendSetting(settingNo, (float)v));
                })
            });
        }

        /// <summary>无参动作型设置项(清记录、存数据、恢复出厂)。值按手册惯例写 0。</summary>
        private void AddTriggerCommand(string name, string help, byte settingNo)
        {
            Commands.Add(new DeviceCommand
            {
                Name = name,
                HelpText = help,
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new BooleanParameter("Success", false, "是否下发成功")
                    }
                },
                AsyncAction = AsyncWrapAction(name, _ => Task.FromResult(SendSetting(settingNo, 0f)))
            });
        }

        private DeviceParameters SendSetting(byte settingNo, float value)
        {
            var output = new DeviceParameters
            {
                Variables = new ObservableCollection<ParameterBase>
                {
                    new BooleanParameter("Success", false, "是否下发成功")
                }
            };

            if (IsSimulationMode)
            {
                output.SetValue("Success", true);
                return output;
            }

            // 手册没有为设置包规定应答,所以"成功"只能表示字节确实写出去了。
            // 实际是否生效要看随后推来的测量包里对应字段有没有变 —— 这一点
            // 在屏幕上通过"下发后回读"体现,驱动层不做假保证。
            bool ok = WriteRaw(TouchPhProtocol.BuildSetting(settingNo, value));
            output.SetValue("Success", ok);
            return output;
        }

        private async Task<DeviceParameters> QueryRecordsAsync(DeviceParameters? input)
        {
            var output = new DeviceParameters
            {
                Variables = new ObservableCollection<ParameterBase>
                {
                    new NumberParameter("Count", 0, 100000, 0, "记录条数", true),
                    new StringParameter("Records", "", "记录明细"),
                    new BooleanParameter("Success", false, "是否成功")
                }
            };

            if (IsSimulationMode)
            {
                output.SetValue("Count", 2d);
                output.SetValue("Records", "0001\t6.86 pH\t14 mV\t25.0℃\t2026/1/1 09:00\n0002\t4.01 pH\t176 mV\t25.0℃\t2026/1/1 09:05");
                output.SetValue("Success", true);
                return output;
            }

            int timeoutSec = (int)(input?.GetNullableValue<double>("TimeoutSec") ?? 15);
            timeoutSec = Math.Clamp(timeoutSec, 1, 120);

            var sink = new List<TouchPhRecord>();
            var done = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);

            lock (_recordLock)
            {
                // 上一次查询没收完就又发一次的话,把旧的结掉,避免两批记录混在一起
                _recordDone?.TrySetResult(false);
                _recordSink = sink;
                _recordDone = done;
            }

            try
            {
                if (!WriteRaw(TouchPhProtocol.BuildSetting(TouchPhProtocol.SettingQueryPhRecords, 0f)))
                    return output;

                var finished = await Task.WhenAny(done.Task, Task.Delay(timeoutSec * 1000)).ConfigureAwait(false);

                // 超时也把已经收到的交出去 —— 收了一半总比一条不给强,
                // 但 Success 如实标 false,让调用方知道这批可能不全。
                bool complete = finished == done.Task && done.Task.Result;

                List<TouchPhRecord> snapshot;
                lock (_recordLock) snapshot = new List<TouchPhRecord>(sink);

                var sb = new StringBuilder();
                foreach (var r in snapshot) sb.AppendLine(r.ToString());

                output.SetValue("Count", (double)snapshot.Count);
                output.SetValue("Records", sb.ToString().TrimEnd());
                output.SetValue("Success", complete);

                if (!complete)
                    _logger.LogWarning($"[触摸屏酸度计] 记录上传未收到结束包,已收 {snapshot.Count} 条");

                return output;
            }
            finally
            {
                lock (_recordLock)
                {
                    if (ReferenceEquals(_recordSink, sink)) _recordSink = null;
                    if (ReferenceEquals(_recordDone, done)) _recordDone = null;
                }
            }
        }
    }
}
