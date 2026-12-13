// PeristalticPumpLC_ModbusRTU 的一部分：指令。整个驱动的说明在 PeristalticPumpLC_ModbusRTU.cs 里。
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;

namespace PeristalticPumpLC_ModbusRTU
{
    public partial class PeristalticPumpLC_ModbusRTU
    {
        // ── 命令 ──

        private void InitializeCommands()
        {
            Commands.Add(new DeviceCommand
            {
                Name = "获取所有数据",
                HelpText = "读寄存器 0~23 与 252~254:启停、灌装量/时间、流速、泵头/泵管、模式、方向、全速、回吸、外控输入、校准量、K 值、485 状态。屏幕轮询用的就是它。",
                OutputParameters = new DeviceParameters { Variables = BuildAllOutputs() },
                AsyncAction = AsyncWrapAction("获取所有数据", _ => ReadAllAsync())
            });

            AddWordCommandFixed("启动", "寄存器 0 写 1。按当前模式运行:传输模式一直转,分配模式按灌装量/时间跑一次", Regs.RunStop, 1, () => _simRunning = true);
            AddWordCommandFixed("停止", "寄存器 0 写 0", Regs.RunStop, 0, () => _simRunning = false);

            Commands.Add(new DeviceCommand
            {
                Name = "设置流速",
                HelpText = "流速 mL/min(寄存器 8~9),掉电不存。只在传输模式下可写,分配模式会被拒绝",
                InputParameters = OneInput(new NumberParameter("TargetValue", 0.001, 9999000, 6, "流速", false, "mL/min") { DecimalPlaces = 3 }),
                OutputParameters = VerifiedOutputs("mL/min"),
                AsyncAction = AsyncWrapAction("设置流速", p => SetFlowAsync(p, startAfter: false))
            });

            Commands.Add(new DeviceCommand
            {
                Name = "按流速启动",
                HelpText = "写流速 → 回读比对 → 启动。任一步不过就不启动。只在传输模式下有效",
                InputParameters = OneInput(new NumberParameter("TargetValue", 0.001, 9999000, 6, "流速", false, "mL/min") { DecimalPlaces = 3 }),
                OutputParameters = VerifiedOutputs("mL/min"),
                AsyncAction = AsyncWrapAction("按流速启动", p => SetFlowAsync(p, startAfter: true))
            });

            AddFloatCommand("设置灌装量", "灌装量 mL,0.001mL~9999L(寄存器 1~2),掉电存储。灌装量 = 流速 × 灌装时间",
                Regs.FillVolume, 0.001, 9999000, "mL", v => _simFillVolume = v);
            AddFloatCommand("设置灌装时间", "灌装时间 s,0.1s~9999min(寄存器 5~6),掉电存储",
                Regs.FillTime, 0.1, 599940, "s", v => _simFillTime = v);

            Commands.Add(new DeviceCommand
            {
                Name = "设置运转模式",
                HelpText = "0=传输 1=定量 2=定时 3=定时定量(寄存器 12,写入时加 0x8000),掉电不存",
                InputParameters = OneInput(new NumberParameter("TargetValue", 0, 3, 0, "运转模式", false).WithChoices((0, "传输"), (1, "定量"), (2, "定时"), (3, "定时定量"))),
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction("设置运转模式", async p =>
                {
                    int m = (int)(p?.GetNullableValue<double>("TargetValue") ?? 0);
                    if (m < 0 || m > 3) return Success(false);
                    if (IsSimulationMode) { _simMode = m; return Success(true); }
                    bool ok = await WriteFlaggedVerifiedAsync(Regs.Mode, (ushort)m, readOffset: 0, "运转模式", CancellationToken.None);
                    if (ok) _lastMode = m;
                    return Success(ok);
                })
            });

            Commands.Add(new DeviceCommand
            {
                Name = "设置方向",
                HelpText = "寄存器 13。按手册寄存器表 1=顺时针 0=逆时针(示例段写的相反,以真机为准)",
                InputParameters = OneInput(new NumberParameter("TargetValue", 0, 1, 1, "方向", false).WithChoices((1, "顺时针"), (0, "逆时针"))),
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction("设置方向", async p =>
                {
                    ushort v = (ushort)(int)(p?.GetNullableValue<double>("TargetValue") ?? 1);
                    if (IsSimulationMode) { _simDirection = v; return Success(true); }
                    return Success(await WriteSingleVerifiedAsync(Regs.Direction, v, "方向", CancellationToken.None));
                })
            });

            Commands.Add(new DeviceCommand
            {
                Name = "设置全速",
                HelpText = "0=取消全速,1=全速(寄存器 14)。常用于灌管/排空",
                InputParameters = OneInput(new NumberParameter("TargetValue", 0, 1, 0, "0 取消 / 1 全速", false).WithChoices("0 取消 / 1 全速", "全速")),
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction("设置全速", async p =>
                {
                    ushort v = (ushort)(int)(p?.GetNullableValue<double>("TargetValue") ?? 0);
                    if (IsSimulationMode) { _simFull = v != 0; return Success(true); }
                    return Success(await WriteSingleVerifiedAsync(Regs.FullSpeed, v, "全速", CancellationToken.None));
                })
            });

            AddWordCommand("设置回吸速度", "回吸速度 10~300 rpm(寄存器 15),掉电存储", Regs.BackSpeed, 10, 300, v => _simBackSpeed = v);
            AddWordCommand("设置回吸角度", "回吸角度 0~3600°(寄存器 16),掉电存储", Regs.BackAngle, 0, 3600, v => _simBackAngle = v);

            Commands.Add(new DeviceCommand
            {
                Name = "设置泵头",
                HelpText = "泵头编号 0~15:0 YZ1515x 1 YZ15M 2 313D 3 TX315 4 YZ2515x 5 YZ25M 6 BZ25 7 KZ25 8 DG(6) 9 LP15 10 BZ15 11 YZ25L 12 LP25 13 YZ35 14 KZ50 15 DG(10)。写入时加 0x8000,掉电存储",
                InputParameters = OneInput(new NumberParameter("TargetValue", 0, 15, 12, "泵头", false).WithChoices("0 YZ1515x / 1 YZ15M / 2 313D / 3 TX315 / 4 YZ2515x / 5 YZ25M / 6 BZ25 / 7 KZ25 / 8 DG(6) / 9 LP15 / 10 BZ15 / 11 YZ25L / 12 LP25 / 13 YZ35 / 14 KZ50 / 15 DG(10)")),
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction("设置泵头", async p =>
                {
                    int v = (int)(p?.GetNullableValue<double>("TargetValue") ?? 0);
                    if (v < 0 || v > 15) return Success(false);
                    if (IsSimulationMode) { _simHead = v; return Success(true); }
                    return Success(await WriteFlaggedVerifiedAsync(Regs.Head, (ushort)v, Regs.HeadReadOffset, "泵头", CancellationToken.None));
                })
            });

            Commands.Add(new DeviceCommand
            {
                Name = "设置泵管",
                HelpText = "泵管编号(对应所选泵头的泵管列表,从 0 起,见手册图一)。写入时加 0x8000,掉电存储",
                InputParameters = OneInput(new NumberParameter("TargetValue", 0, 99, 0, "泵管编号", false)),
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction("设置泵管", async p =>
                {
                    int v = (int)(p?.GetNullableValue<double>("TargetValue") ?? 0);
                    if (v < 0 || v > 99) return Success(false);
                    if (IsSimulationMode) { _simTube = v; return Success(true); }
                    return Success(await WriteFlaggedVerifiedAsync(Regs.Tube, (ushort)v, Regs.HeadReadOffset, "泵管", CancellationToken.None));
                })
            });

            AddFloatCommand("设置校准液量", "校准用的目标液量 mL(寄存器 20~21),掉电不存。流程:写校准液量 → 让泵跑一次 → 量出实际液量 → 写实测液量",
                Regs.CalVolume, 0.001, 9999000, "mL", v => _simCal = v);

            Commands.Add(new DeviceCommand
            {
                Name = "设置实测液量",
                HelpText = "校准第二步:写入实际量得的液量 mL(寄存器 22~23),泵据此更新流速系数 K = 实测/校准 × 原 K",
                InputParameters = OneInput(new NumberParameter("TargetValue", 0.001, 9999000, 7, "实测液量", false, "mL") { DecimalPlaces = 3 }),
                OutputParameters = VerifiedOutputs("mL"),
                AsyncAction = AsyncWrapAction("设置实测液量", async p =>
                {
                    var o = VerifiedOutputs("mL");
                    double v = p?.GetNullableValue<double>("TargetValue") ?? double.NaN;
                    if (double.IsNaN(v) || v <= 0) { o.SetValue("Message", "实测液量必须大于 0"); return o; }
                    if (IsSimulationMode)
                    {
                        _simK = _simK * v / Math.Max(_simCal, 1e-6); _simActual = v;
                        o.SetValue("Success", true); o.SetValue("Verified", true); o.SetValue("ReadBack", v);
                        o.SetValue("Message", $"模拟模式:K 更新为 {_simK:F3}");
                        return o;
                    }
                    var token = CancellationToken.None;
                    if (!await EnsureRs485Async(token)) { o.SetValue("Message", "485 未使能,未写入"); return o; }
                    var (ok, verified, back) = await WriteFloatVerifiedAsync(Regs.CalActual, (float)v, "实测液量", token);
                    // 校准会改 K,把新 K 读出来写进日志,方便对账
                    var k = await ReadHoldingAsync(Regs.KValue, 2, token);
                    string kText = k.Length == 2 ? $"{F(k, 0):F3}" : "读不到";
                    o.SetValue("Success", ok && verified); o.SetValue("Verified", verified); o.SetValue("ReadBack", Math.Round(back, 3));
                    o.SetValue("Message", ok && verified ? $"实测液量 {v:F3} mL 已写入,校准后 K = {kText}" : NotTakenMessage("实测液量", v, back, ok));
                    InfoLog($"校准:实测液量 {v:F3} mL → {ok && verified},K = {kText}");
                    return o;
                })
            });

            AddWordCommandFixed("启用485控制", "寄存器 254 写 3。连接时驱动已自动写过;泵断电重启后需要再写", Regs.Rs485, Regs.Rs485On, () => _simRs485 = true);
            AddWordCommandFixed("禁用485控制", "寄存器 254 写 0,之后泵只听面板与外控,本软件的写命令全部无效", Regs.Rs485, Regs.Rs485Off, () => _simRs485 = false);
        }

