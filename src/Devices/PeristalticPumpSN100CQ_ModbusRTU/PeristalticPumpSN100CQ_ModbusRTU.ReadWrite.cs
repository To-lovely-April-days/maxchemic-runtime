// PeristalticPumpSN100CQ_ModbusRTU 的一部分：读写和取值。整个驱动的说明在 PeristalticPumpSN100CQ_ModbusRTU.cs 里。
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
        // ── 读 ──

        private static ObservableCollection<ParameterBase> BuildAllOutputs() => new()
        {
            new BooleanParameter("RUNNING", false, "是否运行(线圈 0)", true).WithLabels("运行中", "已停止"),
            new BooleanParameter("FULL_SPEED", false, "是否全速(线圈 1)", true),
            new NumberParameter("SPEED_PV",  0, 1000, 0, "实际转速", true, "rpm"),
            new NumberParameter("SPEED_SET", 0, 1000, 0, "设定转速", true, "rpm"),
            new NumberParameter("DIRECTION", 0, 1, 1, "方向 0 逆时针 / 1 顺时针", true) { Label = "方向" }.WithChoices((0, "逆时针"), (1, "顺时针")),
            new StringParameter("DIRECTION_TEXT", "", "方向文字"),
            new NumberParameter("MAX_SPEED", 0, 1000, 150, "手控最大转速", true, "rpm"),
            new NumberParameter("ANALOG_HI", 0, 1000, 0, "模拟速度上限", true, "rpm"),
            new NumberParameter("ANALOG_LO", 0, 1000, 0, "模拟速度下限", true, "rpm"),
            new NumberParameter("ADDRESS",   0, 255, 1, "本机地址", true),
            new NumberParameter("BAUD_CODE", 0, 4, 2, "波特率代号", true),
            new StringParameter("BAUD_TEXT", "", "波特率"),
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

            // 实际转速是必须项;线圈与保持区任一失败只告警,先把读到的显示出来。
            ushort[] inp = await ReadInputAsync(Regs.InSpeedPv, 2, token);
            if (inp.Length < 2)
            {
                o.SetValue("Success", false);
                return o;
            }
            o.SetValue("SPEED_PV", Math.Round(F(inp, 0), 2));

            bool[] coils;
            try { coils = await ReadCoilsAsync(Regs.CoilRun, 2, token); }
            catch (Exception ex) { _logger.LogWarning($"{Tag} 读线圈失败:{ex.Message}"); coils = Array.Empty<bool>(); }
            if (coils.Length >= 2)
            {
                o.SetValue("RUNNING", coils[0]);
                o.SetValue("FULL_SPEED", coils[1]);
            }
            else
            {
                // 线圈读不到时用实际转速兜底判"在不在转"
                o.SetValue("RUNNING", F(inp, 0) > 0.05);
            }

            ushort[] h;
            try { h = await ReadHoldingAsync(Regs.HoldStart, Regs.HoldCount, token); }
            catch (Exception ex) { _logger.LogWarning($"{Tag} 读保持寄存器 1~11 失败:{ex.Message}"); h = Array.Empty<ushort>(); }
            if (h.Length >= Regs.HoldCount)
            {
                int H(ushort addr) => addr - Regs.HoldStart;

                int dir = h[H(Regs.Direction)];
                o.SetValue("DIRECTION", (double)dir);
                o.SetValue("DIRECTION_TEXT", Regs.DirectionText(dir));

                double max = F(h, H(Regs.MaxSpeed));
                if (max >= 2 && max <= AbsMaxSpeed) _lastMaxSpeed = max;
                o.SetValue("MAX_SPEED", Math.Round(max, 2));
                o.SetValue("ANALOG_HI", Math.Round(F(h, H(Regs.AnalogHi)), 2));
                o.SetValue("ANALOG_LO", Math.Round(F(h, H(Regs.AnalogLo)), 2));
                o.SetValue("SPEED_SET", Math.Round(F(h, H(Regs.SpeedSet)), 2));
                o.SetValue("ADDRESS", (double)h[H(Regs.Address)]);
                int baud = h[H(Regs.Baud)];
                o.SetValue("BAUD_CODE", (double)baud);
                o.SetValue("BAUD_TEXT", Regs.BaudText(baud));
            }

            o.SetValue("Success", true);
            return o;
        }

        private void FillSimulated(DeviceParameters o)
        {
            double t = Environment.TickCount64 / 1000.0;
            double pv = _simRunning ? (_simFull ? _simMaxSpeed : _simSpeedSet) + 0.3 * Math.Sin(t / 3.0) : 0;
            o.SetValue("RUNNING", _simRunning);
            o.SetValue("FULL_SPEED", _simFull);
            o.SetValue("SPEED_PV", Math.Round(Math.Max(0, pv), 2));
            o.SetValue("SPEED_SET", _simSpeedSet);
            o.SetValue("DIRECTION", (double)_simDirection);
            o.SetValue("DIRECTION_TEXT", Regs.DirectionText(_simDirection));
            o.SetValue("MAX_SPEED", _simMaxSpeed);
            o.SetValue("ANALOG_HI", _simAnalogHi);
            o.SetValue("ANALOG_LO", _simAnalogLo);
            o.SetValue("ADDRESS", (double)GetSlaveAddress());
            o.SetValue("BAUD_CODE", 2d);
            o.SetValue("BAUD_TEXT", "9600");
            o.SetValue("Success", true);
        }
    }
}
