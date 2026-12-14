// ClimateChamber_ModbusRTU 的一部分：读写和取值。整个驱动的说明在 ClimateChamber_ModbusRTU.cs 里。
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;

namespace ClimateChamber_ModbusRTU
{
    public partial class ClimateChamber_ModbusRTU
    {
        // ── 读 ──

        private static ObservableCollection<ParameterBase> BuildAllOutputs() => new()
        {
            new NumberParameter("TEMP_PV", -100, 300, 0, "箱内温度测量值", true, "℃"),
            new NumberParameter("TEMP_SET", -100, 300, 0, "温度设定值", true, "℃"),
            new NumberParameter("SPEED_PV", 0, 65535, 0, "转速测量值", true, "RPM"),
            new NumberParameter("SPEED_SET", 0, 65535, 0, "转速设定值", true, "RPM"),

            new BooleanParameter("RUNNING", false, "设备是否运行", true).WithLabels("运行中", "已停止"),
            new BooleanParameter("MOTOR_RUN", false, "电机是否运行", true),
            new BooleanParameter("BUZZER_CLEAR", false, "蜂鸣器清除状态", true),
            new BooleanParameter("SUNLIGHT", false, "太阳光输出是否打开", true),
            new BooleanParameter("STRIP", false, "剥离输出是否打开", true),

            new BooleanParameter("TUNE_TEMP", false, "温度 PID 是否正在自整定", true),
            new BooleanParameter("TUNE_HUMI", false, "湿度 PID 是否正在自整定", true),
            new BooleanParameter("TUNE_CO2", false, "CO2 PID 是否正在自整定", true),

            new BooleanParameter("TIMER_START_EN", false, "定时启动使能", true),
            new BooleanParameter("TIMER_STOP_EN", false, "定时停止使能", true),

            new BooleanParameter("IO_DEBUG", false, "IO 调试总使能是否打开", true),
            new BooleanParameter("REMAIN_DEBUG", false, "剩余时间调试开关是否打开", true),

            new BooleanParameter("MEASURE_OK", false, "测量值那一块是否读到", true),
            new BooleanParameter("STATUS_OK", false, "状态那一块是否读到", true),
            new BooleanParameter("Success", false, "是否取到有效数据", true),
        };

        private async Task<DeviceParameters> ReadAllAsync()
        {
            var o = new DeviceParameters { Variables = BuildAllOutputs() };

            if (IsSimulationMode)
            {
                FillSimulated(o);
                return o;
            }

            var token = CancellationToken.None;

            // ── 测量值 ──────────────────────────────────────────
            bool measureOk = false;
            try
            {
                var m = await ReadAdaptiveAsync(
                    Regs.MeasureWideStart, Regs.MeasureWideCount, Regs.MeasureChunks,
                    _measureProbe, "测量值", useMeasureFunction: true, token);

                if (m.TryGetValue(Regs.TempPv, out var tp)) { o.SetValue("TEMP_PV", Scale(tp, TempDecimals)); measureOk = true; }
                if (m.TryGetValue(Regs.TempSet, out var ts)) o.SetValue("TEMP_SET", Scale(ts, TempDecimals));
                if (m.TryGetValue(Regs.SpeedPv, out var sp)) o.SetValue("SPEED_PV", Scale(sp, SpeedDecimals));
                if (m.TryGetValue(Regs.SpeedSet, out var ss)) o.SetValue("SPEED_SET", Scale(ss, SpeedDecimals));
            }
            catch (Exception ex)
            {
                _logger.LogWarning($"[人工气候箱] 读测量值失败:{ex.Message}");
            }

            // ── 状态位 ──────────────────────────────────────────
            bool statusOk = false;
            try
            {
                var s = await ReadAdaptiveAsync(
                    Regs.StatusWideStart, Regs.StatusWideCount, Regs.StatusChunks,
                    _statusProbe, "状态", useMeasureFunction: false, token);

                void Flag(string key, ushort reg)
                {
                    if (s.TryGetValue(reg, out var v)) o.SetValue(key, v != 0);
                }

                Flag("RUNNING", Regs.RunState);
                Flag("BUZZER_CLEAR", Regs.BuzzerClear);
                Flag("MOTOR_RUN", Regs.MotorRun);
                Flag("TUNE_TEMP", Regs.TempAutoTune);
                Flag("TUNE_HUMI", Regs.HumiAutoTune);
                Flag("SUNLIGHT", Regs.Sunlight);
                Flag("STRIP", Regs.Strip);
                Flag("TUNE_CO2", Regs.Co2AutoTune);
                Flag("TIMER_START_EN", Regs.TimerStartEn);
                Flag("TIMER_STOP_EN", Regs.TimerStopEn);
                Flag("REMAIN_DEBUG", Regs.RemainDebugSw);
                Flag("IO_DEBUG", Regs.IoDebugEnable);

                statusOk = s.Count > 0;
            }
            catch (Exception ex)
            {
                _logger.LogWarning($"[人工气候箱] 读状态失败:{ex.Message}");
            }

            o.SetValue("MEASURE_OK", measureOk);
            o.SetValue("STATUS_OK", statusOk);
            // 两块里有一块读到就算这一轮有效 —— 屏幕上能显示一半总比整屏 "--" 强。
            o.SetValue("Success", measureOk || statusOk);
            return o;
        }