        private static DeviceParameters OneInput(ParameterBase p) => new()
        {
            Variables = new ObservableCollection<ParameterBase> { p }
        };

        private static DeviceParameters SuccessOnly() => new()
        {
            Variables = new ObservableCollection<ParameterBase>
            {
                new BooleanParameter("Success", false, "是否下发成功", true)
            }
        };

        private static DeviceParameters Success(bool ok)
        {
            var o = SuccessOnly();
            o.SetValue("Success", ok);
            return o;
        }

        private static DeviceParameters VerifiedOutputs(string unit) => new()
        {
            Variables = new ObservableCollection<ParameterBase>
            {
                new BooleanParameter("Success", false, "是否成功", true),
                new BooleanParameter("Verified", false, "回读是否与设定一致", true),
                new NumberParameter("ReadBack", -1e9, 1e9, 0, "回读值", true, unit),
                new StringParameter("Message", "", "说明"),
            }
        };

        /// <summary>固定值的单寄存器命令(启动/停止/485 开关)。写前先保证 485 使能(写 254 自己除外)。</summary>
        private void AddWordCommandFixed(string name, string help, ushort reg, ushort value, Action simApply)
        {
            Commands.Add(new DeviceCommand
            {
                Name = name,
                HelpText = help,
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction(name, async _ =>
                {
                    if (IsSimulationMode) { simApply(); return Success(true); }
                    var token = CancellationToken.None;
                    if (reg != Regs.Rs485 && !await EnsureRs485Async(token)) return Success(false);
                    bool ok = await WriteSingleAsync(reg, value, token);
                    // 485 禁能写完就读不到"3"了,回读没意义;其它都回读确认
                    if (ok && reg != Regs.Rs485)
                    {
                        var r = await ReadHoldingAsync(reg, 1, token);
                        ok = r.Length == 1 && r[0] == value;
                        if (!ok) _logger.LogWarning($"{Tag} {name} 写入后回读不一致,泵可能未使能 485 或处于校准状态");
                    }
                    return Success(ok);
                })
            });
        }

