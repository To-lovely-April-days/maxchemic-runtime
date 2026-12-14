// MagneticStirrer_ModbusRTU 的一部分：指令。整个驱动的说明在 MagneticStirrer_ModbusRTU.cs 里。
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;

namespace MagneticStirrer_ModbusRTU
{
    public partial class MagneticStirrer_ModbusRTU
    {
        private void InitializeCommands()
        {
            // ════════════ 命令一:温度控制(温度设定值 + 温度开关) ════════════
            Commands.Add(new DeviceCommand()
            {
                Name = "温度控制",
                HelpText = "一条指令完成温度设定与启停:写 0x000B(温度设定值×10) 与 0x0010(温度开关 0停/1启)。" +
                           "两地址之间隔着时间与速度设定寄存器,故拆为两帧 0x06 写入,不会误改其他设定。",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TargetTemperature", 0, 600, 0, "温度设定值", true, "℃"),
                        new BooleanParameter("TemperatureSwitch", false, "加热", true).WithLabels("启动", "停止")
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "设置成功", true),
                        new NumberParameter("SetTemperature", 0, 600, 0, "设定的温度", true, "℃"),
                        new BooleanParameter("SetSwitch", false, "设定的温度开关", true).WithLabels("启动", "停止")
                    }
                },

                AsyncAction = AsyncWrapAction("温度控制", async parameter =>
                {
                    ComId = Parameters.GetValue<string>("DeviceId");
                    double target = parameter.GetValue<double>("TargetTemperature");
                    bool onOff = parameter.GetValue<bool>("TemperatureSwitch");
                    bool success;

                    RaiseControlStateChanged("CommandState_温度控制", CommandExecutionState.Running);

                    if (IsSimulationMode)
                    {
                        await Task.Delay(300);
                        _simTempSv = target;
                        _simTempOn = onOff;
                        success = true;
                        InfoLog($"模拟模式温度控制:设定 {target}℃,开关 {(onOff ? "启动" : "停止")}");
                    }
                    else
                    {
                        // 第一帧:温度设定值(×10)
                        ushort tempReg = ToRegister(target * TempScale);
                        byte[] f1 = BuildWriteCmd(RegTempSetting, tempReg);
                        bool ok1 = await WriteAsync(f1, 0, f1.Length, CancellationToken.None);

                        // 第二帧:温度开关
                        byte[] f2 = BuildWriteCmd(RegTempSwitch, (ushort)(onOff ? 1 : 0));
                        bool ok2 = await WriteAsync(f2, 0, f2.Length, CancellationToken.None);

                        success = ok1 && ok2;
                        InfoLog($"温度控制,结果(Success:{success}, 设定:{target}℃[寄存器 {tempReg}], 开关:{(onOff ? "启动" : "停止")})");
                    }

                    if (success)
                    {
                        _lastTempSv = target;
                        _lastTempOn = onOff;
                        RaiseControlStateChanged("TemperatureSV", target);
                        RaiseControlStateChanged("TemperatureSwitch", onOff);
                    }
                    RaiseControlStateChanged("CommandState_温度控制",
                        success ? CommandExecutionState.Succeeded : CommandExecutionState.Failed);

                    return new DeviceParameters()
                    {
                        Variables = new ObservableCollection<ParameterBase>()
                        {
                            new BooleanParameter("Success", success, "设置成功", true),
                            new NumberParameter("SetTemperature", 0, 600, target, "设定的温度", true, "℃"),
                            new BooleanParameter("SetSwitch", onOff, "设定的温度开关", true).WithLabels("启动", "停止")
                        }
                    };
                })
            });

            // ════════════ 命令二:搅拌控制(时间设定 + 速度设定 + 速度开关) ════════════
            Commands.Add(new DeviceCommand()
            {
                Name = "搅拌控制",
                HelpText = "一条指令完成定时、转速设定与启停:以 0x10 连写 0x000C~0x000F(时/分/秒/速度设定)," +
                           "再以 0x06 写 0x0011(速度开关 0停/1启)。时间设为 0/0/0 表示不定时。",

                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("TimeHour", 0, 99, 0, "时间设定-小时", true, "小时"),
                        new NumberParameter("TimeMinute", 0, 59, 0, "时间设定-分钟", true, "分钟"),
                        new NumberParameter("TimeSecond", 0, 59, 0, "时间设定-秒", true, "秒"),
                        new NumberParameter("TargetSpeed", 0, 6000, 0, "速度设定值", true, "RPM"),
                        new BooleanParameter("SpeedSwitch", false, "搅拌", true).WithLabels("启动", "停止")
                    }
                },

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "设置成功", true),
                        new NumberParameter("SetTimeHour", 0, 99, 0, "设定的小时", true, "小时"),
                        new NumberParameter("SetTimeMinute", 0, 59, 0, "设定的分钟", true, "分钟"),
                        new NumberParameter("SetTimeSecond", 0, 59, 0, "设定的秒", true, "秒"),
                        new NumberParameter("SetSpeed", 0, 6000, 0, "设定的速度", true, "RPM"),
                        new BooleanParameter("SetSwitch", false, "设定的速度开关", true).WithLabels("启动", "停止")
                    }
                },

                AsyncAction = AsyncWrapAction("搅拌控制", async parameter =>
                {
                    ComId = Parameters.GetValue<string>("DeviceId");
                    int hour = Clamp((int)Math.Round(parameter.GetValue<double>("TimeHour")), 0, 99);
                    int minute = Clamp((int)Math.Round(parameter.GetValue<double>("TimeMinute")), 0, 59);
                    int second = Clamp((int)Math.Round(parameter.GetValue<double>("TimeSecond")), 0, 59);
                    int speed = Clamp((int)Math.Round(parameter.GetValue<double>("TargetSpeed")), 0, 6000);
                    bool onOff = parameter.GetValue<bool>("SpeedSwitch");
                    bool success;

                    RaiseControlStateChanged("CommandState_搅拌控制", CommandExecutionState.Running);

                    if (IsSimulationMode)
                    {
                        await Task.Delay(300);
                        _simHour = hour; _simMinute = minute; _simSecond = second;
                        _simSpeedSv = speed;
                        _simSpeedOn = onOff;
                        success = true;
                        InfoLog($"模拟模式搅拌控制:定时 {hour}时{minute}分{second}秒,转速 {speed} RPM,开关 {(onOff ? "启动" : "停止")}");
                    }
                    else
                    {
                        // 第一帧:0x10 连写 0x000C~0x000F —— 时、分、秒、速度设定(地址连续)
                        byte[] f1 = BuildWriteMultiCmd(RegTimeHour, new ushort[]
                        {
                            (ushort)hour, (ushort)minute, (ushort)second, (ushort)speed
                        });
                        bool ok1 = await WriteAsync(f1, 0, f1.Length, CancellationToken.None);

                        // 第二帧:速度开关(与上段之间隔着温度开关 0x0010,故单独写)
                        byte[] f2 = BuildWriteCmd(RegSpeedSwitch, (ushort)(onOff ? 1 : 0));
                        bool ok2 = await WriteAsync(f2, 0, f2.Length, CancellationToken.None);

                        success = ok1 && ok2;
                        InfoLog($"搅拌控制,结果(Success:{success}, 定时 {hour}:{minute:D2}:{second:D2}, 转速 {speed} RPM, 开关:{(onOff ? "启动" : "停止")})");
                    }

                    if (success)
                    {
                        _lastSpeedSv = speed;
                        _lastSpeedOn = onOff;
                        RaiseControlStateChanged("SpeedSV", (double)speed);
                        RaiseControlStateChanged("SpeedSwitch", onOff);
                    }
                    RaiseControlStateChanged("CommandState_搅拌控制",
                        success ? CommandExecutionState.Succeeded : CommandExecutionState.Failed);

                    return new DeviceParameters()
                    {
                        Variables = new ObservableCollection<ParameterBase>()
                        {
                            new BooleanParameter("Success", success, "设置成功", true),
                            new NumberParameter("SetTimeHour", 0, 99, hour, "设定的小时", true, "小时"),
                            new NumberParameter("SetTimeMinute", 0, 59, minute, "设定的分钟", true, "分钟"),
                            new NumberParameter("SetTimeSecond", 0, 59, second, "设定的秒", true, "秒"),
                            new NumberParameter("SetSpeed", 0, 6000, speed, "设定的速度", true, "RPM"),
                            new BooleanParameter("SetSwitch", onOff, "设定的速度开关", true).WithLabels("启动", "停止")
                        }
                    };
                })
            });

            // ════════════ 命令三:获取所有数据(监控与自动采集的取数来源) ════════════
            Commands.Add(new DeviceCommand()
            {
                Name = "获取所有数据",
                HelpText = "一次 FC03 读取 0x0002~0x0011 共 16 个寄存器:报警位、温度上下限、内外置温度、" +
                           "计时、速度测量值、温度/时间/速度设定值与两个开关状态。监控图表与自动采集由此取数。",

                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("ExternalTemperature", -30, 430, 0, "外置温度", true, "℃"),
                        new NumberParameter("InternalTemperature", -30, 630, 0, "内置温度", true, "℃"),
                        new NumberParameter("SpeedMeasured", 0, 6000, 0, "速度测量值", true, "RPM"),
                        new NumberParameter("TemperatureSV", 0, 600, 0, "温度设定值", true, "℃"),
                        new NumberParameter("SpeedSV", 0, 6000, 0, "速度设定值", true, "RPM"),
                        new NumberParameter("TimeHourSV", 0, 99, 0, "时间设定-小时", true, "小时"),
                        new NumberParameter("TimeMinuteSV", 0, 59, 0, "时间设定-分钟", true, "分钟"),
                        new NumberParameter("TimeSecondSV", 0, 59, 0, "时间设定-秒", true, "秒"),
                        new NumberParameter("TimerHour", 0, 99, 0, "计时-小时", true, "小时"),
                        new NumberParameter("TimerMinute", 0, 59, 0, "计时-分钟", true, "分钟"),
                        new NumberParameter("TimerSecond", 0, 59, 0, "计时-秒", true, "秒"),
                        new NumberParameter("TempMaxSetting", 0, 600, 0, "温度最大设定值", true, "℃"),
                        new NumberParameter("TempMinSetting", 0, 600, 0, "温度最小设定值", true, "℃"),
                        new BooleanParameter("TemperatureSwitch", false, "温度开关状态", true).WithLabels("启动", "停止"),
                        new BooleanParameter("SpeedSwitch", false, "速度开关状态", true).WithLabels("启动", "停止"),
                        new BooleanParameter("ExtTempAlarm", false, "外置温度异常", true),
                        new BooleanParameter("IntTempAlarm", false, "内置温度异常", true),
                        new BooleanParameter("UpperDeviationAlarm", false, "上偏差报警", true),
                        new BooleanParameter("SensorFallOffAlarm", false, "传感器脱落报警", true),
                        new BooleanParameter("IntTempProtect", false, "内置温度保护", true),
                        new BooleanParameter("MotorHallFault", false, "电机霍尔故障", true),
                        new BooleanParameter("HeatingOutput", false, "加热输出中", true),
                        new BooleanParameter("TimerFinished", false, "定时结束", true)
                    }
                },

                AsyncAction = AsyncWrapAction("获取所有数据", async parameter =>
                {
                    ComId = Parameters.GetValue<string>("DeviceId");

                    double extTemp, intTemp, tempSv, tempMax, tempMin;
                    int speedMeasured, speedSv, hourSv, minuteSv, secondSv, timerH, timerM, timerS;
                    bool tempOn, speedOn;
                    ushort bits;

                    if (IsSimulationMode)
                    {
                        await Task.Delay(300);
                        var rnd = new Random();

                        // 温度:开则向设定值一阶逼近,关则向室温回落
                        if (_simTempOn) _simExtTemp += (_simTempSv - _simExtTemp) * 0.12 + (rnd.NextDouble() - 0.5) * 0.4;
                        else _simExtTemp += (25 - _simExtTemp) * 0.05 + (rnd.NextDouble() - 0.5) * 0.2;

                        // 转速:开则逼近设定,关则减速停机
                        if (_simSpeedOn) _simSpeed += (_simSpeedSv - _simSpeed) * 0.35 + (rnd.NextDouble() - 0.5) * 6;
                        else _simSpeed += (0 - _simSpeed) * 0.4;
                        if (_simSpeed < 1) _simSpeed = 0;

                        extTemp = Math.Round(_simExtTemp, 1);
                        intTemp = Math.Round(_simExtTemp + 3.5, 1);   // 内置略高于外置
                        tempSv = _simTempSv;
                        speedMeasured = (int)Math.Round(_simSpeed);
                        speedSv = (int)Math.Round(_simSpeedSv);
                        hourSv = _simHour; minuteSv = _simMinute; secondSv = _simSecond;
                        timerH = 0; timerM = 0; timerS = 0;
                        tempMax = 600; tempMin = 0;
                        tempOn = _simTempOn; speedOn = _simSpeedOn;
                        bits = (ushort)(_simTempOn ? 0x0040 : 0x0000);   // .6 加热输出
                        InfoLog($"模拟模式获取所有数据:外置 {extTemp}℃ 内置 {intTemp}℃ 转速 {speedMeasured} RPM");
                    }
                    else
                    {
                        short[] regs = await SendAndParseInt16ArrayAsync(
                            BuildReadCmd(ReadBlockStart, ReadBlockCount), ReadBlockCount, CancellationToken.None);

                        // regs[i] 对应寄存器 (ReadBlockStart + i),即 0x0002 + i
                        bits = (ushort)regs[0x0002 - ReadBlockStart];
                        tempMax = regs[0x0003 - ReadBlockStart] / TempScale;
                        tempMin = regs[0x0004 - ReadBlockStart] / TempScale;
                        extTemp = regs[0x0005 - ReadBlockStart] / TempScale;   // 可为负,short 已带符号
                        intTemp = regs[0x0006 - ReadBlockStart] / TempScale;
                        timerH = regs[0x0007 - ReadBlockStart];
                        timerM = regs[0x0008 - ReadBlockStart];
                        timerS = regs[0x0009 - ReadBlockStart];
                        speedMeasured = regs[0x000A - ReadBlockStart];
                        tempSv = regs[0x000B - ReadBlockStart] / TempScale;
                        hourSv = regs[0x000C - ReadBlockStart];
                        minuteSv = regs[0x000D - ReadBlockStart];
                        secondSv = regs[0x000E - ReadBlockStart];
                        speedSv = regs[0x000F - ReadBlockStart];
                        tempOn = regs[0x0010 - ReadBlockStart] != 0;
                        speedOn = regs[0x0011 - ReadBlockStart] != 0;

                        InfoLog($"获取所有数据:外置 {extTemp}℃ 内置 {intTemp}℃ 转速 {speedMeasured} RPM " +
                                $"温度设定 {tempSv}℃ 速度设定 {speedSv} RPM 温度开关 {tempOn} 速度开关 {speedOn} 状态位 0x{bits:X4}");
                    }

                    // 把本轮读数推给画布上的自定义控件(仅变化时推,避免刷屏)
                    PushReadingsToUI(extTemp, tempSv, speedMeasured, speedSv, tempOn, speedOn);

                    return new DeviceParameters()
                    {
                        Variables = new ObservableCollection<ParameterBase>()
                        {
                            new NumberParameter("ExternalTemperature", -30, 430, extTemp, "外置温度", true, "℃"),
                            new NumberParameter("InternalTemperature", -30, 630, intTemp, "内置温度", true, "℃"),
                            new NumberParameter("SpeedMeasured", 0, 6000, speedMeasured, "速度测量值", true, "RPM"),
                            new NumberParameter("TemperatureSV", 0, 600, tempSv, "温度设定值", true, "℃"),
                            new NumberParameter("SpeedSV", 0, 6000, speedSv, "速度设定值", true, "RPM"),
                            new NumberParameter("TimeHourSV", 0, 99, hourSv, "时间设定-小时", true, "小时"),
                            new NumberParameter("TimeMinuteSV", 0, 59, minuteSv, "时间设定-分钟", true, "分钟"),
                            new NumberParameter("TimeSecondSV", 0, 59, secondSv, "时间设定-秒", true, "秒"),
                            new NumberParameter("TimerHour", 0, 99, timerH, "计时-小时", true, "小时"),
                            new NumberParameter("TimerMinute", 0, 59, timerM, "计时-分钟", true, "分钟"),
                            new NumberParameter("TimerSecond", 0, 59, timerS, "计时-秒", true, "秒"),
                            new NumberParameter("TempMaxSetting", 0, 600, tempMax, "温度最大设定值", true, "℃"),
                            new NumberParameter("TempMinSetting", 0, 600, tempMin, "温度最小设定值", true, "℃"),
                            new BooleanParameter("TemperatureSwitch", tempOn, "温度开关状态", true).WithLabels("启动", "停止"),
                            new BooleanParameter("SpeedSwitch", speedOn, "速度开关状态", true).WithLabels("启动", "停止"),
                            new BooleanParameter("ExtTempAlarm", (bits & 0x0001) != 0, "外置温度异常", true),
                            new BooleanParameter("IntTempAlarm", (bits & 0x0002) != 0, "内置温度异常", true),
                            new BooleanParameter("UpperDeviationAlarm", (bits & 0x0004) != 0, "上偏差报警", true),
                            new BooleanParameter("SensorFallOffAlarm", (bits & 0x0008) != 0, "传感器脱落报警", true),
                            new BooleanParameter("IntTempProtect", (bits & 0x0010) != 0, "内置温度保护", true),
                            new BooleanParameter("MotorHallFault", (bits & 0x0020) != 0, "电机霍尔故障", true),
                            new BooleanParameter("HeatingOutput", (bits & 0x0040) != 0, "加热输出中", true),
                            new BooleanParameter("TimerFinished", (bits & 0x0080) != 0, "定时结束", true)
                        }
                    };
                })
            });
        }
    }
}
