// SyringePump_Tricontinent_C3000 的一部分：指令。整个驱动的说明在 SyringePump_Tricontinent_C3000.cs 里。
using System.Linq;
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;

namespace SyringePump_Tricontinent_C3000
{
    public partial class SyringePump_Tricontinent_C3000
    {
        /// <summary>初始化用哪个口：0 是泵自己的默认，1~6 是口的编号。</summary>
        private static (double, string)[] PortChoices()
            => Enumerable.Range(0, 7).Select(i => ((double)i, i == 0 ? "默认" : $"{i} 号口")).ToArray();

        private void InitializeCommands()
        {
            // ════════════ 初始化 ════════════
            Commands.Add(new DeviceCommand()
            {
                Name = "初始化",
                HelpText = "上电后必须先做一次初始化(Z/Y),否则所有移动命令都会报「设备未初始化」。" +
                           "方向决定阀位编号是从注射器侧顺时针还是逆时针数;非分配阀则决定初始化后停在左位还是右位。" +
                           "初始化会把柱塞排空并回零,执行前请确认管路里的液体可以被排掉。",
                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Clockwise", true, "阀位编号方向", true).WithLabels("顺时针 (Z)", "逆时针 (Y)"),
                        new NumberParameter("InputPort", 0, 6, 0, "初始化用的进液口", true).WithChoices(PortChoices()),
                        new NumberParameter("OutputPort", 0, 6, 0, "初始化用的出液口", true).WithChoices(PortChoices())
                    }
                },
                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "初始化成功", true),
                        new StringParameter("Error", "", "错误描述", true)
                    }
                },
                AsyncAction = WrapAction("初始化", async parameter =>
                {
                    SyncAddress();
                    bool cw = parameter.GetValue<bool>("Clockwise");
                    int inPort = (int)parameter.GetValue<double>("InputPort");
                    int outPort = (int)parameter.GetValue<double>("OutputPort");

                    OnStateChanged("CommandState_初始化", CommandExecutionState.Running);

                    if (IsSimulationMode)
                    {
                        await Task.Delay(1500);
                        _simInitialized = true;
                        _simPlungerSteps = 0;
                        OnStateChanged("CommandState_初始化", CommandExecutionState.Succeeded);
                        return InitResult(true, "");
                    }

                    // 参数是逗号分隔的三元组:柱塞初始化力度(留空用默认)、进液口、出液口。
                    // 非分配阀会忽略后两个。
                    string args = "," + inPort + "," + outPort;
                    var r = await SendActionAsync((cw ? CmdInitAllCw : CmdInitAllCcw) + args);

                    if (r.Ok)
                    {
                        // 初始化本身要跑十几秒,等它做完再返回,免得配方里下一步立刻打量却报「柱塞移动不允许」
                        await WaitUntilIdleAsync();
                        _lastInitialized = true;
                        _lastPlungerSteps = 0;
                    }
                    InfoLog($"初始化({(cw ? "CW" : "CCW")}):{(r.Ok ? "成功" : r.Error)}");

                    OnStateChanged("CommandState_初始化",
                        r.Ok ? CommandExecutionState.Succeeded : CommandExecutionState.Failed);
                    return InitResult(r.Ok, r.Error);
                })
            });

            // ════════════ 阀门控制 ════════════
            Commands.Add(new DeviceCommand()
            {
                Name = "阀门控制",
                HelpText = "切换集成分配阀的位置。写法有两套,取决于阀的型号:\n" +
                           "  IOBE 表示法(Y 型/90°/T 型阀):I=进样口, O=出样口, B=旁通, E=额外口\n" +
                           "  编号表示法(6 通分配阀):I1~I6 顺时针转过去,O1~O6 逆时针转过去\n" +
                           "选哪个方向不影响最终位置,只影响转过去要多久 —— 挑近的那个方向。",
                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new StringParameter("ValvePosition", "I", "阀位(I/O/B/E 或 I1~I6/O1~O6)", true)
                        {
                            Options = new ObservableCollection<string>()
                            {
                                "I", "O", "B", "E",
                                "I1", "I2", "I3", "I4", "I5", "I6",
                                "O1", "O2", "O3", "O4", "O5", "O6"
                            }
                        }
                    }
                },
                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "切换成功", true),
                        new StringParameter("Error", "", "错误描述", true)
                    }
                },
                AsyncAction = WrapAction("阀门控制", async parameter =>
                {
                    SyncAddress();
                    string pos = (parameter.GetValue<string>("ValvePosition") ?? "I").Trim().ToUpperInvariant();

                    OnStateChanged("CommandState_阀门控制", CommandExecutionState.Running);

                    if (IsSimulationMode)
                    {
                        await Task.Delay(500);
                        _simValvePos = pos.ToLowerInvariant();
                        OnStateChanged("ValvePosition", pos);
                        OnStateChanged("CommandState_阀门控制", CommandExecutionState.Succeeded);
                        return InitResult(true, "");
                    }

                    string head = pos.Substring(0, 1);
                    string tail = pos.Length > 1 ? pos.Substring(1) : "";
                    string cmd = head switch
                    {
                        "I" => CmdValveIn + tail,
                        "O" => CmdValveOut + tail,
                        "B" => CmdValveBypass,
                        "E" => CmdValveExtra,
                        _ => null
                    };

                    if (cmd == null)
                    {
                        OnStateChanged("CommandState_阀门控制", CommandExecutionState.Failed);
                        return InitResult(false, $"未知阀位 <{pos}>");
                    }

                    // 阀正在转的时候再发命令会被拒,先等空闲
                    await WaitUntilIdleAsync();
                    var r = await SendActionAsync(cmd);
                    if (r.Ok)
                    {
                        await WaitUntilIdleAsync();
                        _lastValvePos = pos;
                        OnStateChanged("ValvePosition", pos);
                    }
                    InfoLog($"阀门切到 {pos}:{(r.Ok ? "成功" : r.Error)}");

                    OnStateChanged("CommandState_阀门控制",
                        r.Ok ? CommandExecutionState.Succeeded : CommandExecutionState.Failed);
                    return InitResult(r.Ok, r.Error);
                })
            });

            // ════════════ 吸液 ════════════
            Commands.Add(new DeviceCommand()
            {
                Name = "吸液",
                HelpText = "按体积相对吸液(P 命令)。体积会按「注射器规格」和「分辨率模式」换成步数。" +
                           "吸之前请确认阀位已经切到进液口,否则泵会回「当前阀位不允许柱塞移动」。" +
                           "超出剩余行程时泵会拒绝执行而不是吸一半。",
                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("Volume", 0, 50, 1, "吸液体积", true, "mL"),
                        new BooleanParameter("WaitForCompletion", true, "等动作完成后再返回", true)
                    }
                },
                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "执行成功", true),
                        new NumberParameter("Steps", 0, 24000, 0, "换算出的步数", true, "步"),
                        new StringParameter("Error", "", "错误描述", true)
                    }
                },
                AsyncAction = WrapAction("吸液", MoveActionFactory(CmdPickupRel, "吸液", +1))
            });

            // ════════════ 排液 ════════════
            Commands.Add(new DeviceCommand()
            {
                Name = "排液",
                HelpText = "按体积相对排液(D 命令)。规则与吸液相同,只是方向相反。" +
                           "排之前请确认阀位已经切到出液口。",
                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("Volume", 0, 50, 1, "排液体积", true, "mL"),
                        new BooleanParameter("WaitForCompletion", true, "等动作完成后再返回", true)
                    }
                },
                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "执行成功", true),
                        new NumberParameter("Steps", 0, 24000, 0, "换算出的步数", true, "步"),
                        new StringParameter("Error", "", "错误描述", true)
                    }
                },
                AsyncAction = WrapAction("排液", MoveActionFactory(CmdDispenseRel, "排液", -1))
            });

            // ════════════ 移动到绝对位置 ════════════
            Commands.Add(new DeviceCommand()
            {
                Name = "移动到绝对位置",
                HelpText = "把柱塞移到指定的绝对液量(A 命令)。0 表示排空回零。" +
                           "比「吸液/排液」更适合做定量:相对移动的误差会累积,绝对定位不会。",
                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("Volume", 0, 50, 0, "目标液量(0=排空回零)", true, "mL"),
                        new BooleanParameter("WaitForCompletion", true, "等动作完成后再返回", true)
                    }
                },
                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "执行成功", true),
                        new NumberParameter("Steps", 0, 24000, 0, "换算出的步数", true, "步"),
                        new StringParameter("Error", "", "错误描述", true)
                    }
                },
                AsyncAction = WrapAction("移动到绝对位置", MoveActionFactory(CmdMoveAbs, "移动到绝对位置", 0))
            });

            // ════════════ 设置速度 ════════════
            Commands.Add(new DeviceCommand()
            {
                Name = "设置速度",
                HelpText = "设置柱塞最高速度档位(S 命令,0~40)。数字越小越快:" +
                           "0 档在 N0 模式下是 6000 步/秒(约 2 秒走完满行程),40 档是 10 步/秒。上电默认 11 档。" +
                           "粘稠液体或大针筒要往高档位调,否则会失步。",
                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("SpeedCode", 0, 40, 11, "速度档位(0 最快,40 最慢)", true)
                    }
                },
                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "设置成功", true),
                        new StringParameter("Error", "", "错误描述", true)
                    }
                },
                AsyncAction = WrapAction("设置速度", async parameter =>
                {
                    SyncAddress();
                    int code = (int)AsciiLineProtocol.Clamp(parameter.GetValue<double>("SpeedCode"), 0, 40);

                    if (IsSimulationMode)
                    {
                        await Task.Delay(150);
                        return InitResult(true, "");
                    }

                    var r = await SendActionAsync(CmdSetSpeedCode + code);
                    InfoLog($"设置速度档位 {code}:{(r.Ok ? "成功" : r.Error)}");
                    return InitResult(r.Ok, r.Error);
                })
            });

            // ════════════ 设置分辨率 ════════════
            Commands.Add(new DeviceCommand()
            {
                Name = "设置分辨率",
                HelpText = "切换柱塞步进模式(N 命令)。N0=3000 步满行程(上电默认),N1/N2=24000 步微步模式。" +
                           "切完记得把设备参数里的「分辨率模式」也改成一样的,否则体积换算会差 8 倍。",
                InputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new StringParameter("ResolutionMode", "N0", "分辨率模式", true)
                        {
                            Options = new ObservableCollection<string>() { "N0", "N1", "N2" }
                        }
                    }
                },
                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "设置成功", true),
                        new StringParameter("Error", "", "错误描述", true)
                    }
                },
                AsyncAction = WrapAction("设置分辨率", async parameter =>
                {
                    SyncAddress();
                    string mode = (parameter.GetValue<string>("ResolutionMode") ?? "N0").Trim().ToUpperInvariant();
                    if (mode != "N0" && mode != "N1" && mode != "N2")
                        return InitResult(false, $"未知分辨率模式 <{mode}>");

                    if (IsSimulationMode)
                    {
                        await Task.Delay(150);
                        return InitResult(true, "");
                    }

                    // 命令是 N + 模式号,拼出来正好就是 "N0"/"N1"/"N2"
                    var r = await SendActionAsync(CmdSetResolution + mode.Substring(1));
                    if (r.Ok)
                    {
                        Parameters.SetValue("分辨率模式", mode);
                        InfoLog($"分辨率切到 {mode},满行程 {StrokeIncrements(mode)} 步");
                    }
                    return InitResult(r.Ok, r.Error);
                })
            });

            // ════════════ 停止 ════════════
            Commands.Add(new DeviceCommand()
            {
                Name = "停止",
                HelpText = "立即终止当前动作(T 命令),已排进缓冲区的后续命令也一并作废。" +
                           "急停用。停完柱塞停在半路,后续要么继续绝对定位,要么重新初始化。",
                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new BooleanParameter("Success", false, "已停止", true),
                        new StringParameter("Error", "", "错误描述", true)
                    }
                },
                AsyncAction = WrapAction("停止", async parameter =>
                {
                    SyncAddress();

                    if (IsSimulationMode)
                    {
                        await Task.Delay(100);
                        return InitResult(true, "");
                    }

                    var r = await SendActionAsync(CmdTerminate);
                    InfoLog($"停止:{(r.Ok ? "成功" : r.Error)}");
                    return InitResult(r.Ok, r.Error);
                })
            });

            // ════════════ 获取所有数据 ════════════
            Commands.Add(new DeviceCommand()
            {
                Name = "获取所有数据",
                HelpText = "依次查柱塞位置(?)、阀位(?6)、初始化状态(?19)与状态字节(?Q)。" +
                           "状态字节每一帧应答都带,所以「是否忙」「有没有报错」是顺带拿到的,不额外占报文。",
                OutputParameters = new DeviceParameters()
                {
                    Variables = new ObservableCollection<ParameterBase>()
                    {
                        new NumberParameter("CurrentVolume", 0, 50, 0, "当前液量", true, "mL"),
                        new NumberParameter("PlungerSteps", 0, 24000, 0, "柱塞步数", true, "步"),
                        new StringParameter("ValvePosition", "", "阀位", true),
                        new BooleanParameter("IsIdle", true, "空闲(状态字节 bit5)", true),
                        new BooleanParameter("IsInitialized", false, "已初始化", true),
                        new StringParameter("ErrorText", "", "错误描述", true),
                        new BooleanParameter("HasError", false, "存在错误", true)
                    }
                },
                AsyncAction = WrapAction("获取所有数据", async parameter =>
                {
                    SyncAddress();
                    double stroke = StrokeIncrements(GetResolutionMode());
                    double syringeMl = GetSyringeVolumeMl();

                    if (IsSimulationMode)
                    {
                        await Task.Delay(150);
                        _lastPlungerSteps = _simPlungerSteps;
                        _lastValvePos = _simValvePos.ToUpperInvariant();
                        _lastIdle = true;
                        _lastInitialized = _simInitialized;
                        _lastError = "无错误";
                    }
                    else
                    {
                        // 这几处只看数据段不看 Ok:泵带着错误标志时照样会回真实的位置数据,
                        // 拿 Ok 当门槛的话,一旦出现"未初始化"这类持续性错误,界面上的位置就永远停在旧值了。
                        var pos = await QuerySafeAsync(CmdGetPlungerPos);
                        if (!string.IsNullOrWhiteSpace(pos.Data))
                            _lastPlungerSteps = AsciiLineProtocol.ParseInt(pos.Data, _lastPlungerSteps);

                        var valve = await QuerySafeAsync(CmdGetValvePos);
                        if (!string.IsNullOrWhiteSpace(valve.Data))
                            _lastValvePos = valve.Data.Trim().ToUpperInvariant();

                        var init = await QuerySafeAsync(CmdGetInitStatus);
                        if (!string.IsNullOrWhiteSpace(init.Data))
                            _lastInitialized = init.Data.Trim() == "1";

                        // ?Q 只是为了刷新状态字节:忙/闲与错误码都在应答头里
                        var st = await QuerySafeAsync(CmdGetStatus);
                        _lastIdle = st.Idle;
                        _lastError = st.Error;

                        InfoLog($"读数:柱塞 {_lastPlungerSteps} 步 阀位 {_lastValvePos} " +
                                $"{(_lastIdle ? "空闲" : "忙")} {_lastError}");
                    }

                    double volume = Math.Round(_lastPlungerSteps / stroke * syringeMl, 4);
                    if (Math.Abs(volume - _lastVolume) > 1e-6)
                    {
                        _lastVolume = volume;
                        OnStateChanged("CurrentVolume", volume);
                    }

                    return new DeviceParameters()
                    {
                        Variables = new ObservableCollection<ParameterBase>()
                        {
                            new NumberParameter("CurrentVolume", 0, 50, volume, "当前液量", true, "mL"),
                            new NumberParameter("PlungerSteps", 0, 24000, _lastPlungerSteps, "柱塞步数", true, "步"),
                            new StringParameter("ValvePosition", _lastValvePos, "阀位", true),
                            new BooleanParameter("IsIdle", _lastIdle, "空闲(状态字节 bit5)", true),
                            new BooleanParameter("IsInitialized", _lastInitialized, "已初始化", true),
                            new StringParameter("ErrorText", _lastError, "错误描述", true),
                            new BooleanParameter("HasError", _lastError != "无错误", "存在错误", true)
                        }
                    };
                })
            });
        }
    }
}
