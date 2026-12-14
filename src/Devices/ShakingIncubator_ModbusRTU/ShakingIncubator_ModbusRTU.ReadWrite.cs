// ShakingIncubator_ModbusRTU 的一部分：读写和取值。整个驱动的说明在 ShakingIncubator_ModbusRTU.cs 里。
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;

namespace ShakingIncubator_ModbusRTU
{
    public partial class ShakingIncubator_ModbusRTU
    {
        // ── 读 ──

        private static ObservableCollection<ParameterBase> BuildAllOutputs() => new()
        {
            new NumberParameter("PRODUCT_TYPE", 0, 65535, 0, "产品类型编号", true),
            new NumberParameter("SERIAL_NO", 0, 65535, 0, "产品序列号", true),
            new NumberParameter("TEMP_PV", -60, 220, 0, "腔内温度测量值", true, "℃"),
            new NumberParameter("TEMP_SET", -40, 200, 0, "温度设定值", true, "℃"),
            new NumberParameter("SPEED_PV", 0, 65535, 0, "转速测量值", true, "RPM"),
            new NumberParameter("SPEED_SET", 0, 2000, 0, "转速设定值", true, "RPM"),
            new NumberParameter("TEMP_LO", -40, 200, 0, "温度设定下限", true, "℃"),
            new NumberParameter("TEMP_HI", -40, 200, 0, "温度设定上限", true, "℃"),
            new NumberParameter("SPEED_LO", 0, 2000, 0, "速度设定下限", true, "RPM"),
            new NumberParameter("SPEED_HI", 0, 2000, 0, "速度设定上限", true, "RPM"),
            new NumberParameter("ELAPSED_H", 0, 999, 0, "已计时-时", true, "h"),
            new NumberParameter("ELAPSED_M", 0, 59, 0, "已计时-分", true, "min"),
            new NumberParameter("SET_H", 0, 999, 0, "设定时长-时", true, "h"),
            new NumberParameter("SET_M", 0, 59, 0, "设定时长-分", true, "min"),
            new NumberParameter("MODE", 0, 5, 0, "当前模式 0定值/1~5程式", true) { Label = "当前模式" }.WithChoices(ModeChoices(true)),
            new StringParameter("MODE_TEXT", "", "当前模式文字"),
            new NumberParameter("RUN_SEGMENT", 0, 30, 0, "当前运行段数", true),
            new NumberParameter("RUN_CYCLE", 0, 999, 0, "当前运行周期", true),
            new NumberParameter("SET_SEGMENT", 0, 30, 0, "当前设定段数", true),
            new NumberParameter("SET_CYCLE", 0, 999, 0, "当前设定周期", true),
            new NumberParameter("RUN_STATE", 0, 4, 0, "运行状态码", true) { Label = "运行状态" }.WithChoices((0, "停止"), (1, "预约等待"), (2, "正在运行"), (3, "正在计时"), (4, "自整定中")),
            new StringParameter("RUN_STATE_TEXT", "", "运行状态文字"),
            new BooleanParameter("RUNNING", false, "是否在运行", true).WithLabels("运行中", "已停止"),
            new BooleanParameter("HAS_ALARM", false, "是否有报警", true),
            new NumberParameter("ALARM1", 0, 65535, 0, "报警状态1 位域原值", true),
            new NumberParameter("ALARM2", 0, 65535, 0, "报警状态2 位域原值", true),
            new StringParameter("ALARM_TEXT", "", "报警明细"),
            new BooleanParameter("FUNC_LIGHT", false, "照明功能是否开启", true),
            new BooleanParameter("FUNC_STERILIZE", false, "灭菌功能是否开启", true),
            new BooleanParameter("FUNC_BOOK", false, "预约功能是否开启", true),
            new BooleanParameter("LIGHT_ON", false, "照明当前是否开启", true),
            new BooleanParameter("STERILIZE_ON", false, "灭菌当前是否开启", true),
            new BooleanParameter("BOOK_ON", false, "预约是否开启", true),
            new StringParameter("BOOK_TIME", "", "预约时间"),
            new StringParameter("CLOCK", "", "仪器系统时间"),
            new BooleanParameter("Success", false, "是否取到有效数据", true),
        };

