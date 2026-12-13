// PeristalticPumpSN100CQ_ModbusRTU 的一部分：指令。整个驱动的说明在 PeristalticPumpSN100CQ_ModbusRTU.cs 里。
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;

namespace PeristalticPumpSN100CQ_ModbusRTU
{
    public partial class PeristalticPumpSN100CQ_ModbusRTU
    {
        // ── 命令 ──

        private void InitializeCommands()
        {
            Commands.Add(new DeviceCommand
            {
                Name = "获取所有数据",
                HelpText = "读线圈(启停/全速)、输入寄存器(实际转速)与保持寄存器 1~11(方向、转速设定、量程、地址、波特率)。屏幕轮询用的就是它。",
                OutputParameters = new DeviceParameters { Variables = BuildAllOutputs() },
                AsyncAction = AsyncWrapAction("获取所有数据", _ => ReadAllAsync())
            });

            AddCoilCommand("启动", "线圈 0 写 FF00,泵按当前设定转速与方向运行", Regs.CoilRun, true);
            AddCoilCommand("停止", "线圈 0 写 0000", Regs.CoilRun, false);

            Commands.Add(new DeviceCommand
            {
                Name = "设置全速",
                HelpText = "0=取消全速,1=全速(线圈 1)。全速时泵按手控最大转速跑,常用于灌管/排空",
                InputParameters = OneInput(new NumberParameter("TargetValue", 0, 1, 0, "0 取消 / 1 全速", false).WithChoices("0 取消 / 1 全速", "全速")),
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction("设置全速", async p =>
                {
                    bool on = (p?.GetNullableValue<double>("TargetValue") ?? 0) >= 0.5;
                    if (IsSimulationMode) { _simFull = on; return Success(true); }
                    return Success(await WriteCoilAsync(Regs.CoilFullSpeed, on, CancellationToken.None));
                })
            });

            Commands.Add(new DeviceCommand
            {
                Name = "设置方向",
                HelpText = "0=逆时针,1=顺时针(保持寄存器 1)",
                InputParameters = OneInput(new NumberParameter("TargetValue", 0, 1, 1, "0 逆时针 / 1 顺时针", false).WithChoices("0 逆时针 / 1 顺时针", "方向")),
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
                Name = "设置转速",
                HelpText = "设定转速 0.1~手控最大转速(rpm),写保持寄存器 8~9 并回读比对",
                InputParameters = OneInput(new NumberParameter("TargetValue", 0.1, AbsMaxSpeed, 60, "转速设定", false, "rpm") { DecimalPlaces = 1 }),
                OutputParameters = VerifiedOutputs(),
                AsyncAction = AsyncWrapAction("设置转速", p => SetSpeedAsync(p, startAfter: false))
            });

            Commands.Add(new DeviceCommand
            {
                Name = "按转速启动",
                HelpText = "写转速 → 回读比对 → 启动。任一步不过就不启动,避免泵按旧转速跑起来",
                InputParameters = OneInput(new NumberParameter("TargetValue", 0.1, AbsMaxSpeed, 60, "转速设定", false, "rpm") { DecimalPlaces = 1 }),
                OutputParameters = VerifiedOutputs(),
                AsyncAction = AsyncWrapAction("按转速启动", p => SetSpeedAsync(p, startAfter: true))
            });

            AddFloatCommand("设置手控最大转速", "手控最大转速 2~150 rpm(保持寄存器 2~3)。它同时是设定转速与模拟上限的上限",
                Regs.MaxSpeed, 2, AbsMaxSpeed, (v) => _simMaxSpeed = v);
            AddFloatCommand("设置模拟速度上限", "外控模拟量对应的转速上限,2~手控最大转速(保持寄存器 4~5)",
                Regs.AnalogHi, 2, AbsMaxSpeed, (v) => _simAnalogHi = v);
            AddFloatCommand("设置模拟速度下限", "外控模拟量对应的转速下限,0.1~模拟上限,默认 0(保持寄存器 6~7)",
                Regs.AnalogLo, 0, AbsMaxSpeed, (v) => _simAnalogLo = v);

            Commands.Add(new DeviceCommand
            {
                Name = "设置本机地址",
                HelpText = "改泵的 485 地址 1~255,掉电保存。写成功后泵立刻用新地址应答,本设备的「Modbus站号」参数要同步改,否则下一条命令就超时",
                InputParameters = OneInput(new NumberParameter("TargetValue", 1, 255, 1, "新地址", false)),
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction("设置本机地址", async p =>
                {
                    ushort v = (ushort)(int)(p?.GetNullableValue<double>("TargetValue") ?? 1);
                    if (IsSimulationMode) return Success(true);
                    // 不回读:写完泵就换地址了,用旧站号读不到。回显对上即算成功。
                    bool ok = await WriteSingleAsync(Regs.Address, v, CancellationToken.None);
                    if (ok) _logger.LogWarning($"{Tag} 本机地址已改为 {v},请把设备参数「Modbus站号」改成 {v} 后重新连接");
                    return Success(ok);
                })
            });

            Commands.Add(new DeviceCommand
            {
                Name = "设置波特率",
                HelpText = "0=2400 1=4800 2=9600 3=19200 4=38400,掉电保存。写成功后本设备的「波特率」参数要同步改并重新连接",
                InputParameters = OneInput(new NumberParameter("TargetValue", 0, 4, 2, "波特率", false).WithChoices((0, "2400"), (1, "4800"), (2, "9600"), (3, "19200"), (4, "38400"))),
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction("设置波特率", async p =>
                {
                    ushort v = (ushort)(int)(p?.GetNullableValue<double>("TargetValue") ?? 2);
                    if (IsSimulationMode) return Success(true);
                    bool ok = await WriteSingleAsync(Regs.Baud, v, CancellationToken.None);
                    if (ok) _logger.LogWarning($"{Tag} 波特率已改为 {Regs.BaudText(v)},请把设备参数「波特率」改成 {Regs.BaudText(v)} 后重新连接");
                    return Success(ok);
                })
            });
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

        private static DeviceParameters VerifiedOutputs() => new()
        {
            Variables = new ObservableCollection<ParameterBase>
            {
                new BooleanParameter("Success", false, "是否成功", true),
                new BooleanParameter("Verified", false, "回读是否与设定一致", true),
                new NumberParameter("ReadBack", 0, 1000, 0, "回读值", true, "rpm"),
                new StringParameter("Message", "", "说明"),
            }
        };

        /// <summary>线圈开关命令(启动/停止)。写完回读线圈确认。</summary>
        private void AddCoilCommand(string name, string help, ushort coil, bool on)
        {
            Commands.Add(new DeviceCommand
            {
                Name = name,
                HelpText = help,
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction(name, async _ =>
                {
                    if (IsSimulationMode) { _simRunning = on; return Success(true); }
                    return Success(await WriteCoilAsync(coil, on, CancellationToken.None));
                })
            });
        }

        /// <summary>float 类设定命令:写两个寄存器并回读比对。</summary>
        private void AddFloatCommand(string name, string help, ushort start, double min, double max, Action<double> simApply)
        {
            Commands.Add(new DeviceCommand
            {
                Name = name,
                HelpText = help,
                InputParameters = OneInput(new NumberParameter("TargetValue", min, max, min, help, false, "rpm") { DecimalPlaces = 1 }),
                OutputParameters = VerifiedOutputs(),
                AsyncAction = AsyncWrapAction(name, async p =>
                {
                    var o = VerifiedOutputs();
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
                    var (ok, verified, back) = await WriteFloatVerifiedAsync(start, (float)v, name, CancellationToken.None);
                    o.SetValue("Success", ok && verified);
                    o.SetValue("Verified", verified);
                    o.SetValue("ReadBack", Math.Round(back, 2));
                    o.SetValue("Message", ok && verified ? $"{name} = {v:F1} rpm 已写入" : NotTakenMessage(name, v, back, ok));
                    return o;
                })
            });
        }

        private async Task<DeviceParameters> SetSpeedAsync(DeviceParameters? p, bool startAfter)
        {
            var o = VerifiedOutputs();
            double v = p?.GetNullableValue<double>("TargetValue") ?? double.NaN;

            // 上限按泵自己报的手控最大转速,不按手册的 150:泵被人设成 100 时,120 发下去泵不会认。
            double max = _lastMaxSpeed > 0 ? _lastMaxSpeed : AbsMaxSpeed;
            if (double.IsNaN(v) || v < 0.1 || v > max + 1e-6)
            {
                o.SetValue("Message", $"转速 {v} 超出 0.1~{max:F1} rpm(上限为泵当前的手控最大转速)");
                return o;
            }

            if (IsSimulationMode)
            {
                _simSpeedSet = v;
                if (startAfter) _simRunning = true;
                o.SetValue("Success", true); o.SetValue("Verified", true); o.SetValue("ReadBack", v);
                o.SetValue("Message", startAfter ? $"模拟模式:已按 {v:F1} rpm 启动" : $"模拟模式:转速 = {v:F1} rpm");
                return o;
            }

            var token = CancellationToken.None;
            var (ok, verified, back) = await WriteFloatVerifiedAsync(Regs.SpeedSet, (float)v, "设定转速", token);
            o.SetValue("Verified", verified);
            o.SetValue("ReadBack", Math.Round(back, 2));

            if (!(ok && verified))
            {
                o.SetValue("Message", NotTakenMessage("设定转速", v, back, ok) + (startAfter ? " 已放弃启动。" : ""));
                return o;
            }

            if (!startAfter)
            {
                o.SetValue("Success", true);
                o.SetValue("Message", $"转速 = {v:F1} rpm 已写入(回读 {back:F1})");
                return o;
            }

            bool started = await WriteCoilAsync(Regs.CoilRun, true, token);
            o.SetValue("Success", started);
            o.SetValue("Message", started ? $"已按 {v:F1} rpm 启动(回读 {back:F1},比对通过)" : "转速已写入,但启动线圈写入失败");
            InfoLog($"按转速启动 {v:F1} rpm → {started}");
            return o;
        }

        private string NotTakenMessage(string what, double set, double back, bool echoOk)
        {
            if (!echoOk) return $"{what} 写入无应答或被拒";
            // 回显对了、回读没变:这台泵最典型的"看起来成功了"。
            return $"{what} 回读比对不通过:设定 {set:F1},回读 {back:F1}。泵大概不在 485 控制方式(拨码 Bit1~3 应全 OFF),或值超出泵允许范围";
        }
    }
}
