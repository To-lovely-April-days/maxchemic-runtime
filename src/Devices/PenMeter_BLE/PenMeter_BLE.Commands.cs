// PenMeter_BLE 的一部分：指令。整个驱动的说明在 PenMeter_BLE.cs 里。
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
        // ── 命令 ──

        private void InitializeCommands()
        {
            // ══ 读 ══════════════════════════════════════════════════
            Commands.Add(new DeviceCommand
            {
                Name = "获取测量数据",
                HelpText = "读取仪器最近一次推送的测量数据(测量值/单位/温度/状态/模式/电量/校准信息)",
                OutputParameters = new DeviceParameters { Variables = BuildMeasureOutputs() },
                AsyncAction = AsyncWrapAction("获取测量数据", _ => Task.FromResult(ReadMeasure()))
            });

            Commands.Add(new DeviceCommand
            {
                Name = "获取设置数据",
                HelpText = "读取仪器最近一次推送的配置(仅当仪器进入配置模式时才会推送)",
                OutputParameters = new DeviceParameters { Variables = BuildSettingOutputs() },
                AsyncAction = AsyncWrapAction("获取设置数据", _ => Task.FromResult(ReadSettings()))
            });

            Commands.Add(new DeviceCommand
            {
                Name = "获取校准数据",
                HelpText = "读取仪器最近一次推送的校准数据(仅当仪器进入校准模式时才会推送)",
                OutputParameters = new DeviceParameters { Variables = BuildCalibrationOutputs() },
                AsyncAction = AsyncWrapAction("获取校准数据", _ => Task.FromResult(ReadCalibration()))
            });

            Commands.Add(new DeviceCommand
            {
                Name = "获取工作状态",
                HelpText = "读取当前工作模式、报警状态与错误编号",
                OutputParameters = new DeviceParameters { Variables = BuildStatusOutputs() },
                AsyncAction = AsyncWrapAction("获取工作状态", _ => Task.FromResult(ReadStatus()))
            });

            // ══ 配对辅助 ═════════════════════════════════════════════
            // 手册没写笔的蓝牙广播名叫什么,厂家也可能改。与其让人去手机上翻,
            // 不如直接扫一遍列出来 —— 把结果里的名字或地址填回设备参数即可。
            Commands.Add(new DeviceCommand
            {
                Name = "扫描蓝牙设备",
                HelpText = "扫描附近的 BLE 设备并列出名称、地址与信号强度,用于确定「蓝牙设备名」该填什么",
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("TimeoutSec", 2, 60, 8, "扫描时长", false, "s")
                    }
                },
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("Count", 0, 1000, 0, "扫到的设备数", true),
                        new StringParameter("Devices", "", "每行:名称 / 地址 / 信号强度"),
                        new BooleanParameter("Success", false, "是否成功")
                    }
                },
                AsyncAction = AsyncWrapAction("扫描蓝牙设备", ScanBluetoothAsync)
            });

            // ══ 直接下发的控制命令 ═══════════════════════════════════
            AddRawCommand("切换测量模式",
                "0=PH,1=ORP,2=Cond,3=TDS,4=Sal,5=Res", 0, 5,
                v => PenMeterProtocol.BuildSetMeasureMode((byte)v));

            AddRawCommand("切换工作模式",
                "0=关机,1=测量模式,2=配置模式,4=校准模式。改设置前需先切到配置模式", 0, 4,
                v => PenMeterProtocol.BuildSetWorkMode((byte)v));

            AddRawCommand("数据保持",
                "0=取消保持,1=保持当前读数", 0, 1,
                v => PenMeterProtocol.BuildHold(v >= 0.5));

            AddRawCommand("确认校准",
                "0=不确认,1=确认当前校准值", 0, 1,
                v => PenMeterProtocol.BuildConfirmCalibration(v >= 0.5));

            AddRawCommand("下发报警",
                "0=不报警,1=超上限,2=超下限", 0, 2,
                v => PenMeterProtocol.BuildAlarm((byte)v));

            // ══ 配置项:都走 0x81,以仪器推来的当前配置为底稿改一项 ══
            AddSettingCommand("设置温度单位", "0=℃,1=℉", 0, 1,
                (s, v) => s.TempUnit = (byte)v);

            AddSettingCommand("设置自动锁定", "0=不锁定;5~20=锁定开启并设定秒数", 0, 20,
                (s, v) => s.AutoLock = (byte)v, unit: "s");

            AddSettingCommand("设置自动背光", "0=关闭;1~8=开启并设定分钟数", 0, 8,
                (s, v) => s.AutoBacklight = (byte)v, unit: "min");

            AddSettingCommand("设置自动关机", "0=关闭;10~20=开启并设定分钟数", 0, 20,
                (s, v) => s.AutoPowerOff = (byte)v, unit: "min");

            AddSettingCommand("设置PH缓冲液", "0=CH 国标,1=USA,2=NIST", 0, 2,
                (s, v) => s.PhBuffer = (byte)v);

            AddSettingCommand("设置PH分辨率", "0=1,1=0.1,2=0.01", 0, 2,
                (s, v) => s.PhResolution = (byte)v);

            AddSettingCommand("设置电导率参比温度", "15~30 ℃", 15, 30,
                (s, v) => s.CondRefTemp = (byte)v, unit: "℃");

            AddSettingCommand("设置电导率温补系数", "0.00~9.99 %/℃", 0, 9.99,
                (s, v) =>
                {
                    int raw = (int)Math.Round(v * 100);          // 协议里是 0~999,/100
                    raw = Math.Clamp(raw, 0, 999);
                    s.CondTempCoefHi = (byte)((raw >> 8) & 0xFF); // 大端:高字节在前
                    s.CondTempCoefLo = (byte)(raw & 0xFF);
                }, unit: "%", decimals: 2);

            AddSettingCommand("设置温度补偿值", "电导率/PH 的手动温度补偿值,0~99 ℃", 0, 99,
                (s, v) => s.CondPhTempComp = (byte)v, unit: "℃");

            AddSettingCommand("设置电导率标准液", "0=CH 国标,1=USA", 0, 1,
                (s, v) => s.CondStdSolution = (byte)v);

            AddSettingCommand("设置电导率电极常数", "0.80~1.20", 0.80, 1.20,
                (s, v) => s.CondCellConstant = (byte)Math.Clamp(Math.Round(v * 100), 80, 120),
                decimals: 2);

            AddSettingCommand("设置TDS系数", "0.40~1.00", 0.40, 1.00,
                (s, v) => s.TdsCoefficient = (byte)Math.Clamp(Math.Round(v * 100), 40, 100),
                decimals: 2);

            AddSettingCommand("设置盐度单位", "0=ppt,1=mg/L", 0, 1,
                (s, v) => s.SalinityUnit = (byte)v);

            // 校准提醒是"小时 + 天"两个字节,单独做成双输入命令
            AddCalibrationRemindCommand("设置PH校准提醒",
                (s, h, d) => { s.PhRemindHour = h; s.PhRemindDay = d; });

            AddCalibrationRemindCommand("设置电导率校准提醒",
                (s, h, d) => { s.CondRemindHour = h; s.CondRemindDay = d; });

            // ── 三个"一碰就动作"的项。见 BuildSettingsBase() 的注释:
            //    平时下发任何配置都会把它们强制清零,只有这三条命令会置 1。
            AddSettingTrigger("PH恢复出厂", "PH 参数恢复出厂设置(不可撤销)",
                s => s.PhFactoryReset = 1);

            AddSettingTrigger("电导率恢复出厂", "电导率参数恢复出厂设置(不可撤销)",
                s => s.CondFactoryReset = 1);

            AddSettingTrigger("屏幕自检", "让仪器执行一次屏幕自检",
                s => s.ScreenSelfTest = 1);
        }

        // ── 输出参数定义 ──

        private static ObservableCollection<ParameterBase> BuildMeasureOutputs() => new()
        {
            new NumberParameter("VALUE",   -100000, 100000, 0, "测量值",   true),
            new StringParameter("VALUE_UNIT", "pH", "测量值单位"),
            new NumberParameter("TEMP",       -100, 300,    0, "温度",     true, "℃"),
            new StringParameter("TEMP_UNIT",  "℃", "温度单位"),

            new BooleanParameter("STABLE",     false, "读数是否稳定", true),
            new BooleanParameter("HOLD",       false, "是否处于锁定/保持状态", true),
            new BooleanParameter("OVER_HIGH",  false, "是否超上限", true),
            new BooleanParameter("OVER_LOW",   false, "是否超下限", true),

            new NumberParameter("MODE", 0, 5, 0, "测量模式码 0PH/1ORP/2Cond/3TDS/4Sal/5Res", true) { Label = "测量模式" }.WithChoices((0, "PH"), (1, "ORP"), (2, "Cond"), (3, "TDS"), (4, "Sal"), (5, "Res")),
            new StringParameter("MODE_TEXT", "PH", "测量模式"),

            new NumberParameter("BATTERY", 0, 100, 0, "电量", true, "%"),

            new NumberParameter("CAL_FLAGS", 0, 31, 0, "已校准点位图 L1=1 M=2 H1=4 L2=8 H2=16", true),
            new StringParameter("CAL_TEXT", "未校准", "已校准点"),

            new NumberParameter("ZERO_POTENTIAL", -2000, 2000, 0, "PH 校准零电位", true, "mV"),
            new NumberParameter("SLOPE",              0, 200,  0, "PH 校准斜率",   true, "%"),

            new BooleanParameter("Success", false, "是否取到有效数据", true),
        };

        private static ObservableCollection<ParameterBase> BuildSettingOutputs() => new()
        {
            new NumberParameter("TEMP_UNIT",       0, 1,   0, "温度单位 0=℃ 1=℉", true) { Label = "温度单位" }.WithChoices((0, "℃"), (1, "℉")),
            new NumberParameter("AUTO_LOCK",       0, 20,  0, "自动锁定 0=不锁定 5~20=秒", true, "s"),
            new NumberParameter("AUTO_BACKLIGHT",  0, 8,   0, "自动背光 0=关闭 1~8=分钟", true, "min"),
            new NumberParameter("AUTO_POWEROFF",   0, 20,  0, "自动关机 0=关闭 10~20=分钟", true, "min"),
            new NumberParameter("PH_BUFFER",       0, 2,   0, "PH 缓冲液 0=CH 1=USA 2=NIST", true) { Label = "PH 缓冲液" }.WithChoices((0, "CH"), (1, "USA"), (2, "NIST")),
            new NumberParameter("PH_RESOLUTION",   0, 2,   0, "PH 分辨率 0=1 1=0.1 2=0.01", true) { Label = "PH 分辨率" }.WithChoices((0, "1"), (1, "0.1"), (2, "0.01")),
            new NumberParameter("PH_REMIND_HOUR",  0, 255, 0, "PH 校准提醒 小时", true, "h"),
            new NumberParameter("PH_REMIND_DAY",   0, 255, 0, "PH 校准提醒 天", true, "d"),
            new NumberParameter("COND_REF_TEMP",   0, 255, 25, "电导率参比温度", true, "℃"),
            new NumberParameter("COND_TEMP_COEF",  0, 9.99, 0, "电导率温度补偿系数", true, "%"),
            new NumberParameter("TEMP_COMP",       0, 99,  0, "电导率/PH 温度补偿值", true, "℃"),
            new NumberParameter("COND_STD",        0, 1,   0, "电导率标准液 0=CH 1=USA", true) { Label = "电导率标准液" }.WithChoices((0, "CH"), (1, "USA")),
            new NumberParameter("CELL_CONSTANT",   0, 2,   1, "电导率电极常数", true),
            new NumberParameter("COND_REMIND_HOUR",0, 255, 0, "电导率校准提醒 小时", true, "h"),
            new NumberParameter("COND_REMIND_DAY", 0, 255, 0, "电导率校准提醒 天", true, "d"),
            new NumberParameter("TDS_FACTOR",      0, 2,   0, "TDS 系数", true),
            new NumberParameter("SALINITY_UNIT",   0, 1,   0, "盐度单位 0=ppt 1=mg/L", true) { Label = "盐度单位" }.WithChoices((0, "ppt"), (1, "mg/L")),
            new BooleanParameter("Success", false, "是否取到有效配置", true),
        };

        private static ObservableCollection<ParameterBase> BuildCalibrationOutputs() => new()
        {
            new NumberParameter("CAL_TYPE", 0, 1, 0, "校准类型 0=PH 1=Cond", true) { Label = "校准类型" }.WithChoices((0, "PH"), (1, "Cond")),
            new StringParameter("CAL_TYPE_TEXT", "PH 校准", "校准类型"),
            new NumberParameter("MEASURED", -100000, 100000, 0, "当前测量值", true),
            new StringParameter("MEASURED_UNIT", "pH", "测量值单位"),
            new NumberParameter("STANDARD", -100000, 100000, 0, "标准液标称值", true),
            new StringParameter("STANDARD_UNIT", "pH", "标准值单位"),
            new BooleanParameter("STABLE", false, "读数是否稳定", true),
            new NumberParameter("CAL_FLAGS", 0, 31, 0, "已校准点位图", true),
            new StringParameter("CAL_TEXT", "未校准", "已校准点"),
            new BooleanParameter("CONFIRMED", false, "仪器是否已确认本次校准", true),
            new NumberParameter("ERROR_CODE", 0, 255, 0, "校准错误编号", true),
            new BooleanParameter("Success", false, "是否取到有效校准数据", true),
        };

        private static ObservableCollection<ParameterBase> BuildStatusOutputs() => new()
        {
            new NumberParameter("WORK_MODE", 0, 4, 1, "工作模式码 0关机/1测量/2配置/4校准", true) { Label = "工作模式" }.WithChoices((0, "关机"), (1, "测量"), (2, "配置"), (4, "校准")),
            new StringParameter("WORK_MODE_TEXT", "测量模式", "工作模式"),
            new NumberParameter("ALARM", 0, 2, 0, "报警状态 0=无 1=超上限 2=超下限", true) { Label = "报警状态" }.WithChoices((0, "无"), (1, "超上限"), (2, "超下限")),
            new NumberParameter("ERROR_CODE", 0, 255, 0, "仪器错误编号", true),
            new BooleanParameter("Success", true, "是否成功", true),
        };

        // ── 写命令的三种形状 ──

        /// <summary>直接组一帧发出去的命令(0x80 / 0x82 / 0x83 / 0x84 / 0x85)。</summary>
        private void AddRawCommand(string name, string help, double min, double max,
                                   Func<double, byte[]> build)
        {
            Commands.Add(new DeviceCommand
            {
                Name = name,
                HelpText = help,
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("TargetValue", min, max, min, help).WithChoices(help, ParameterChoice.NameOf(name))
                    }
                },
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction(name, p =>
                {
                    double v = p?.GetNullableValue<double>("TargetValue") ?? min;
                    return SendAsync(build(v));
                })
            });
        }

        /// <summary>改一项配置:取当前配置为底稿 → 改这一项 → 整包 0x81 发下去。</summary>
        private void AddSettingCommand(string name, string help, double min, double max,
                                       Action<PenSettings, double> apply,
                                       string? unit = null, int decimals = 0)
        {
            var input = new NumberParameter("TargetValue", min, max, min, help, false, unit);
            input.DecimalPlaces = decimals;
            input.WithChoices(help, ParameterChoice.NameOf(name));

            Commands.Add(new DeviceCommand
            {
                Name = name,
                HelpText = help + "(下发前仪器需处于配置模式)",
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase> { input }
                },
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction(name, p =>
                {
                    double v = p?.GetNullableValue<double>("TargetValue") ?? min;
                    return PatchSettingsAsync(name, s => apply(s, v));
                })
            });
        }

        /// <summary>校准提醒:小时 + 天两个字节。0-0 表示关闭。</summary>
        private void AddCalibrationRemindCommand(string name, Action<PenSettings, byte, byte> apply)
        {
            const string help = "校准提醒间隔。小时与天都填 0 表示关闭提醒";

            Commands.Add(new DeviceCommand
            {
                Name = name,
                HelpText = help + "(下发前仪器需处于配置模式)",
                InputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("Hours", 0, 255, 0, "提醒间隔 小时", false, "h"),
                        new NumberParameter("Days",  0, 255, 0, "提醒间隔 天",   false, "d"),
                    }
                },
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction(name, p =>
                {
                    byte h = (byte)Math.Clamp(p?.GetNullableValue<double>("Hours") ?? 0, 0, 255);
                    byte d = (byte)Math.Clamp(p?.GetNullableValue<double>("Days") ?? 0, 0, 255);
                    return PatchSettingsAsync(name, s => apply(s, h, d));
                })
            });
        }

        /// <summary>无参的动作型配置项(恢复出厂 / 屏幕自检)。</summary>
        private void AddSettingTrigger(string name, string help, Action<PenSettings> apply)
        {
            Commands.Add(new DeviceCommand
            {
                Name = name,
                HelpText = help + "(下发前仪器需处于配置模式)",
                OutputParameters = SuccessOnly(),
                AsyncAction = AsyncWrapAction(name, _ => PatchSettingsAsync(name, apply))
            });
        }

        private static DeviceParameters SuccessOnly() => new()
        {
            Variables = new ObservableCollection<ParameterBase>
            {
                new BooleanParameter("Success", false, "是否下发成功")
            }
        };

        private async Task<DeviceParameters> SendAsync(byte[] frame)
        {
            var o = SuccessOnly();
            if (IsSimulationMode)
            {
                o.SetValue("Success", true);
                return o;
            }
            // 协议没有为下行命令规定应答,"成功"只表示字节确实写出去了。
            // 是否真的生效,要看仪器随后推来的 0x00/0x02/0x04 有没有变。
            o.SetValue("Success", await WriteRawAsync(frame).ConfigureAwait(false));
            return o;
        }

        /// <summary>
        /// 取当前配置的一份可安全下发的底稿。
        ///
        /// 关键:把三个"一碰就动作"的字节强制清零。仪器推上来的 0x02 里这几位
        /// 可能是 1(比如操作员刚在仪器上点过屏幕自检),如果原样带回去,
        /// 那就变成"我只想改一下背光时间,结果顺手又触发了一次恢复出厂"。
        /// 需要触发它们的三条命令会在 apply 里自己置 1。
        /// </summary>
        private PenSettings? BuildSettingsBase()
        {
            var current = _settings;
            if (current is null) return null;

            var draft = current.Clone();
            draft.PhFactoryReset = 0;
            draft.CondFactoryReset = 0;
            draft.ScreenSelfTest = 0;
            return draft;
        }

        private async Task<DeviceParameters> PatchSettingsAsync(string commandName, Action<PenSettings> apply)
        {
            var o = SuccessOnly();

            if (IsSimulationMode)
            {
                o.SetValue("Success", true);
                return o;
            }

            var draft = BuildSettingsBase();
            if (draft is null)
            {
                // 这里宁可失败也不凭空造 21 个字节 —— 见文件头的说明。
                throw new InvalidOperationException(
                    $"还没收到仪器的当前配置,无法下发「{commandName}」。" +
                    "0x81 是整包 21 字节下发,必须以仪器推上来的当前配置为底稿改一项," +
                    "凭空拼包会把参比温度、电极常数等一并清零。" +
                    "请先执行「切换工作模式」并把值设为 2(配置模式)," +
                    "或直接在仪器上进入配置界面,等仪器推来配置后再下发。");
            }

            apply(draft);
            o.SetValue("Success", await WriteRawAsync(PenMeterProtocol.BuildSettings(draft)).ConfigureAwait(false));

            // 本地底稿同步更新:仪器不一定会马上把新配置推回来,
            // 若不更新,连着改两项时第二项会用旧底稿,把第一项改回去。
            _settings = draft;
            return o;
        }
    }
}
