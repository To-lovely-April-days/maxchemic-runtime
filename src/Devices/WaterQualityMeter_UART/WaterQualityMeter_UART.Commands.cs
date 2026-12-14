// WaterQualityMeter_UART 的一部分：指令。整个驱动的说明在 WaterQualityMeter_UART.cs 里。
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Buffers.Binary;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;
using System.IO.Ports;
using System.Text;

namespace WaterQualityMeter_UART
{
    public partial class WaterQualityMeter_UART
    {
        // ── 命令 ──

        private void InitializeCommands()
        {
            Commands.Add(new DeviceCommand
            {
                Name = "获取测量数据",
                HelpText = "向仪器发一次读实时数据命令(0x06),返回当前模式的测量值、温度、稳定标志与单位",
                OutputParameters = new DeviceParameters { Variables = BuildDataOutputs() },
                AsyncAction = AsyncWrapAction("获取测量数据", ReadDataAsync)
            });

            Commands.Add(new DeviceCommand
            {
                Name = "读取设置",
                HelpText = "读回仪器的 45 字节设置整包(温补、电导率参数、溶解氧补偿、温度单位、提示音、设备锁、背光、自动关机、pH/电导率标液体系)",
                OutputParameters = new DeviceParameters { Variables = BuildSettingOutputs() },
                AsyncAction = AsyncWrapAction("读取设置", ReadSettingAsync)
            });

            // ── 单项设置:每一项都是"读整包 → 改一项 → 写整包 → 回读" ───────
            AddSettingCommand("设置温度单位", "0=℃,1=℉", 0, 1, 0, null,
                (s, v) => s.TempUnit = (byte)v);
            AddSettingCommand("设置提示音", "0=关,1=开", 0, 1, 0, null,
                (s, v) => s.IsBeep = (byte)v);
            AddSettingCommand("设置背光亮度", "背光亮度,有效范围 3~100", 3, 100, 0, "%",
                (s, v) => s.BgLight = (byte)v);
            AddSettingCommand("设置自动关机时间", "无操作自动关机时间(分钟),出厂默认 5;联机期间仪器不会自动关机", 0, 255, 0, "min",
                (s, v) => s.Shutdown = (byte)v);
            AddSettingCommand("设置pH纯水类型", "0=无(普通水样),1=纯水,2=氨水", 0, 2, 0, null,
                (s, v) => s.PhWaterType = (byte)v);
            AddSettingCommand("设置pH标液体系", "0=中国标准(CH),1=NIST,2=美国标准(USA)", 0, 2, 0, null,
                (s, v) => s.PhStdType = (byte)v);
            AddSettingCommand("设置pH显示小数位", "pH 显示小数位,2 或 3", 2, 3, 0, null,
                (s, v) => s.PhDispRes = (byte)v);
            AddSettingCommand("设置电导率标液体系", "0=中国标准(CH),1=美国标准(USA)", 0, 1, 0, null,
                (s, v) => s.CondStdType = (byte)v);
            AddSettingCommand("设置手动温补温度", "手动温度补偿温度(℃)。协议里 pH / 电导率 / 溶解氧三个温补字段共用一个存储,这里同时写三处", -10, 150, 1, "℃",
                (s, v) => s.ManualTemp = (float)v);
            AddSettingCommand("设置电导率参考温度", "电导率参考温度(℃)", 0, 100, 1, "℃",
                (s, v) => s.CondRefTemp = (float)v);
            AddSettingCommand("设置电导率温度系数", "电导率温度系数(%/℃)", 0, 10, 3, null,
                (s, v) => s.CondTempCoe = (float)v);
            AddSettingCommand("设置TDS系数", "TDS 转换系数", 0, 10, 3, null,
                (s, v) => s.CondTdsCoe = (float)v);
            AddSettingCommand("设置电极常数", "电导率电极常数 K", 0, 100, 3, null,
                (s, v) => s.CondK = (float)v);
            AddSettingCommand("设置溶解氧盐度补偿", "溶解氧盐度补偿值", 0, 100, 1, null,
                (s, v) => s.DoSal = (float)v);
            AddSettingCommand("设置溶解氧大气压补偿", "溶解氧大气压补偿值", 0, 2000, 1, null,
                (s, v) => s.DoPressure = (float)v);
            AddSettingCommand("设置设备锁", "0=解锁,1=锁定。锁定后仪器面板按键全部失效,只能由上位机解锁,慎用", 0, 1, 0, null,
                (s, v) => s.DeviceLock = (byte)v);

            Commands.Add(new DeviceCommand
            {
                Name = "切换测量模式",
                HelpText = "0=PH 1=MV 2=ORP 3=COND 4=RES 5=TDS 6=SAL 7=DO 8=SAT。只能切到仪器已启用的模式(见联机应答的模式位图)",
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("TargetValue", 0, 8, 0, "测量模式", false).WithChoices("0=PH 1=MV 2=ORP 3=COND 4=RES 5=TDS 6=SAL 7=DO 8=SAT")
                    }
                },
                OutputParameters = new DeviceParameters { Variables = BuildAckOutputs() },
                AsyncAction = AsyncWrapAction("切换测量模式", SetModeAsync)
            });