        private async Task<DeviceParameters> ReadAllAsync()
        {
            var o = new DeviceParameters { Variables = BuildAllOutputs() };
            if (IsSimulationMode) { FillSimulated(o); return o; }

            ushort[] a = await ReadRegistersAsync(Regs.BlockAStart, Regs.BlockACount, CancellationToken.None);
            if (a.Length < Regs.BlockACount) { o.SetValue("Success", false); return o; }
            ushort[] b;
            try { b = await ReadRegistersAsync(Regs.BlockBStart, Regs.BlockBCount, CancellationToken.None); }
            catch (Exception ex)
            {
                _logger.LogWarning($"[恒温振荡培养箱 2024-01-03] 读可写区(0x0020~0x0032)失败:{ex.Message}");
                b = Array.Empty<ushort>();
            }
            ushort A(ushort addr) => a[addr - Regs.BlockAStart];
            ushort B(ushort addr) => b.Length >= Regs.BlockBCount ? b[addr - Regs.BlockBStart] : (ushort)0;
            o.SetValue("PRODUCT_TYPE", (double)A(Regs.ProductType)); o.SetValue("SERIAL_NO", (double)A(Regs.SerialNo));
            o.SetValue("TEMP_PV", Tenths(A(Regs.TempPv))); o.SetValue("TEMP_SET", Tenths(A(Regs.TempSet)));
            o.SetValue("SPEED_PV", (double)A(Regs.SpeedPv)); o.SetValue("SPEED_SET", (double)(short)A(Regs.SpeedSet));
            o.SetValue("TEMP_LO", Tenths(A(Regs.TempLoLimit))); o.SetValue("TEMP_HI", Tenths(A(Regs.TempHiLimit)));
            o.SetValue("SPEED_LO", (double)(short)A(Regs.SpeedLoLimit)); o.SetValue("SPEED_HI", (double)(short)A(Regs.SpeedHiLimit));
            o.SetValue("ELAPSED_H", (double)(short)A(Regs.ElapsedHour)); o.SetValue("ELAPSED_M", (double)(short)A(Regs.ElapsedMinute));
            o.SetValue("SET_H", (double)(short)A(Regs.SetHour)); o.SetValue("SET_M", (double)(short)A(Regs.SetMinute));
            int mode = (short)A(Regs.CurrentMode); o.SetValue("MODE", (double)mode); o.SetValue("MODE_TEXT", ModeText(mode));
            o.SetValue("RUN_SEGMENT", (double)(short)A(Regs.RunSegment)); o.SetValue("RUN_CYCLE", (double)(short)A(Regs.RunCycle));
            o.SetValue("SET_SEGMENT", (double)(short)A(Regs.SetSegment)); o.SetValue("SET_CYCLE", (double)(short)A(Regs.SetCycle));
            int state = (short)A(Regs.RunState); o.SetValue("RUN_STATE", (double)state); o.SetValue("RUN_STATE_TEXT", RunStateText(state)); o.SetValue("RUNNING", state >= 2);
            ushort al1 = A(Regs.Alarm1), al2 = A(Regs.Alarm2); o.SetValue("ALARM1", (double)al1); o.SetValue("ALARM2", (double)al2);
            o.SetValue("HAS_ALARM", (short)A(Regs.AlarmState) != 0); o.SetValue("ALARM_TEXT", DescribeAlarms(al1, al2));
            o.SetValue("FUNC_LIGHT", (short)A(Regs.LightFunc) != 0); o.SetValue("FUNC_STERILIZE", (short)A(Regs.SterilizeFunc) != 0); o.SetValue("FUNC_BOOK", (short)A(Regs.BookFunc) != 0);
            o.SetValue("LIGHT_ON", (al1 >> Alarm1Bits.LightStateBit & 1) != 0); o.SetValue("STERILIZE_ON", (al1 >> Alarm1Bits.SterilizeStateBit & 1) != 0);
            // 预约寄存器 0x001A~0x001F 已包含在第一批 0x0000~0x001F 中。
            o.SetValue("BOOK_ON", (short)A(Regs.BookOnOff) != 0);
            o.SetValue("BOOK_TIME", $"{(short)A(Regs.BookYear):0000}/{(short)A(Regs.BookMonth):00}/{(short)A(Regs.BookDay):00} {(short)A(Regs.BookHour):00}:{(short)A(Regs.BookMinute):00}");
            if (b.Length >= Regs.BlockBCount)
                o.SetValue("CLOCK", $"{(short)B(Regs.ClockYear):0000}/{(short)B(Regs.ClockMonth):00}/{(short)B(Regs.ClockDay):00} {(short)B(Regs.ClockHour):00}:{(short)B(Regs.ClockMinute):00}:{(short)B(Regs.ClockSecond):00}");
            o.SetValue("Success", b.Length >= Regs.BlockBCount); return o;
        }

