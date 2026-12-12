// PenMeter_BLE 的一部分：读写和取值。整个驱动的说明在 PenMeter_BLE.cs 里。
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;
using System.Text;

namespace PenMeter_BLE
{
    public partial class PenMeter_BLE
    {
        // ── 读命令实现 ──

        private DeviceParameters ReadMeasure()
        {
            var o = new DeviceParameters { Variables = BuildMeasureOutputs() };

            PenMeasure? m = IsSimulationMode ? MakeSimulatedMeasure() : _measure;
            if (m is null)
            {
                o.SetValue("Success", false);
                return o;
            }

            o.SetValue("VALUE", Math.Round(m.Value, 2));
            o.SetValue("VALUE_UNIT", m.UnitText);
            o.SetValue("TEMP", Math.Round(m.Temperature, 1));
            o.SetValue("TEMP_UNIT", m.TempUnitText);

            o.SetValue("STABLE", m.IsStable);
            o.SetValue("HOLD", m.IsHold);
            o.SetValue("OVER_HIGH", m.OverHigh);
            o.SetValue("OVER_LOW", m.OverLow);

            o.SetValue("MODE", (double)m.Mode);
            o.SetValue("MODE_TEXT", m.ModeText);
            o.SetValue("BATTERY", (double)m.Battery);

            o.SetValue("CAL_FLAGS", (double)m.CalibrationFlags);
            o.SetValue("CAL_TEXT", m.CalibrationText);
            o.SetValue("ZERO_POTENTIAL", Math.Round(m.ZeroPotential, 1));
            o.SetValue("SLOPE", Math.Round(m.Slope, 1));

            o.SetValue("Success", true);
            return o;
        }

        private DeviceParameters ReadSettings()
        {
            var o = new DeviceParameters { Variables = BuildSettingOutputs() };

            PenSettings? s = IsSimulationMode ? MakeSimulatedSettings() : _settings;
            if (s is null)
            {
                o.SetValue("Success", false);
                return o;
            }

            o.SetValue("TEMP_UNIT", (double)s.TempUnit);
            o.SetValue("AUTO_LOCK", (double)s.AutoLock);
            o.SetValue("AUTO_BACKLIGHT", (double)s.AutoBacklight);
            o.SetValue("AUTO_POWEROFF", (double)s.AutoPowerOff);
            o.SetValue("PH_BUFFER", (double)s.PhBuffer);
            o.SetValue("PH_RESOLUTION", (double)s.PhResolution);
            o.SetValue("PH_REMIND_HOUR", (double)s.PhRemindHour);
            o.SetValue("PH_REMIND_DAY", (double)s.PhRemindDay);
            o.SetValue("COND_REF_TEMP", (double)s.CondRefTemp);
            o.SetValue("COND_TEMP_COEF", s.CondTempCoefficient);
            o.SetValue("TEMP_COMP", (double)s.CondPhTempComp);
            o.SetValue("COND_STD", (double)s.CondStdSolution);
            o.SetValue("CELL_CONSTANT", s.CellConstant);
            o.SetValue("COND_REMIND_HOUR", (double)s.CondRemindHour);
            o.SetValue("COND_REMIND_DAY", (double)s.CondRemindDay);
            o.SetValue("TDS_FACTOR", s.TdsFactor);
            o.SetValue("SALINITY_UNIT", (double)s.SalinityUnit);
            o.SetValue("Success", true);
            return o;
        }

        private DeviceParameters ReadCalibration()
        {
            var o = new DeviceParameters { Variables = BuildCalibrationOutputs() };

            PenCalibration? c = _calibration;
            if (c is null)
            {
                o.SetValue("Success", false);
                return o;
            }

            o.SetValue("CAL_TYPE", (double)c.Type);
            o.SetValue("CAL_TYPE_TEXT", c.TypeText);
            o.SetValue("MEASURED", Math.Round(c.Measured, 2));
            o.SetValue("MEASURED_UNIT", c.MeasuredUnitText);
            o.SetValue("STANDARD", Math.Round(c.Standard, 2));
            o.SetValue("STANDARD_UNIT", c.StandardUnitText);
            o.SetValue("STABLE", c.IsStable);
            o.SetValue("CAL_FLAGS", (double)c.CalibrationFlags);
            o.SetValue("CAL_TEXT", c.CalibrationText);
            o.SetValue("CONFIRMED", c.Confirmed);
            o.SetValue("ERROR_CODE", (double)c.ErrorCode);
            o.SetValue("Success", true);
            return o;
        }

