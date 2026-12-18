// BoxunShaker_ModbusRTU 的一部分：指令。整个驱动的说明在 BoxunShaker_ModbusRTU.cs 里。
using DevicePlugins.Devices;
using System.Collections.ObjectModel;

namespace BoxunShaker_ModbusRTU
{
    public partial class BoxunShaker_ModbusRTU
    {
        private static DeviceParameters Vars(params ParameterBase[] items) => new() { Variables = new ObservableCollection<ParameterBase>(items) };

        private static NumberParameter Temp(string name, double value, string text) => new(name, -50, 200, value, text, true, "℃");
        private static NumberParameter Rpm(string name, double value, string text) => new(name, 0, 1000, value, text, true, "RPM");
        // 时间的单位厂家文档没写：寄存器里是多少就是多少
        private static NumberParameter Time(string name, double value, string text) => new(name, 0, 65535, value, text + "（单位厂家没写，原样读写）", true);

        private double ToTemp(ushort raw) => unchecked((short)raw) / TempScale;
        private ushort FromTemp(double celsius) => unchecked((ushort)(short)Math.Clamp(Math.Round(celsius * TempScale), short.MinValue, short.MaxValue));

        private void InitializeCommands()
        {
            // ════════ 读数：定时采集从这里取 ════════
            Commands.Add(new DeviceCommand()
            {
                Name = "获取所有数据",
                HelpText = "读测量温度、设定温度（0x10、0x11）、测量转速、设定转速（0x16、0x17），再读设备启停（0x1000）、电机（0x1002）、照明（0x1005）。",
                OutputParameters = Vars(
                    Temp("Temperature", 0, "测量温度"), Temp("TemperatureSV", 0, "设定温度"),
                    Rpm("Speed", 0, "测量转速"), Rpm("SpeedSV", 0, "设定转速"),
                    new BooleanParameter("Running", false, "设备运行", true).WithLabels("运行", "停止"),
                    new BooleanParameter("MotorRunning", false, "电机", true).WithLabels("运行", "停止"),
                    new BooleanParameter("Light", false, "照明", true).WithLabels("开", "关")),
                AsyncAction = AsyncWrapAction("获取所有数据", async _ =>
                {
                    ComId = Parameters.GetValue<string>("DeviceId");
                    double temp, tempSv, speed, speedSv;
                    bool run, motor, light;
                    if (IsSimulationMode)
                    {
                        await Task.Delay(200);
                        lock (_simLock)
                        {
                            var (target, _, rpm) = _simSegments[0];
                            // 运行着：温度朝设定值走，电机开着才转；停了：温度回室温，转速掉到 0
                            _simTemp += ((_simRun ? target : 25) - _simTemp) * 0.08 + SimulationHub.Noise(0.05);
                            _simSpeed += ((_simRun && _simMotor ? rpm : 0) - _simSpeed) * 0.4;
                            if (_simSpeed < 0.5) _simSpeed = 0;
                            temp = Math.Round(_simTemp, 1); tempSv = target; speed = Math.Round(_simSpeed); speedSv = rpm;
                            run = _simRun; motor = _simMotor; light = _simLight;
                        }
                    }
                    else
                    {
                        var t = await ReadInputAsync(RegTempPv, 2);
                        var s = await ReadInputAsync(RegSpeedPv, 2);
                        temp = ToTemp(t[0]); tempSv = ToTemp(t[1]); speed = s[0]; speedSv = s[1];
                        run = (await ReadHoldingAsync(RegRun))[0] != 0;
                        motor = (await ReadHoldingAsync(RegMotor))[0] != 0;
                        light = (await ReadHoldingAsync(RegLight))[0] != 0;
                    }
                    return Vars(
                        Temp("Temperature", temp, "测量温度"), Temp("TemperatureSV", tempSv, "设定温度"),
                        Rpm("Speed", speed, "测量转速"), Rpm("SpeedSV", speedSv, "设定转速"),
                        new BooleanParameter("Running", run, "设备运行", true).WithLabels("运行", "停止"),
                        new BooleanParameter("MotorRunning", motor, "电机", true).WithLabels("运行", "停止"),
                        new BooleanParameter("Light", light, "照明", true).WithLabels("开", "关"));
                })
            });

            // ════════ 开关：写完读回来 ════════
            AddSwitch("设备启停", "Run", "设备", "启动", "停止", RegRun,
                "写 0x1000：1 启动、0 停止。厂家注明设备要有许可才生效，所以写完读回来看是不是真的变了。", v => _simRun = v);
            AddSwitch("电机启停", "Motor", "电机", "启动", "停止", RegMotor,
                "写 0x1002：1 启动、0 停止。厂家注明设备要有许可才生效，所以写完读回来看是不是真的变了。", v => _simMotor = v);
            AddSwitch("照明开关", "Light", "照明", "开", "关", RegLight,
                "写 0x1005：1 开、0 关（厂家文档里叫「太阳光输出」）。", v => _simLight = v);

            // ════════ 定值模式的设定值 ════════
            Commands.Add(new DeviceCommand()
            {
                Name = "读取定值设定",
                HelpText = "读定值模式的设定温度、设定时间、设定转速（厂家文档的 2000 / 2009 / 2010）。",
                OutputParameters = Vars(Temp("TemperatureSV", 0, "设定温度"), Time("TimeSV", 0, "设定时间"), Rpm("SpeedSV", 0, "设定转速")),
                AsyncAction = AsyncWrapAction("读取定值设定", async _ => await ReadSegmentAsync(0))
            });
            AddSetpoint("设置定值温度", "TargetTemperature", "℃", Temp("TargetTemperature", 37, "设定温度"), a => a.Temp, v => FromTemp(v), raw => ToTemp(raw),
                (s, v) => s with { Temp = v });
            AddSetpoint("设置定值转速", "TargetSpeed", "RPM", Rpm("TargetSpeed", 150, "设定转速"), a => a.Speed, v => (ushort)Math.Round(v), raw => raw,
                (s, v) => s with { Speed = (int)Math.Round(v) });
            AddSetpoint("设置定值时间", "TargetTime", "", Time("TargetTime", 0, "设定时间"), a => a.Time, v => (ushort)Math.Round(v), raw => raw,
                (s, v) => s with { Time = (int)Math.Round(v) });

            // ════════ 程序段 ════════
            Commands.Add(new DeviceCommand()
            {
                Name = "读取程序段",
                HelpText = $"读第几段（1～{MaxSegment}）的设定温度、设定时间、设定转速。",
                InputParameters = Vars(new NumberParameter("Segment", 1, MaxSegment, 1, "第几段", true)),
                OutputParameters = Vars(new NumberParameter("Segment", 1, MaxSegment, 1, "第几段", true),
                    Temp("TemperatureSV", 0, "设定温度"), Time("TimeSV", 0, "设定时间"), Rpm("SpeedSV", 0, "设定转速")),
                AsyncAction = AsyncWrapAction("读取程序段", async p =>
                {
                    int segment = SegmentOf(p);
                    var r = await ReadSegmentAsync(segment);
                    r.Variables.Insert(0, new NumberParameter("Segment", 1, MaxSegment, segment, "第几段", true));
                    return r;
                })
            });
            Commands.Add(new DeviceCommand()
            {
                Name = "设置程序段",
                HelpText = $"改第几段（1～{MaxSegment}）的设定温度、设定时间、设定转速。三个都先读一次（读不通就一个都不写），写完读回来对。",
                InputParameters = Vars(new NumberParameter("Segment", 1, MaxSegment, 1, "第几段", true),
                    Temp("TargetTemperature", 37, "设定温度"), Time("TargetTime", 0, "设定时间"), Rpm("TargetSpeed", 150, "设定转速")),
                OutputParameters = Vars(new BooleanParameter("Success", false, "写进去了", true), new NumberParameter("Segment", 1, MaxSegment, 1, "第几段", true),
                    Temp("TemperatureSV", 0, "设定温度"), Time("TimeSV", 0, "设定时间"), Rpm("SpeedSV", 0, "设定转速")),
                AsyncAction = AsyncWrapAction("设置程序段", async p =>
                {
                    int segment = SegmentOf(p);
                    double temp = p.GetValue<double>("TargetTemperature"), time = p.GetValue<double>("TargetTime"), speed = p.GetValue<double>("TargetSpeed");
                    if (IsSimulationMode)
                    {
                        await Task.Delay(200);
                        lock (_simLock) _simSegments[segment] = (temp, (int)Math.Round(time), (int)Math.Round(speed));
                    }
                    else
                    {
                        var a = SetpointAddresses(segment);
                        // 先都读一次：有一个读不通就一个都不写（地址的写法没和真机核对过）
                        foreach (var register in new[] { a.Temp, a.Time, a.Speed }) await ReadHoldingAsync(register);
                        await WriteCheckedAsync(a.Temp, FromTemp(temp), "设定温度");
                        await WriteCheckedAsync(a.Time, (ushort)Math.Round(time), "设定时间");
                        await WriteCheckedAsync(a.Speed, (ushort)Math.Round(speed), "设定转速");
                    }
                    var r = await ReadSegmentAsync(segment);
                    r.Variables.Insert(0, new NumberParameter("Segment", 1, MaxSegment, segment, "第几段", true));
                    r.Variables.Insert(0, new BooleanParameter("Success", true, "写进去了", true));
                    return r;
                })
            });
        }