        private async Task<DeviceParameters> ReadAlarmsAsync()
        {
            var o = new DeviceParameters
            {
                Variables = new ObservableCollection<ParameterBase>
                {
                    new BooleanParameter("HasAlarm", false, "是否有报警", true),
                    new NumberParameter("Count", 0, 32, 0, "报警条数", true),
                    new StringParameter("Alarms", "", "报警明细"),
                    new BooleanParameter("Success", false, "是否读到"),
                }
            };

            if (IsSimulationMode)
            {
                o.SetValue("Success", true);
                return o;
            }

            ushort[] r = await ReadRegistersAsync(Regs.Alarm1, 2, CancellationToken.None);
            if (r.Length < 2) return o;

            var list = CollectAlarms(r[0], r[1]);
            o.SetValue("HasAlarm", list.Count > 0);
            o.SetValue("Count", (double)list.Count);
            o.SetValue("Alarms", string.Join("、", list));
            o.SetValue("Success", true);
            return o;
        }

        private async Task<DeviceParameters> ReadSegmentAsync(DeviceParameters? p)
        {
            var o = new DeviceParameters
            {
                Variables = new ObservableCollection<ParameterBase>
            {
                new NumberParameter("TotalCycle",0,999,0,"此模式的总周期",true), new NumberParameter("TotalSegment",0,100,0,"此模式的总段数",true),
                new NumberParameter("Hour",0,999,0,"本段时长-时",true,"h"), new NumberParameter("Minute",0,59,0,"本段时长-分",true,"min"),
                new NumberParameter("Temp",-40,200,0,"本段温度",true,"℃"), new NumberParameter("Speed",0,2000,0,"本段转速",true,"RPM"),
                new BooleanParameter("Success",false,"是否读到")
            }
            };
            if (IsSimulationMode) { o.SetValue("Success", true); return o; }
            ushort mode = RequiredInteger(p, "Mode", 0, 5), seg = RequiredInteger(p, "Segment", 1, 100); var token = CancellationToken.None;
            var editLock = GetEditWindowLock(); await editLock.WaitAsync(token).ConfigureAwait(false); ushort[] r;
            try { r = await LoadEditWindowAsync(mode, seg, token).ConfigureAwait(false); } finally { editLock.Release(); }
            if (r.Length < 6) return o;
            o.SetValue("TotalCycle", (double)(short)r[0]); o.SetValue("TotalSegment", (double)(short)r[1]); o.SetValue("Hour", (double)(short)r[2]); o.SetValue("Minute", (double)(short)r[3]); o.SetValue("Temp", Tenths(r[4])); o.SetValue("Speed", (double)(short)r[5]); o.SetValue("Success", true); return o;
        }

        private SemaphoreSlim GetEditWindowLock()
        {
            var key = Parameters?.GetValue<string>("DeviceId") ?? DeviceId ?? "default";
            return _editWindowLocks.GetOrAdd(key, _ => new SemaphoreSlim(1, 1));
        }

        private int GetEditWaitMs()
        {
            var value = Parameters.GetNullableValue<double>("编辑等待毫秒") ?? 300;
            return double.IsFinite(value) ? (int)Math.Clamp(value, 120, 5000) : 300;
        }