        private DeviceParameters ReadStatus()
        {
            var o = new DeviceParameters { Variables = BuildStatusOutputs() };
            int mode = Volatile.Read(ref _workMode);
            o.SetValue("WORK_MODE", (double)mode);
            o.SetValue("WORK_MODE_TEXT", PenMeterProtocol.WorkModeText(mode));
            o.SetValue("ALARM", (double)Volatile.Read(ref _alarm));
            o.SetValue("ERROR_CODE", (double)Volatile.Read(ref _errorCode));
            o.SetValue("Success", true);
            return o;
        }

        /// <summary>
        /// 扫一遍附近的 BLE 设备。这条命令**不需要先连接**——正是用来确定该连谁的。
        /// </summary>
        private async Task<DeviceParameters> ScanBluetoothAsync(DeviceParameters? input)
        {
            var o = new DeviceParameters
            {
                Variables = new ObservableCollection<ParameterBase>
                {
                    new NumberParameter("Count", 0, 1000, 0, "扫到的设备数", true),
                    new StringParameter("Devices", "", "每行:名称 / 地址 / 信号强度"),
                    new BooleanParameter("Success", false, "是否成功")
                }
            };

            int sec = Math.Clamp((int)(input?.GetNullableValue<double>("TimeoutSec") ?? 8), 2, 60);

            try
            {
                using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(sec + 30));
                var found = await BleProxyLink.ScanAsync(
                    sec * 1000,
                    msg => _logger.LogInformation($"[笔式酸度计/蓝牙] {msg}"),
                    cts.Token).ConfigureAwait(false);

                var sb = new StringBuilder();
                foreach (var d in found) sb.AppendLine(d.ToString());

                o.SetValue("Count", (double)found.Count);
                o.SetValue("Devices", sb.ToString().TrimEnd());
                o.SetValue("Success", true);

                _logger.LogInformation(
                    found.Count == 0
                        ? $"[笔式酸度计] 扫描 {sec}s 未发现任何带名字的 BLE 设备。请确认笔已开机、电脑蓝牙已打开。"
                        : $"[笔式酸度计] 扫到 {found.Count} 台设备:\r\n{sb}");
                return o;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "[笔式酸度计] 蓝牙扫描失败");
                o.SetValue("Devices", $"扫描失败:{ex.Message}");
                return o;
            }
        }

        private static PenMeasure MakeSimulatedMeasure()
        {
            double t = Environment.TickCount64 / 1000.0;
            return new PenMeasure
            {
                Value = Math.Round(7.00 + 0.12 * Math.Sin(t / 6.0), 2),
                UnitCode = 0,
                Temperature = Math.Round(25.0 + 0.4 * Math.Sin(t / 10.0), 1),
                TempUnitCode = 0,
                IsStable = true,
                Mode = 0,
                Battery = 86,
                CalibrationFlags = 0x01 | 0x02 | 0x04,   // L1 M H1 三点已校
                ZeroPotential = 1.2,
                Slope = 99.1,
            };
        }

        private static PenSettings MakeSimulatedSettings() => new()
        {
            TempUnit = 0,
            AutoLock = 0,
            AutoBacklight = 2,
            AutoPowerOff = 15,
            PhBuffer = 0,
            PhResolution = 2,
            CondRefTemp = 25,
            CondTempCoefHi = 0,
            CondTempCoefLo = 200,      // 2.00 %/℃
            CondPhTempComp = 25,
            CondStdSolution = 0,
            CondCellConstant = 100,    // 1.00
            TdsCoefficient = 50,       // 0.50
            SalinityUnit = 0,
        };
    }
}