        private static int SegmentOf(DeviceParameters p)
        {
            int segment = (int)Math.Round(p.GetValue<double>("Segment"));
            if (segment < 1 || segment > MaxSegment) throw new ArgumentOutOfRangeException(nameof(segment), $"程序段只有 1～{MaxSegment}");
            return segment;
        }

        // 第几段（0 = 定值模式）的三个设定值
        private async Task<DeviceParameters> ReadSegmentAsync(int segment)
        {
            ComId = Parameters.GetValue<string>("DeviceId");
            double temp; int time, speed;
            if (IsSimulationMode)
            {
                await Task.Delay(200);
                lock (_simLock) (temp, time, speed) = _simSegments.TryGetValue(segment, out var s) ? s : (0, 0, 0);
            }
            else
            {
                var a = SetpointAddresses(segment);
                temp = ToTemp((await ReadHoldingAsync(a.Temp))[0]);
                time = (await ReadHoldingAsync(a.Time))[0];
                speed = (await ReadHoldingAsync(a.Speed))[0];
            }
            return Vars(Temp("TemperatureSV", temp, "设定温度"), Time("TimeSV", time, "设定时间"), Rpm("SpeedSV", speed, "设定转速"));
        }

        // 写一个寄存器，再读回来对：设备回了「写好了」不等于它采用了
        private async Task WriteCheckedAsync(ushort register, ushort value, string what)
        {
            await WriteAsync(register, value);
            var back = (await ReadHoldingAsync(register))[0];
            if (back != value)
                throw new InvalidOperationException($"{what}没写成：往 0x{register:X4} 写了 {value}，读回来是 {back}");
        }