        /// <summary>整数型单寄存器设定命令,带范围与回读。</summary>
        private void AddWordCommand(string name, string help, ushort reg, int min, int max, Action<double> simApply)
        {
            Commands.Add(new DeviceCommand
            {
                Name = name,
                HelpText = help,
                InputParameters = OneInput(new NumberParameter("TargetValue", min, max, min, help, false)),
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction(name, async p =>
                {
                    int v = (int)Math.Round(p?.GetNullableValue<double>("TargetValue") ?? min);
                    if (v < min || v > max) return Success(false);
                    if (IsSimulationMode) { simApply(v); return Success(true); }
                    return Success(await WriteSingleVerifiedAsync(reg, (ushort)v, name, CancellationToken.None));
                })
            });
        }

        /// <summary>float 类设定命令:写两个寄存器并回读比对。</summary>
        private void AddFloatCommand(string name, string help, ushort start, double min, double max, string unit, Action<double> simApply)
        {
            Commands.Add(new DeviceCommand
            {
                Name = name,
                HelpText = help,
                InputParameters = OneInput(new NumberParameter("TargetValue", min, max, min, help, false, unit) { DecimalPlaces = 3 }),
                OutputParameters = VerifiedOutputs(unit),
                AsyncAction = AsyncWrapAction(name, async p =>
                {
                    var o = VerifiedOutputs(unit);
                    double v = p?.GetNullableValue<double>("TargetValue") ?? double.NaN;
                    if (double.IsNaN(v) || v < min || v > max)
                    {
                        o.SetValue("Message", $"{name}:{v} 超出 {min}~{max}");
                        return o;
                    }
                    if (IsSimulationMode)
                    {
                        simApply(v);
                        o.SetValue("Success", true); o.SetValue("Verified", true); o.SetValue("ReadBack", v);
                        return o;
                    }
                    var token = CancellationToken.None;
                    if (!await EnsureRs485Async(token)) { o.SetValue("Message", "485 未使能,未写入"); return o; }
                    var (ok, verified, back) = await WriteFloatVerifiedAsync(start, (float)v, name, token);
                    o.SetValue("Success", ok && verified);
                    o.SetValue("Verified", verified);
                    o.SetValue("ReadBack", Math.Round(back, 3));
                    o.SetValue("Message", ok && verified ? $"{name} = {v:G6} {unit} 已写入" : NotTakenMessage(name, v, back, ok));
                    return o;
                })
            });
        }

