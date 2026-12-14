// PeristalticPumpLC_ModbusRTU 的一部分：读写和取值。整个驱动的说明在 PeristalticPumpLC_ModbusRTU.cs 里。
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
        // ── 读 ──

        private static ObservableCollection<ParameterBase> BuildAllOutputs() => new()
        {
            new BooleanParameter("RUNNING", false, "是否运行(寄存器 0)", true).WithLabels("运行中", "已停止"),
            new NumberParameter("FILL_VOLUME", 0, 1e7, 0, "灌装量", true, "mL"),
            new NumberParameter("FILL_TIME",   0, 1e7, 0, "灌装时间", true, "s"),
            new NumberParameter("FLOW",        0, 1e7, 0, "流速", true, "mL/min"),
            new NumberParameter("HEAD_CODE",   -1, 255, 12, "泵头编号(按手册'读值-1'换算)", true),
            new NumberParameter("HEAD_RAW",    0, 65535, 0, "泵头寄存器原始值", true),
            new StringParameter("HEAD_NAME", "", "泵头型号"),
            new NumberParameter("TUBE_CODE",   -1, 255, 0, "泵管编号(按手册'读值-1'换算)", true),
            new NumberParameter("TUBE_RAW",    0, 65535, 0, "泵管寄存器原始值", true),
            new NumberParameter("MODE",        0, 3, 0, "运转模式 0传输 1定量 2定时 3定时定量", true) { Label = "运转模式" }.WithChoices((0, "传输"), (1, "定量"), (2, "定时"), (3, "定时定量")),
            new StringParameter("MODE_TEXT", "", "运转模式文字"),
            new NumberParameter("DIRECTION",   0, 1, 1, "方向寄存器值", true) { Label = "方向" }.WithChoices((1, "顺时针"), (0, "逆时针")),
            new StringParameter("DIRECTION_TEXT", "", "方向文字(按寄存器表 1=顺时针)"),
            new BooleanParameter("FULL_SPEED", false, "是否全速", true),
            new NumberParameter("BACK_SPEED",  0, 300, 0, "回吸速度", true, "rpm"),
            new NumberParameter("BACK_ANGLE",  0, 3600, 0, "回吸角度", true, "°"),
            new BooleanParameter("EXT_ENABLE", false, "外控是否使能", true),
            new StringParameter("EXT_STARTSTOP", "", "外控启停类型"),
            new StringParameter("EXT_DIRECTION", "", "外控方向类型"),
            new StringParameter("EXT_SPEED", "", "外控模拟量类型"),
            new NumberParameter("CAL_VOLUME",  0, 1e7, 0, "校准液量", true, "mL"),
            new NumberParameter("CAL_ACTUAL",  0, 1e7, 0, "实测液量", true, "mL"),
            new NumberParameter("K_VALUE",     0, 1e6, 0, "流速系数 K", true, "mL/(min·rpm)"),
            new BooleanParameter("RS485_ENABLED", false, "485 控制是否使能", true),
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

            ushort[] a = await ReadHoldingAsync(Regs.BlockAStart, Regs.BlockACount, token);
            if (a.Length < Regs.BlockACount)
            {
                o.SetValue("Success", false);
                return o;
            }

            ushort[] b;
            try { b = await ReadHoldingAsync(Regs.BlockBStart, Regs.BlockBCount, token); }
            catch (Exception ex)
            {
                _logger.LogWarning($"{Tag} 读 252~254 失败,K 值与 485 状态本轮不更新:{ex.Message}");
                b = Array.Empty<ushort>();
            }

            ushort A(ushort addr) => a[addr - Regs.BlockAStart];
            float AF(ushort addr) => F(a, addr - Regs.BlockAStart);

            o.SetValue("RUNNING", A(Regs.RunStop) != 0);
            o.SetValue("FILL_VOLUME", Math.Round(AF(Regs.FillVolume), 3));
            o.SetValue("FILL_TIME", Math.Round(AF(Regs.FillTime), 3));
            o.SetValue("FLOW", Math.Round(AF(Regs.Flow), 3));

            int headRaw = A(Regs.Head), tubeRaw = A(Regs.Tube);
            int headCode = (headRaw & 0x7FFF) - Regs.HeadReadOffset;
            int tubeCode = (tubeRaw & 0x7FFF) - Regs.HeadReadOffset;
            o.SetValue("HEAD_RAW", (double)headRaw);
            o.SetValue("HEAD_CODE", (double)headCode);
            o.SetValue("HEAD_NAME", Regs.HeadName(headCode));
            o.SetValue("TUBE_RAW", (double)tubeRaw);
            o.SetValue("TUBE_CODE", (double)tubeCode);

            int mode = A(Regs.Mode) & 0x7FFF;
            _lastMode = mode;
            o.SetValue("MODE", (double)mode);
            o.SetValue("MODE_TEXT", Regs.ModeName(mode));

            int dir = A(Regs.Direction);
            o.SetValue("DIRECTION", (double)dir);
            o.SetValue("DIRECTION_TEXT", Regs.DirectionText(dir));
            o.SetValue("FULL_SPEED", A(Regs.FullSpeed) != 0);
            o.SetValue("BACK_SPEED", (double)A(Regs.BackSpeed));
            o.SetValue("BACK_ANGLE", (double)A(Regs.BackAngle));

            ushort ext1 = A(Regs.ExtInput1), ext2 = A(Regs.ExtInput2);
            o.SetValue("EXT_ENABLE", (ext1 >> 8 & 0xFF) != 0);
            o.SetValue("EXT_STARTSTOP", Regs.ExtStartStopText(ext1 & 0xFF));
            o.SetValue("EXT_DIRECTION", Regs.ExtDirectionText(ext2 >> 8 & 0xFF));
            o.SetValue("EXT_SPEED", Regs.ExtSpeedText(ext2 & 0xFF));

            o.SetValue("CAL_VOLUME", Math.Round(AF(Regs.CalVolume), 3));
            o.SetValue("CAL_ACTUAL", Math.Round(AF(Regs.CalActual), 3));

            if (b.Length >= Regs.BlockBCount)
            {
                o.SetValue("K_VALUE", Math.Round(F(b, 0), 4));
                o.SetValue("RS485_ENABLED", b[2] == Regs.Rs485On);
            }

            o.SetValue("Success", true);
            return o;
        }

        private void FillSimulated(DeviceParameters o)
        {
            o.SetValue("RUNNING", _simRunning);
            o.SetValue("FILL_VOLUME", _simFillVolume);
            o.SetValue("FILL_TIME", _simFillTime);
            o.SetValue("FLOW", _simFlow);
            o.SetValue("HEAD_RAW", (double)(_simHead + Regs.HeadReadOffset));
            o.SetValue("HEAD_CODE", (double)_simHead);
            o.SetValue("HEAD_NAME", Regs.HeadName(_simHead));
            o.SetValue("TUBE_RAW", (double)(_simTube + Regs.HeadReadOffset));
            o.SetValue("TUBE_CODE", (double)_simTube);
            o.SetValue("MODE", (double)_simMode);
            o.SetValue("MODE_TEXT", Regs.ModeName(_simMode));
            o.SetValue("DIRECTION", (double)_simDirection);
            o.SetValue("DIRECTION_TEXT", Regs.DirectionText(_simDirection));
            o.SetValue("FULL_SPEED", _simFull);
            o.SetValue("BACK_SPEED", _simBackSpeed);
            o.SetValue("BACK_ANGLE", _simBackAngle);
            o.SetValue("EXT_ENABLE", false);
            o.SetValue("EXT_STARTSTOP", Regs.ExtStartStopText(0));
            o.SetValue("EXT_DIRECTION", Regs.ExtDirectionText(0));
            o.SetValue("EXT_SPEED", Regs.ExtSpeedText(0));
            o.SetValue("CAL_VOLUME", _simCal);
            o.SetValue("CAL_ACTUAL", _simActual);
            o.SetValue("K_VALUE", Math.Round(_simK, 4));
            o.SetValue("RS485_ENABLED", _simRs485);
            o.SetValue("Success", true);
        }
    }
}