        // 调用方必须持有编辑窗口锁;低层 IO 仍使用原有的单帧锁。
        private async Task<ushort[]> LoadEditWindowAsync(ushort mode, ushort seg, CancellationToken token)
        {
            if (!await WriteMultipleAsync(Regs.EditMode, new[] { mode, seg }, token).ConfigureAwait(false)) return Array.Empty<ushort>();
            if (!await WriteSingleAsync(Regs.EditFlag, 1, token).ConfigureAwait(false)) return Array.Empty<ushort>();
            await Task.Delay(GetEditWaitMs(), token).ConfigureAwait(false); return await ReadRegistersAsync(Regs.EditTotalCycle, 6, token).ConfigureAwait(false);
        }
        private static double RequiredNumber(DeviceParameters? p, string name, double min, double max)
        { double? v = p?.GetNullableValue<double>(name); if (!v.HasValue || !double.IsFinite(v.Value) || v.Value < min || v.Value > max) throw new ArgumentException($"参数 {name} 必须提供且位于 {min}~{max} 范围内"); return v.Value; }
        private static ushort RequiredInteger(DeviceParameters? p, string name, int min, int max)
        { double v = RequiredNumber(p, name, min, max); if (v != Math.Truncate(v)) throw new ArgumentException($"参数 {name} 必须是整数"); return checked((ushort)v); }
        private static void ValidateDeviceRange(int value, int min, int max, string name)
        { if (min > max || value < min || value > max) throw new ArgumentOutOfRangeException(name, value, $"设备当前允许的 {name} 范围为 {min}~{max}"); }
        private static string DescribeEditMismatch(ushort[] expected, ushort[] actual, bool programMode)
        {
            if (actual.Length != 6) return "未读到完整的编辑窗口"; string[] names = { "总周期", "总段数", "时", "分", "温度(×10)", "转速" }; var d = new List<string>();
            for (int i = programMode ? 0 : 2; i < 6; i++) if (actual[i] != expected[i]) d.Add($"{names[i]} 期望{(short)expected[i]}/回读{(short)actual[i]}"); return string.Join("; ", d);
        }
        private async Task VerifyCurrentFixedSettingsAsync(ushort[] expected, CancellationToken token)
        {
            string mismatch = ""; for (int attempt = 0; attempt < 3; attempt++)
            {
                ushort[] current = await ReadRegistersAsync(Regs.TempSet, 9, token).ConfigureAwait(false);
                if (current.Length != 9) mismatch = "未读到当前设定值";
                else if (current[8] != 0) { _logger.LogWarning($"[恒温振荡培养箱 2024-01-03] 定值参数保存回读一致,但当前模式是{current[8]},不会自动切换模式"); return; }
                else { ushort[] actual = { 0, 0, current[6], current[7], current[0], current[2] }; mismatch = DescribeEditMismatch(expected, actual, false); if (mismatch.Length == 0) return; }
                await Task.Delay(GetEditWaitMs(), token).ConfigureAwait(false);
            }
            throw new InvalidOperationException("编辑窗口回读一致,但定值模式的当前设定值未更新:" + mismatch);
        }

        private async Task<DeviceParameters> SetBookingAsync(DeviceParameters? p)
        {
            if (IsSimulationMode) return Success(true);

            var token = CancellationToken.None;
            ushort enable = (ushort)(int)(p?.GetNullableValue<double>("Enable") ?? 0);

            var time = new ushort[]
            {
                (ushort)(int)(p?.GetNullableValue<double>("Year")   ?? 2026),
                (ushort)(int)(p?.GetNullableValue<double>("Month")  ?? 1),
                (ushort)(int)(p?.GetNullableValue<double>("Day")    ?? 1),
                (ushort)(int)(p?.GetNullableValue<double>("Hour")   ?? 0),
                (ushort)(int)(p?.GetNullableValue<double>("Minute") ?? 0),
            };

            // 时间先写完,再开预约。反过来的话仪器可能拿着上一次的旧时间就开始等,
            // 那一下是真的会在错误的时间启动设备的。
            if (!await WriteMultipleAsync(Regs.BookYear, time, token)) return Success(false);

            bool ok = await WriteSingleAsync(Regs.BookOnOff, enable, token);
            InfoLog($"设置预约:{(enable != 0 ? "开启" : "关闭")} {time[0]}/{time[1]:00}/{time[2]:00} {time[3]:00}:{time[4]:00} → {ok}");
            return Success(ok);
        }