        private async Task<DeviceParameters> SetFlowAsync(DeviceParameters? p, bool startAfter)
        {
            var o = VerifiedOutputs("mL/min");
            double v = p?.GetNullableValue<double>("TargetValue") ?? double.NaN;
            if (double.IsNaN(v) || v <= 0)
            {
                o.SetValue("Message", "流速必须大于 0");
                return o;
            }

            if (IsSimulationMode)
            {
                if (_simMode != 0) { o.SetValue("Message", $"当前是{Regs.ModeName(_simMode)},分配模式不能设置流速"); return o; }
                _simFlow = v;
                if (startAfter) _simRunning = true;
                o.SetValue("Success", true); o.SetValue("Verified", true); o.SetValue("ReadBack", v);
                o.SetValue("Message", startAfter ? $"模拟模式:已按 {v:G6} mL/min 启动" : $"模拟模式:流速 = {v:G6}");
                return o;
            }

            var token = CancellationToken.None;

            // 手册:分配模式不能设置流速。先看一眼当前模式,别把值发下去让泵默默吞掉。
            var m = await ReadHoldingAsync(Regs.Mode, 1, token);
            if (m.Length == 1) _lastMode = m[0];
            if (_lastMode != 0)
            {
                o.SetValue("Message", $"当前是{Regs.ModeName(_lastMode)},分配模式不能设置流速;请先把运转模式切到传输模式");
                return o;
            }

            if (!await EnsureRs485Async(token)) { o.SetValue("Message", "485 未使能,未写入"); return o; }

            var (ok, verified, back) = await WriteFloatVerifiedAsync(Regs.Flow, (float)v, "流速", token);
            o.SetValue("Verified", verified);
            o.SetValue("ReadBack", Math.Round(back, 3));

            if (!(ok && verified))
            {
                o.SetValue("Message", NotTakenMessage("流速", v, back, ok) + (startAfter ? " 已放弃启动。" : ""));
                return o;
            }

            if (!startAfter)
            {
                o.SetValue("Success", true);
                o.SetValue("Message", $"流速 = {v:G6} mL/min 已写入(回读 {back:G6})");
                return o;
            }

            bool started = await WriteSingleAsync(Regs.RunStop, 1, token);
            o.SetValue("Success", started);
            o.SetValue("Message", started ? $"已按 {v:G6} mL/min 启动(回读 {back:G6},比对通过)" : "流速已写入,但启动写入失败");
            InfoLog($"按流速启动 {v:G6} mL/min → {started}");
            return o;
        }

        private static string NotTakenMessage(string what, double set, double back, bool echoOk)
        {
            if (!echoOk) return $"{what} 写入无应答或被拒";
            return $"{what} 回读比对不通过:设定 {set:G6},回读 {back:G6}。泵可能未使能 485、正在校准,或值超出泵允许范围";
        }
    }
}