        /// <summary>
        /// "先赌整段、失败就分段"的读取。结论记在 probe 里,只探测一次。
        /// 返回 地址 → 寄存器值 的字典,读不到的地址不进字典(调用方用 TryGetValue)。
        /// </summary>
        private async Task<Dictionary<ushort, ushort>> ReadAdaptiveAsync(
            ushort wideStart, ushort wideCount, (ushort Start, ushort Count)[] chunks,
            WideProbe probe, string what, bool useMeasureFunction, CancellationToken token)
        {
            var map = new Dictionary<ushort, ushort>();

            if (probe.Ok != false)
            {
                try
                {
                    ushort[] all = useMeasureFunction
                        ? await ReadMeasureAsync(wideStart, wideCount, token)
                        : await ReadHoldingAsync(wideStart, wideCount, token);

                    if (all.Length == wideCount)
                    {
                        if (probe.Ok == null)
                        {
                            _logger.LogInformation($"[人工气候箱] {what}区可以一次读完(0x{wideStart:X4}+{wideCount}),之后按这个来");
                            probe.Ok = true;
                        }
                        for (int i = 0; i < wideCount; i++) map[(ushort)(wideStart + i)] = all[i];
                        return map;
                    }
                }
                catch (Exception ex)
                {
                    _logger.LogWarning($"[人工气候箱] {what}区整段读失败({ex.Message}),改成分段读");
                }

                if (probe.Ok == null)
                {
                    _logger.LogInformation(
                        $"[人工气候箱] {what}区不能整段读(中间有仪器上不存在的地址),之后一律分段,不再重试整段");
                    probe.Ok = false;
                }
            }

            foreach (var (start, count) in chunks)
            {
                try
                {
                    ushort[] part = useMeasureFunction
                        ? await ReadMeasureAsync(start, count, token)
                        : await ReadHoldingAsync(start, count, token);

                    for (int i = 0; i < part.Length && i < count; i++)
                        map[(ushort)(start + i)] = part[i];
                }
                catch (Exception ex)
                {
                    // 一小段失败不拖垮其它段。哪一段坏了日志里看得到。
                    _logger.LogWarning($"[人工气候箱] {what}区 0x{start:X4}+{count} 读失败:{ex.Message}");
                }
            }
            return map;
        }

        private async Task<DeviceParameters> ReadClockAsync()
        {
            var o = new DeviceParameters
            {
                Variables = new ObservableCollection<ParameterBase>
                {
                    new StringParameter("Clock", "", "仪器当前时间"),
                    new BooleanParameter("Success", false, "是否读到"),
                }
            };

            if (IsSimulationMode)
            {
                o.SetValue("Clock", DateTime.Now.ToString("yyyy/MM/dd HH:mm:ss"));
                o.SetValue("Success", true);
                return o;
            }

            ushort[] r = await ReadHoldingAsync(Regs.ClockYear, Regs.TimeFieldCount, CancellationToken.None);
            if (r.Length < Regs.TimeFieldCount) return o;

            // 顺序:年 月 日 星期 时 分 秒
            o.SetValue("Clock", $"{r[0]:0000}/{r[1]:00}/{r[2]:00} 周{r[3]} {r[4]:00}:{r[5]:00}:{r[6]:00}");
            o.SetValue("Success", true);
            return o;
        }