            Commands.Add(new DeviceCommand
            {
                Name = "恢复出厂设置",
                HelpText = "仪器全部设置回到默认值并蜂鸣提示(不可撤销);如需保留自定义设置,之后重新下发",
                OutputParameters = new DeviceParameters { Variables = BuildAckOutputs() },
                AsyncAction = AsyncWrapAction("恢复出厂设置", ResetAsync)
            });

            Commands.Add(new DeviceCommand
            {
                Name = "读取存储记录",
                HelpText = "从指定索引起逐条读取仪器内的测量记录(最多 3000 条),读到索引越界即结束",
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("StartIndex", 0, WqProtocol.MaxRecords - 1, 0, "起始索引(从 0 开始)", false),
                        new NumberParameter("MaxCount", 1, WqProtocol.MaxRecords, WqProtocol.MaxRecords, "最多读取条数", false),
                    }
                },
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("Count", 0, WqProtocol.MaxRecords, 0, "本次读到的条数", true),
                        new StringParameter("Records", "", "记录明细,每行:编号/模式/结果/温度/时间(制表符分隔)"),
                        new BooleanParameter("Success", false, "是否读到结束(索引越界)或达到 MaxCount"),
                        new StringParameter("Message", "", "说明"),
                    }
                },
                AsyncAction = AsyncWrapAction("读取存储记录", ReadRecordsAsync)
            });
        }

        private static ObservableCollection<ParameterBase> BuildDataOutputs() => new()
        {
            new NumberParameter("VALUE",      -1e9, 1e9, 0, "当前测量值(含义随模式而定)", true),
            new NumberParameter("TEMP",       -50, 200, 0, "当前温度", true),
            new NumberParameter("MODE_CODE",  0, 15, 0, "测量模式码 0PH 1MV 2ORP 3COND 4RES 5TDS 6SAL 7DO 8SAT", true) { Label = "测量模式" }.WithChoices((0, "PH"), (1, "MV"), (2, "ORP"), (3, "COND"), (4, "RES"), (5, "TDS"), (6, "SAL"), (7, "DO"), (8, "SAT")),
            new StringParameter("MODE", "", "测量模式代号,如 PH / COND / DO"),
            new StringParameter("MODE_NAME", "", "测量模式中文名"),
            new StringParameter("UNIT", "", "测量值单位"),
            new StringParameter("TEMP_UNIT", "℃", "温度单位"),
            new StringParameter("VALUE_TEXT", "", "按仪器小数位格式化的测量值,含单位"),
            new BooleanParameter("STABLE", false, "读数是否稳定", true),
            new NumberParameter("DECIMALS",   0, 6, 2, "仪器要求的显示小数位", true),
            new BooleanParameter("ATC", false, "是否处于自动温度补偿", true),
            new NumberParameter("POLE_LEVEL", 0, 255, 0, "电极状态等级", true),
            new NumberParameter("CAL_LEVEL",  0, 255, 0, "校准状态等级", true),
            new NumberParameter("DEVICE_ID",  0, 255, 0, "设备 ID(本机型为 1)", true),
            new NumberParameter("MODES_STA",  0, 65535, 0, "模式使能位图 bit0=PH … bit8=SAT", true),
            new StringParameter("MODES_ENABLED", "", "已启用模式,如 PH,COND,DO"),
            new BooleanParameter("Success", false, "是否取到有效数据", true),
        };

        private static ObservableCollection<ParameterBase> BuildSettingOutputs() => new()
        {
            new NumberParameter("MANUAL_TEMP",   -10, 150, 25, "手动温补温度", true, "℃"),
            new NumberParameter("COND_REF_TEMP", 0, 100, 25, "电导率参考温度", true, "℃"),
            new NumberParameter("COND_TEMP_COE", 0, 10, 0, "电导率温度系数", true),
            new NumberParameter("COND_TDS_COE",  0, 10, 0, "TDS 转换系数", true),
            new NumberParameter("COND_K",        0, 100, 1, "电导率电极常数", true),
            new NumberParameter("DO_SAL",        0, 100, 0, "溶解氧盐度补偿", true),
            new NumberParameter("DO_PRESSURE",   0, 2000, 0, "溶解氧大气压补偿", true),
            new NumberParameter("TEMP_UNIT_CODE", 0, 1, 0, "温度单位 0=℃ 1=℉", true) { Label = "温度单位" }.WithChoices((0, "℃"), (1, "℉")),
            new BooleanParameter("BEEP", false, "提示音开关", true),
            new BooleanParameter("DEVICE_LOCK", false, "设备锁(锁定后仪器按键失效)", true),
            new NumberParameter("BG_LIGHT",      0, 100, 0, "背光亮度 3~100", true),
            new NumberParameter("SHUTDOWN_MIN",  0, 255, 5, "自动关机时间(分钟)", true),
            new NumberParameter("PH_WATER_TYPE", 0, 2, 0, "pH 纯水类型 0无 1纯水 2氨水", true) { Label = "pH 纯水类型" }.WithChoices((0, "无"), (1, "纯水"), (2, "氨水")),
            new NumberParameter("PH_STD_TYPE",   0, 2, 0, "pH 标液体系 0CH 1NIST 2USA", true),
            new NumberParameter("PH_DISP_RES",   0, 3, 2, "pH 显示小数位 2/3", true),
            new NumberParameter("COND_STD_TYPE", 0, 1, 0, "电导率标液体系 0CH 1USA", true) { Label = "电导率标液体系" }.WithChoices((0, "CH"), (1, "USA")),
            new BooleanParameter("Success", false, "是否读到", true),
        };

        private static ObservableCollection<ParameterBase> BuildAckOutputs() => new()
        {
            new BooleanParameter("Success", false, "是否成功"),
            new StringParameter("Message", "", "说明"),
        };

        private async Task<DeviceParameters> ReadDataAsync(DeviceParameters? _)
        {
            var output = new DeviceParameters { Variables = BuildDataOutputs() };

            WqData? d;
            WqDeviceInfo? info;

            if (IsSimulationMode)
            {
                d = MakeSimulatedData();
                info = new WqDeviceInfo { DeviceId = 1, ModesSta = 0x0089 };   // PH + COND + DO
            }
            else
            {
                var resp = await TransactAsync(WqCmd.GetData).ConfigureAwait(false);
                if (resp is null || !resp.Ok)
                {
                    output.SetValue("Success", false);
                    return output;
                }

                try
                {
                    d = WqProtocol.ParseData(resp.Param);
                }
                catch (Exception ex)
                {
                    _logger.LogWarning($"{Tag} 实时数据解析失败:{ex.Message},原始:{WqProtocol.Hex(resp.Param)}");
                    output.SetValue("Success", false);
                    return output;
                }
                info = _info;
            }

            int dec = d.SafeDecimals;
            output.SetValue("VALUE", Math.Round((double)d.Value, dec));
            output.SetValue("TEMP", Math.Round((double)d.Temp, 1));
            output.SetValue("MODE_CODE", (double)d.Mode);
            output.SetValue("MODE", d.ModeCode);
            output.SetValue("MODE_NAME", WqMode.Label(d.Mode));
            output.SetValue("UNIT", d.UnitText);
            output.SetValue("TEMP_UNIT", d.TempUnitText);
            output.SetValue("VALUE_TEXT", d.Value.ToString("F" + dec, System.Globalization.CultureInfo.InvariantCulture) + " " + d.UnitText);
            output.SetValue("STABLE", d.IsStable);
            output.SetValue("DECIMALS", (double)dec);
            output.SetValue("ATC", d.Atc != 0);
            output.SetValue("POLE_LEVEL", (double)d.PoleLevel);
            output.SetValue("CAL_LEVEL", (double)d.CalLevel);
            output.SetValue("DEVICE_ID", (double)(info?.DeviceId ?? 0));
            output.SetValue("MODES_STA", (double)(info?.ModesSta ?? 0));
            output.SetValue("MODES_ENABLED", info?.EnabledModesText ?? "");
            output.SetValue("Success", true);
            return output;
        }

        private async Task<DeviceParameters> ReadSettingAsync(DeviceParameters? _)
        {
            var output = new DeviceParameters { Variables = BuildSettingOutputs() };

            WqSetting? s = IsSimulationMode ? _simSetting : await FetchSettingAsync().ConfigureAwait(false);
            if (s is null)
            {
                output.SetValue("Success", false);
                return output;
            }

            FillSetting(output, s);
            output.SetValue("Success", true);
            return output;
        }

        private static void FillSetting(DeviceParameters output, WqSetting s)
        {
            output.SetValue("MANUAL_TEMP", Math.Round((double)s.ManualTemp, 1));
            output.SetValue("COND_REF_TEMP", Math.Round((double)s.CondRefTemp, 1));
            output.SetValue("COND_TEMP_COE", Math.Round((double)s.CondTempCoe, 3));
            output.SetValue("COND_TDS_COE", Math.Round((double)s.CondTdsCoe, 3));
            output.SetValue("COND_K", Math.Round((double)s.CondK, 3));
            output.SetValue("DO_SAL", Math.Round((double)s.DoSal, 1));
            output.SetValue("DO_PRESSURE", Math.Round((double)s.DoPressure, 1));
            output.SetValue("TEMP_UNIT_CODE", (double)s.TempUnit);
            output.SetValue("BEEP", s.IsBeep != 0);
            output.SetValue("DEVICE_LOCK", s.DeviceLock != 0);
            output.SetValue("BG_LIGHT", (double)s.BgLight);
            output.SetValue("SHUTDOWN_MIN", (double)s.Shutdown);
            output.SetValue("PH_WATER_TYPE", (double)s.PhWaterType);
            output.SetValue("PH_STD_TYPE", (double)s.PhStdType);
            output.SetValue("PH_DISP_RES", (double)s.PhDispRes);
            output.SetValue("COND_STD_TYPE", (double)s.CondStdType);
        }

        /// <summary>
        /// 单项设置命令。输入 TargetValue,范围 [min,max];decimals 决定输入框的小数位。
        /// 执行流程见 WriteSettingAsync。
        /// </summary>
        private void AddSettingCommand(string name, string help, double min, double max, int decimals, string? unit,
                                       Action<WqSetting, double> apply)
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
                OutputParameters = new DeviceParameters { Variables = BuildAckOutputs() },
                AsyncAction = AsyncWrapAction(name, p => WriteSettingAsync(name, p, min, max, apply))
            });
        }

        private async Task<DeviceParameters> SetModeAsync(DeviceParameters? input)
        {
            var output = new DeviceParameters { Variables = BuildAckOutputs() };

            int mode = (int)(input?.GetNullableValue<double>("TargetValue") ?? -1);
            if (mode < 0 || mode >= WqMode.Count)
            {
                output.SetValue("Success", false);
                output.SetValue("Message", $"模式码 {mode} 无效(0~8)");
                return output;
            }

            if (IsSimulationMode)
            {
                _simMode = (byte)mode;
                output.SetValue("Success", true);
                output.SetValue("Message", $"模拟模式,已切到 {WqMode.Label(mode)}");
                return output;
            }

            // 文档 5.1:只切仪器已启用的模式。未启用的发下去仪器会怎样文档没写,不去试。
            var info = _info;
            if (info is not null && !info.IsModeEnabled(mode))
            {
                output.SetValue("Success", false);
                output.SetValue("Message", $"仪器未启用 {WqMode.Label(mode)} 模式(已启用:{info.EnabledModesText})");
                return output;
            }

            var resp = await TransactAsync(WqCmd.SetMode, new[] { (byte)mode }).ConfigureAwait(false);
            bool ok = resp is { Ok: true };
            output.SetValue("Success", ok);
            output.SetValue("Message", ok
                ? $"已切到 {WqMode.Label(mode)}"
                : $"切换模式失败:{(resp is null ? "无应答" : WqResult.Name(resp.Result))}");
            return output;
        }

        private async Task<DeviceParameters> ResetAsync(DeviceParameters? _)
        {
            var output = new DeviceParameters { Variables = BuildAckOutputs() };

            if (IsSimulationMode)
            {
                _simSetting = new WqSetting
                {
                    ManualTemp = 25f, CondRefTemp = 25f, CondTempCoe = 2.0f, CondTdsCoe = 0.5f, CondK = 1.0f,
                    DoPressure = 101.3f, IsBeep = 1, BgLight = 80, Shutdown = 5, PhDispRes = 2,
                };
                output.SetValue("Success", true);
                output.SetValue("Message", "模拟模式,设置已重置");
                return output;
            }

            var resp = await TransactAsync(WqCmd.Reset).ConfigureAwait(false);
            bool ok = resp is { Ok: true };
            if (ok)
            {
                _logger.LogInformation($"{Tag} 已恢复出厂设置");
                await FetchSettingAsync().ConfigureAwait(false);
            }
            output.SetValue("Success", ok);
            output.SetValue("Message", ok ? "已恢复出厂设置" : $"恢复出厂失败:{(resp is null ? "无应答" : WqResult.Name(resp.Result))}");
            return output;
        }

        private async Task<DeviceParameters> ReadRecordsAsync(DeviceParameters? input)
        {
            var output = new DeviceParameters
            {
                Variables = new ObservableCollection<ParameterBase>
                {
                    new NumberParameter("Count", 0, WqProtocol.MaxRecords, 0, "本次读到的条数", true),
                    new StringParameter("Records", "", "记录明细"),
                    new BooleanParameter("Success", false, "是否读完"),
                    new StringParameter("Message", "", "说明"),
                }
            };

            int start = (int)(input?.GetNullableValue<double>("StartIndex") ?? 0);
            int max = (int)(input?.GetNullableValue<double>("MaxCount") ?? WqProtocol.MaxRecords);
            start = Math.Clamp(start, 0, WqProtocol.MaxRecords - 1);
            max = Math.Clamp(max, 1, WqProtocol.MaxRecords);

            if (IsSimulationMode)
            {
                output.SetValue("Count", 2d);
                output.SetValue("Records", "0\tPH\t7.02 pH\t25.0℃\t2026-01-01 09:00:00\n1\tCOND\t1413 uS/cm\t25.0℃\t2026-01-01 09:05:00");
                output.SetValue("Success", true);
                output.SetValue("Message", "模拟模式");
                return output;
            }

            var sb = new StringBuilder();
            int count = 0;
            bool complete = false;
            string message = "";
            uint idx = (uint)start;
            var param = new byte[4];

            while (count < max)
            {
                // 参数是 4 字节大端 u32 索引(文档 6.6)
                BinaryPrimitives.WriteUInt32BigEndian(param, idx);

                // 只在第一条允许补联机;读到一半没应答就直接停,免得每条都多等好几秒
                var resp = await TransactAsync(WqCmd.GetRecord, param, rehandshake: count == 0).ConfigureAwait(false);
                if (resp is null)
                {
                    message = $"读第 {idx} 条无应答,中止";
                    break;
                }

                if (resp.Result == WqResult.Fail)
                {
                    // 文档 4.4:没有"记录总数"命令,索引越界返回 FAIL 就是读完了
                    complete = true;
                    break;
                }

                if (!resp.Ok)
                {
                    message = $"读第 {idx} 条仪器返回 {WqResult.Name(resp.Result)},中止";
                    break;
                }

                try
                {
                    sb.AppendLine(WqProtocol.ParseRecord(resp.Param).ToString());
                }
                catch (Exception ex)
                {
                    message = $"第 {idx} 条解析失败:{ex.Message}";
                    break;
                }

                count++;
                idx++;
                if (idx >= WqProtocol.MaxRecords)
                {
                    complete = true;
                    break;
                }
            }

            if (count >= max) complete = true;

            output.SetValue("Count", (double)count);
            output.SetValue("Records", sb.ToString().TrimEnd());
            output.SetValue("Success", complete);
            output.SetValue("Message", complete ? $"共读到 {count} 条" : message);

            if (!complete)
                _logger.LogWarning($"{Tag} 读记录未完成:{message},已读 {count} 条");
            return output;
        }

        /// <summary>模拟模式:按当前模拟模式造一份合理的读数。</summary>
        private WqData MakeSimulatedData()
        {
            double t = Environment.TickCount64 / 1000.0;
            double drift = Math.Sin(t / 7.0);
            (float value, byte unit, byte dec) = _simMode switch
            {
                WqMode.PH => ((float)(7.00 + 0.15 * drift), (byte)0x02, _simSetting.PhDispRes),
                WqMode.MV => ((float)(-2.0 + 8.0 * drift), (byte)0x03, (byte)1),
                WqMode.ORP => ((float)(210 + 6 * drift), (byte)0x03, (byte)0),
                WqMode.COND => ((float)(1413 + 12 * drift), (byte)0x01, (byte)0),
                WqMode.RES => ((float)(0.71 + 0.01 * drift), (byte)0x08, (byte)2),
                WqMode.TDS => ((float)(706 + 6 * drift), (byte)0x04, (byte)0),
                WqMode.SAL => ((float)(0.7 + 0.01 * drift), (byte)0x0B, (byte)2),
                WqMode.DO => ((float)(8.2 + 0.2 * drift), (byte)0x04, (byte)2),
                _ => ((float)(98.5 + 1.5 * drift), (byte)0x0C, (byte)1),
            };

            return new WqData
            {
                Value = value,
                Temp = (float)(25.0 + 0.3 * Math.Sin(t / 11.0)),
                Mode = _simMode,
                IsStable = Math.Abs(drift) < 0.8,
                Decimals = dec,
                UnitCode = unit,
                TempUnitCode = _simSetting.TempUnit,
                Atc = 1,
                PoleLevel = 3,
                CalLevel = 3,
            };
        }
    }
}