        private async Task<DeviceParameters> SyncClockAsync()
        {
            if (IsSimulationMode) return Success(true);

            var now = DateTime.Now;
            var vals = new ushort[]
            {
                (ushort)now.Year, (ushort)now.Month, (ushort)now.Day,
                (ushort)now.Hour, (ushort)now.Minute, (ushort)now.Second,
            };

            // 手册给的年份范围是 2015~2037,超出去仪器多半直接拒。
            if (now.Year < 2015 || now.Year > 2037)
            {
                ErrorLog($"上位机年份 {now.Year} 超出仪器可接受范围 2015~2037,不下发");
                return Success(false);
            }

            bool ok = await WriteMultipleAsync(Regs.ClockYear, vals, CancellationToken.None);
            InfoLog($"同步系统时间到 {now:yyyy/MM/dd HH:mm:ss} → {ok}");
            return Success(ok);
        }

        // ── 取值与文字 ──

        /// <summary>寄存器值 → 一位小数的实际值。s16 负数按补码。</summary>
        private static double Tenths(ushort raw) => (short)raw / 10.0;

        private static string ModeText(int mode) => mode switch
        {
            0 => "定值模式",
            >= 1 and <= 5 => $"程式模式 {mode}",
            _ => $"未知({mode})",
        };

        private static string RunStateText(int s) => s switch
        {
            0 => "停止",
            1 => "预约等待",
            2 => "正在运行",
            3 => "正在计时",
            4 => "自整定中",
            _ => $"未知({s})",
        };

        private static List<string> CollectAlarms(ushort alarm1, ushort alarm2)
        {
            var list = new List<string>();
            // bit0~bit7 才是故障位;bit8/bit9 是照明/灭菌状态,不是报警。
            for (int i = 0; i < Alarm1Bits.Names.Length; i++)
                if ((alarm1 >> i & 1) != 0) list.Add(Alarm1Bits.Names[i]);
            for (int i = 0; i < Alarm2Bits.Names.Length; i++)
                if ((alarm2 >> i & 1) != 0) list.Add(Alarm2Bits.Names[i]);
            return list;
        }

        private static string DescribeAlarms(ushort alarm1, ushort alarm2)
        {
            var list = CollectAlarms(alarm1, alarm2);
            return list.Count == 0 ? "" : string.Join("、", list);
        }

        /// <summary>模拟模式下造一份看起来合理的读数,方便无仪器时调流程和屏幕。</summary>
        private static void FillSimulated(DeviceParameters o)
        {
            double t = Environment.TickCount64 / 1000.0;

            o.SetValue("PRODUCT_TYPE", (double)Regs.ExpectedProductType);
            o.SetValue("SERIAL_NO", 12345d);
            o.SetValue("TEMP_PV", Math.Round(37.0 + 0.4 * Math.Sin(t / 9.0), 1));
            o.SetValue("TEMP_SET", 37.0);
            o.SetValue("SPEED_PV", Math.Round(200 + 6 * Math.Sin(t / 5.0)));
            o.SetValue("SPEED_SET", 200d);
            o.SetValue("TEMP_LO", -10d);
            o.SetValue("TEMP_HI", 60d);
            o.SetValue("SPEED_LO", 0d);
            o.SetValue("SPEED_HI", 300d);
            o.SetValue("ELAPSED_H", 1d);
            o.SetValue("ELAPSED_M", 23d);
            o.SetValue("SET_H", 8d);
            o.SetValue("SET_M", 0d);
            o.SetValue("MODE", 0d);
            o.SetValue("MODE_TEXT", ModeText(0));
            o.SetValue("RUN_STATE", 3d);
            o.SetValue("RUN_STATE_TEXT", RunStateText(3));
            o.SetValue("RUNNING", true);
            o.SetValue("FUNC_LIGHT", true);
            o.SetValue("FUNC_STERILIZE", true);
            o.SetValue("FUNC_BOOK", true);
            o.SetValue("LIGHT_ON", true);
            o.SetValue("CLOCK", DateTime.Now.ToString("yyyy/MM/dd HH:mm:ss"));
            o.SetValue("Success", true);
        }
    }
}