        private void AddSwitch(string name, string key, string what, string on, string off, ushort register, string help, Action<bool> simulate)
        {
            Commands.Add(new DeviceCommand()
            {
                Name = name,
                HelpText = help,
                InputParameters = Vars(new BooleanParameter(key, false, what, true).WithLabels(on, off)),
                OutputParameters = Vars(new BooleanParameter("Success", false, "设备照做了", true), new BooleanParameter(key, false, what + "现在的状态", true).WithLabels(on, off)),
                AsyncAction = AsyncWrapAction(name, async p =>
                {
                    ComId = Parameters.GetValue<string>("DeviceId");
                    bool want = p.GetValue<bool>(key);
                    bool now;
                    if (IsSimulationMode)
                    {
                        await Task.Delay(200);
                        lock (_simLock) simulate(want);
                        now = want;
                    }
                    else
                    {
                        await WriteAsync(register, (ushort)(want ? 1 : 0));
                        now = (await ReadHoldingAsync(register))[0] != 0;
                        if (now != want)
                            throw new InvalidOperationException($"{what}没有{(want ? on : off)}：指令设备收下了，但读回来还是「{(now ? on : off)}」"
                                + (register == RegLight ? "" : "。厂家注明启停要设备有许可（lic_ok=1）才生效"));
                    }
                    return Vars(new BooleanParameter("Success", true, "设备照做了", true), new BooleanParameter(key, now, what + "现在的状态", true).WithLabels(on, off));
                })
            });
        }

        private void AddSetpoint(string name, string key, string unit, NumberParameter input, Func<(ushort Temp, ushort Time, ushort Speed), ushort> pick,
            Func<double, ushort> toRaw, Func<ushort, double> fromRaw, Func<(double Temp, int Time, int Speed), double, (double Temp, int Time, int Speed)> simulate)
        {
            NumberParameter Out(double v) => new("SetValue", input.MinValue, input.MaxValue, v, "读回来的值", true, unit);
            Commands.Add(new DeviceCommand()
            {
                Name = name,
                HelpText = "先读一次这个寄存器（读不通就不写）→ 写 → 读回来对一下。设定值的地址和换算都还没和真机核对过，见设备参数。",
                InputParameters = Vars(input),
                OutputParameters = Vars(new BooleanParameter("Success", false, "写进去了", true), Out(0)),
                AsyncAction = AsyncWrapAction(name, async p =>
                {
                    ComId = Parameters.GetValue<string>("DeviceId");
                    double want = p.GetValue<double>(key);
                    if (want < input.MinValue || want > input.MaxValue) throw new ArgumentOutOfRangeException(key, $"{want} 不在 {input.MinValue}～{input.MaxValue} 里");
                    double back;
                    if (IsSimulationMode)
                    {
                        await Task.Delay(200);
                        lock (_simLock) _simSegments[0] = simulate(_simSegments[0], want);
                        back = want;
                    }
                    else
                    {
                        ushort register = pick(SetpointAddresses(0));
                        await ReadHoldingAsync(register);
                        await WriteCheckedAsync(register, toRaw(want), name);
                        back = fromRaw((await ReadHoldingAsync(register))[0]);
                    }
                    return Vars(new BooleanParameter("Success", true, "写进去了", true), Out(back));
                })
            });
        }
    }
}