        private async Task<DeviceParameters> ReadSegmentAsync(DeviceParameters? p)
        {
            var o = new DeviceParameters
            {
                Variables = new ObservableCollection<ParameterBase>
                {
                    new NumberParameter("Temp", -100, 300, 0, "设定温度", true, "℃"),
                    new NumberParameter("Time", 0, 65535, 0, "设定时间", true),
                    new NumberParameter("Speed", 0, 65535, 0, "设定转速", true, "RPM"),
                    new NumberParameter("BaseAddress", 0, 65535, 0, "本段基址", true),
                    new BooleanParameter("Success", false, "是否读到"),
                }
            };

            int seg = (int)(p?.GetNullableValue<double>("Segment") ?? 0);
            ushort a = SegmentBase(seg);
            o.SetValue("BaseAddress", (double)a);

            if (IsSimulationMode) { o.SetValue("Success", true); return o; }

            var token = CancellationToken.None;

            // 三个地址不连续(+0 / +9 / +10),而且中间那段文档没说存不存在,
            // 所以老老实实分三次读,不去赌一次读 11 个。
            var t = await ReadHoldingAsync(a, 1, token);
            var tm = await ReadHoldingAsync((ushort)(a + 9), 1, token);
            var sp = await ReadHoldingAsync((ushort)(a + 10), 1, token);

            if (t.Length == 0 || tm.Length == 0 || sp.Length == 0)
            {
                _logger.LogWarning(
                    $"[人工气候箱] 读程序段 {seg} 失败(基址 {a})。如果每一段都读不到," +
                    "多半是「程序段基址」这个参数的进制猜错了 —— 试试把它从 2000 改成 8192(=0x2000)");
                return o;
            }

            o.SetValue("Temp", Scale(t[0], TempDecimals));
            o.SetValue("Time", (double)tm[0]);
            o.SetValue("Speed", Scale(sp[0], SpeedDecimals));
            o.SetValue("Success", true);
            return o;
        }

        private async Task<DeviceParameters> SetLedAsync(DeviceParameters? p)
        {
            if (IsSimulationMode) return Success(true);

            int ch = (int)(p?.GetNullableValue<double>("Channel") ?? 1);
            ushort v = (ushort)(int)(p?.GetNullableValue<double>("Value") ?? 0);

            ushort reg = ch switch
            {
                1 => Regs.LedLight1,
                2 => Regs.LedLight2,
                3 => Regs.LedLight3,
                4 => Regs.LedUv,
                _ => Regs.LedLight1,
            };

            bool ok = await WriteSingleAsync(reg, v, CancellationToken.None);
            InfoLog($"设置 LED 通道 {ch}(0x{reg:X4}) = {v} → {ok}" +
                    (ch is 1 or 2 or 3 ? ";按文档,另外两路 light 会被仪器一并清零" : ""));
            return Success(ok);
        }

        // ── 参数与标度 ──

        private int TempDecimals => GetIntParam("温度小数位", 1, 0, 3);
        private int SpeedDecimals => GetIntParam("转速小数位", 0, 0, 3);

        private int GetIntParam(string name, int fallback, int min, int max)
        {
            try
            {
                int v = (int)Parameters.GetValue<double>(name);
                return v < min || v > max ? fallback : v;
            }
            catch { return fallback; }
        }

        /// <summary>段号 → 该段的基址。段 0 = 定值模式。</summary>
        private ushort SegmentBase(int segment)
        {
            int b = GetIntParam("程序段基址", 2000, 0, 65535);
            int step = GetIntParam("程序段步长", 20, 1, 4096);
            int addr = b + Math.Clamp(segment, 0, 60) * step;
            // 越界就夹住,而不是让它绕回去写到某个不相干的寄存器上。
            return (ushort)Math.Clamp(addr, 0, 65535);
        }

        /// <summary>寄存器值 → 实际值。s16 负数按补码。</summary>
        private static double Scale(ushort raw, int decimals)
            => (short)raw / Math.Pow(10, decimals);

        /// <summary>实际值 → 寄存器值。</summary>
        private static ushort Unscale(double value, int decimals)
            => unchecked((ushort)(short)Math.Round(value * Math.Pow(10, decimals), MidpointRounding.AwayFromZero));

        private static void FillSimulated(DeviceParameters o)
        {
            double t = Environment.TickCount64 / 1000.0;
            o.SetValue("TEMP_PV", Math.Round(25.0 + 0.6 * Math.Sin(t / 8.0), 1));
            o.SetValue("TEMP_SET", 25.0);
            o.SetValue("SPEED_PV", Math.Round(120 + 4 * Math.Sin(t / 5.0)));
            o.SetValue("SPEED_SET", 120d);
            o.SetValue("RUNNING", true);
            o.SetValue("MOTOR_RUN", true);
            o.SetValue("SUNLIGHT", true);
            o.SetValue("TIMER_START_EN", true);
            o.SetValue("MEASURE_OK", true);
            o.SetValue("STATUS_OK", true);
            o.SetValue("Success", true);
        }
    }
}
