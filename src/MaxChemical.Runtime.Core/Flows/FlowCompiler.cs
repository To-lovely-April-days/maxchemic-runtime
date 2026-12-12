using System.Globalization;
using DevicePlugins.Devices;
using MaxChemical.Contracts;

namespace MaxChemical.Runtime.Core.Flows;

/// <summary>编译时查设备和命令用。Runtime 里由设备注册表提供（部署好的设备实例）。</summary>
public interface IFlowDeviceCatalog
{
    bool TryGetDevice(string deviceId, out IDevice device);
}

public sealed record FlowCompileResult(FlowDefinition? Flow, IReadOnlyList<FlowDiagnosticDto> Diagnostics)
{
    public bool HasErrors => Diagnostics.Any(d => d.Severity == FlowDiagnosticSeverity.Error);
}

/// <summary>
/// 把存档的节点树编译成不可变的 FlowDefinition，并做校验（架构 4.4.2）：
/// 设备是否部署、命令是否存在、参数、变量名、分支结构。
///
/// 字段映射和旧引擎读属性的方式一致（默认值也一样），分支：
/// If 子节点按 ExecutionProperties.BranchType（True / False，没写算 True）；
/// 并行子节点按 BranchIndex 分组（没写算 0），按编号排序；循环子节点按 LoopChildIndex 排序。
///
/// 和旧引擎不一样的地方（都是旧引擎会悄悄出错的情况，改成编译时报出来）：
/// - 不认识的节点类型、比较符：旧引擎跳过节点 / 当成条件不成立，这里报错，不让运行。
/// - 枚举属性存成数字的（旧程序存档时枚举没转成字符串）：按枚举顺序认。旧引擎读等待时长单位时会把数字当成「秒」。
/// - If 的比较符写成 ==、&gt; 这类符号：旧引擎只在循环里认符号，If 里会当成条件不成立；这里统一都认。
/// - WaitIf 按「等待」节点编译（属性和等待节点一样），旧引擎没有实现它。
/// - 等待时长允许小数和变量（旧引擎执行时支持，但校验时只认整数）。
/// </summary>
public sealed class FlowCompiler
{
    private static readonly Dictionary<string, ConditionOperator> OperatorAliases = new(StringComparer.OrdinalIgnoreCase)
    {
        ["=="] = ConditionOperator.Equal, ["="] = ConditionOperator.Equal, ["Equals"] = ConditionOperator.Equal,
        ["!="] = ConditionOperator.NotEqual, ["<>"] = ConditionOperator.NotEqual, ["NotEquals"] = ConditionOperator.NotEqual,
        [">"] = ConditionOperator.GreaterThan, [">="] = ConditionOperator.GreaterThanOrEqual,
        ["<"] = ConditionOperator.LessThan, ["<="] = ConditionOperator.LessThanOrEqual,
    };

    // 旧程序 ComparisonOperator 枚举（存档里存成数字时按这个顺序）
    private static readonly ConditionOperator[] LegacyOperatorOrder =
    {
        ConditionOperator.Equal, ConditionOperator.NotEqual, ConditionOperator.GreaterThan, ConditionOperator.GreaterThanOrEqual,
        ConditionOperator.LessThan, ConditionOperator.LessThanOrEqual, ConditionOperator.Contains, ConditionOperator.NotContains,
    };

    public FlowCompileResult Compile(ProjectArchive archive, IFlowDeviceCatalog devices, string version,
        IReadOnlyDictionary<string, string>? parameterOverrides = null)
    {
        var ctx = new Ctx(archive, devices, parameterOverrides ?? new Dictionary<string, string>());

        if (archive.Nodes.Count == 0)
            ctx.Error(null, null, "流程里没有任何节点");

        CollectIds(archive.Nodes, ctx);
        ApplyOverrideCheck(ctx);

        var loops = CompileLoops(ctx);
        var nodes = CompileList(archive.Nodes, ctx, "");
        CheckWindows(ctx);
        CheckSamples(ctx);
        var defaultPolicy = ReadPolicy(archive.FlowProperties.TryGetValue("DefaultErrorPolicy", out var dp) ? dp : null, ctx, null, null) ?? ErrorPolicy.Abort;

        var flow = new FlowDefinition(
            FlowId: archive.FlowId,
            Version: version,
            Name: string.IsNullOrWhiteSpace(archive.FlowName) ? archive.ProjectName ?? "流程" : archive.FlowName,
            ProjectId: archive.ProjectId,
            ProjectName: archive.ProjectName,
            CompiledAt: DateTimeOffset.Now,
            Nodes: nodes,
            DeviceIds: ctx.UsedDevices.ToList(),
            DeviceDisplayNames: archive.DeviceDisplayNames,
            Variables: ctx.Variables.Values.ToList(),
            DefaultErrorPolicy: defaultPolicy,
            NodeCount: CountNodes(nodes),
            ParameterOverrides: new Dictionary<string, string>(ctx.Overrides))
        {
            ControlLoops = loops,
        };

        return new FlowCompileResult(ctx.HasErrors ? null : flow, ctx.Diagnostics);
    }

    public static int CountNodes(IEnumerable<FlowNode> nodes)
    {
        var n = 0;
        foreach (var node in nodes)
        {
            n++;
            n += node switch
            {
                IfNode i => CountNodes(i.Then) + CountNodes(i.Else),
                LoopNode l => CountNodes(l.Body),
                ParallelNode p => p.Branches.Sum(CountNodes),
                HoldNode h => CountNodes(h.Body),
                _ => 0,
            };
        }
        return n;
    }

    // ---- 节点 ----

    private IReadOnlyList<FlowNode> CompileList(IReadOnlyList<ArchiveNode> list, Ctx ctx, string path)
    {
        var result = new List<FlowNode>();
        for (var i = 0; i < list.Count; i++)
        {
            var node = CompileNode(list[i], ctx, path.Length == 0 ? i.ToString(CultureInfo.InvariantCulture) : $"{path}/{i}");
            if (node != null) result.Add(node);
        }
        return result;
    }

    private FlowNode? CompileNode(ArchiveNode a, Ctx ctx, string path)
    {
        // 时间窗要知道先后、谁套着谁：进来时记下第几个、外面是哪几层
        var myId = string.IsNullOrWhiteSpace(a.NodeId) ? "node-" + path.Replace('/', '-') : a.NodeId;
        ctx.Order.TryAdd(myId, ctx.Order.Count);
        ctx.Paths.TryAdd(myId, path);
        ctx.Ancestors.TryAdd(myId, ctx.Stack.ToHashSet(StringComparer.Ordinal));
        ctx.Stack.Push(myId);
        FlowNode? node;
        try { node = CompileNodeCore(a, ctx, path); }
        finally { ctx.Stack.Pop(); }
        if (node == null) return null;
        if (ReadWindow(a, ctx, node) is { } window) node = node with { Window = window };
        var hasLimit = a.ExecutionProperties.TryGetValue("TimeLimitSeconds", out var tl0) && Values.ToDouble(tl0, 0) > 0;
        if (!hasLimit && node is IfNode { Condition.Stale.Action: StaleAction.Wait })
            ctx.Warning(node.NodeId, node.DisplayName, "「读数旧了 → 等它更新」没设「最多做多久」：要是一直没有别的步骤去读，会一直等下去");
        // 这一步最多做多久（新设计器加的；旧存档没有）
        if (!a.ExecutionProperties.TryGetValue("TimeLimitSeconds", out var tl) || tl == null || (tl is string ts && ts.Trim().Length == 0)) return node;
        var limit = Values.ToDouble(tl, double.NaN);
        if (!double.IsFinite(limit) || limit <= 0)
        {
            ctx.Warning(node.NodeId, node.DisplayName, "「最多做多久」不是大于 0 的数，不限时");
            return node;
        }
        if (node is LoopNode { RunInBackground: true } or ParallelNode { Wait: ParallelWaitStrategy.NoWait })
        {
            ctx.Warning(node.NodeId, node.DisplayName, "这一步在后台跑、马上就往下走，「最多做多久」不起作用");
            return node;
        }
        if (node is EndNode or SetVariableNode or LogNode)
        {
            ctx.Warning(node.NodeId, node.DisplayName, "这一步是立刻做完的，「最多做多久」不起作用");
            return node;
        }
        if (limit > 7 * 86400) { ctx.Warning(node.NodeId, node.DisplayName, "「最多做多久」超过 7 天，按 7 天"); limit = 7 * 86400; }
        if (limit < 1) { ctx.Warning(node.NodeId, node.DisplayName, "「最多做多久」不到 1 s，按 1 s"); limit = 1; }
        return node with { TimeLimitSeconds = limit };
    }

    /// <summary>
    /// 时间窗（新设计器加的，存在 ExecutionProperties）：WindowAfter（前面哪一步的 ID）、WindowMinMinutes、WindowMaxMinutes、WindowOnMiss（alarm / pause / error）。
    /// </summary>
    private static TimeWindow? ReadWindow(ArchiveNode a, Ctx ctx, FlowNode node)
    {
        var after = Values.Str(a.ExecutionProperties, "WindowAfter", "")?.Trim();
        if (string.IsNullOrEmpty(after)) return null;
        double? Minutes(string key)
        {
            var raw = Values.Str(a.ExecutionProperties, key, "")?.Trim();
            if (string.IsNullOrEmpty(raw)) return null;
            if (!double.TryParse(raw, NumberStyles.Float, CultureInfo.InvariantCulture, out var m) || m < 0)
            {
                ctx.Warning(node.NodeId, node.DisplayName, $"时间窗的「{(key == "WindowMinMinutes" ? "至少隔" : "最多隔")}」不是数，不算");
                return null;
            }
            return m > 0 ? Math.Min(m, 7 * 24 * 60) * 60 : null;
        }
        var min = Minutes("WindowMinMinutes");
        var max = Minutes("WindowMaxMinutes");
        if (min == null && max == null)
        {
            ctx.Warning(node.NodeId, node.DisplayName, "时间窗选了从哪一步算，但「至少隔」「最多隔」都没填");
            return null;
        }
        if (min != null && max != null && min > max) ctx.Error(node.NodeId, node.DisplayName, "时间窗的「至少隔」比「最多隔」还长，永远做不到");
        var onMiss = (Values.Str(a.ExecutionProperties, "WindowOnMiss", "alarm") ?? "alarm").Trim().ToLowerInvariant();
        if (onMiss is not ("alarm" or "pause" or "error")) onMiss = "alarm";
        var w = new TimeWindow(after, min, max, onMiss);
        ctx.Windows.Add((node.NodeId, node.DisplayName, w));
        return w;
    }

    // 时间窗从哪一步算：那一步要有、要在这一步前面、不能是套着它的那一层（那一层做完时这一步早做完了）
    private static void CheckWindows(Ctx ctx)
    {
        foreach (var (id, name, w) in ctx.Windows)
        {
            if (w.AfterNodeId == id) ctx.Error(id, name, "时间窗不能从这一步自己算");
            else if (!ctx.Order.TryGetValue(w.AfterNodeId, out var at)) ctx.Error(id, name, "时间窗从哪一步算：那一步不在流程里了");
            else if (ctx.Ancestors.TryGetValue(id, out var up) && up.Contains(w.AfterNodeId)) ctx.Error(id, name, "时间窗不能从套着这一步的那一层算（那一层做完时这一步早就做完了）");
            else if (at > ctx.Order[id]) ctx.Error(id, name, "时间窗要从前面的步骤算");
            else if (!SameOrOuter(ctx.Paths.GetValueOrDefault(w.AfterNodeId), ctx.Paths.GetValueOrDefault(id)))
                ctx.Error(id, name, "时间窗要从同一层或外面一层前面的步骤算（别的分支、循环里面的那一步不一定做、不一定做完）");
        }
    }

    // 前面那一步所在的那一串，是不是这一步所在的那一串或者它外面的（路径像 "2/then/0"：去掉最后一段就是它在的那一串）
    private static bool SameOrOuter(string? anchorPath, string? myPath)
    {
        if (anchorPath == null || myPath == null) return true;
        var cut = anchorPath.LastIndexOf('/');
        var seq = cut < 0 ? "" : anchorPath[..cut];
        return seq.Length == 0 || myPath.StartsWith(seq + "/", StringComparison.Ordinal);
    }

    private FlowNode? CompileNodeCore(ArchiveNode a, Ctx ctx, string path)
    {
        var id = string.IsNullOrWhiteSpace(a.NodeId) ? "node-" + path.Replace('/', '-') : a.NodeId;
        var name = string.IsNullOrWhiteSpace(a.DisplayName) ? (a.DeviceCommandName ?? a.LogicCommandName ?? a.LogicCommandType ?? id) : a.DisplayName;
        var policy = ReadPolicy(a.ExecutionProperties.TryGetValue("ErrorPolicy", out var ep) ? ep : null, ctx, id, name);

        var isDevice = string.Equals(a.CommandType, "DeviceCommand", StringComparison.OrdinalIgnoreCase)
                       || (a.CommandType == null && !string.IsNullOrEmpty(a.DeviceCommandName));
        var isLogic = !isDevice && (string.Equals(a.CommandType, "LogicCommand", StringComparison.OrdinalIgnoreCase) || !string.IsNullOrEmpty(a.LogicCommandType));

        if (isDevice) return CompileDevice(a, ctx, id, name, policy);
        if (!isLogic)
        {
            ctx.Error(id, name, "节点既不是设备命令也不是逻辑命令");
            return null;
        }

        // 逻辑节点的属性：存档里的 + 本次运行的参数覆盖
        var props = new Dictionary<string, object?>(a.LogicProperties, StringComparer.Ordinal);
        foreach (var (param, value) in ctx.OverridesFor(id)) props[param] = value;

        switch ((a.LogicCommandType ?? "").Trim().ToLowerInvariant())
        {
            case "if": return CompileIf(a, props, ctx, id, name, policy, path);
            case "loop": return CompileLoop(a, props, ctx, id, name, policy, path);
            case "parallel": return CompileParallel(a, props, ctx, id, name, policy, path);
            case "wait":
            case "waitif": return CompileWait(props, ctx, id, name, policy);
            case "setvariable": return CompileSetVariable(props, ctx, id, name, policy);
            case "end": return new EndNode(id, name, policy);
            case "log": return CompileLog(props, ctx, id, name, policy);
            case "notify": return CompileNotify(props, ctx, id, name, policy);
            case "hold": return CompileHold(a, props, ctx, id, name, policy, path);
            case "sample": return CompileSample(props, ctx, id, name, policy);
            case "regulatestart":
            case "regulateset":
            case "regulatewait":
            case "regulatestop": return CompileRegulate(a.LogicCommandType!.Trim().ToLowerInvariant(), props, ctx, id, name, policy);
            default:
                ctx.Error(id, name, $"不认识的节点类型「{a.LogicCommandType}」");
                return null;
        }
    }

    private FlowNode? CompileDevice(ArchiveNode a, Ctx ctx, string id, string name, ErrorPolicy? policy)
    {
        if (string.IsNullOrWhiteSpace(a.DeviceCommandName))
        {
            ctx.Error(id, name, "设备命令节点没有命令名");
            return null;
        }
        if (string.IsNullOrWhiteSpace(a.BoundDeviceId))
        {
            ctx.Error(id, name, "设备命令节点没有绑定设备");
            return null;
        }

        var deviceLabel = ctx.DeviceLabel(a.BoundDeviceId, a.BoundDeviceName);
        var parameters = new Dictionary<string, string>(a.ParameterOverrides, StringComparer.Ordinal);
        foreach (var (param, value) in ctx.OverridesFor(id)) parameters[param] = value;

        if (!ctx.Devices.TryGetDevice(a.BoundDeviceId, out var device))
        {
            ctx.Error(id, name, $"用到的设备 {deviceLabel} 没有部署");
        }
        else
        {
            var cmd = device.Commands?.FirstOrDefault(c => c.Name == a.DeviceCommandName);
            if (cmd == null)
            {
                ctx.Error(id, name, $"设备 {deviceLabel} 没有命令「{a.DeviceCommandName}」");
            }
            else
            {
                CheckParameters(cmd, parameters, ctx, id, name);
            }
        }

        ctx.UsedDevices.Add(a.BoundDeviceId);
        return new DeviceCommandNode(id, name, policy, a.BoundDeviceId, a.BoundDeviceName, a.DeviceCommandName, parameters);
    }

    private static void CheckParameters(DeviceCommand cmd, IReadOnlyDictionary<string, string> parameters, Ctx ctx, string id, string name)
    {
        var defs = cmd.InputParameters?.Variables?.Where(v => v != null).ToDictionary(v => v.Name, StringComparer.Ordinal)
                   ?? new Dictionary<string, ParameterBase>();
        foreach (var (param, raw) in parameters)
        {
            if (!defs.TryGetValue(param, out var def))
            {
                ctx.Warning(id, name, $"命令「{cmd.Name}」没有参数「{param}」，这个设置不起作用");
                continue;
            }
            if (string.IsNullOrWhiteSpace(raw)) continue;
            // $变量 / ${变量}：执行时才知道是多少（那时候再查范围）；写法和有没有这个变量现在就查
            if (raw.TrimStart().StartsWith('$'))
            {
                var t = raw.Trim();
                var m = System.Text.RegularExpressions.Regex.Match(t, @"^\$(\{([^{}]+)\}|([^\s{}+\-*/()]+))$");
                if (!m.Success) ctx.Warning(id, name, $"参数「{param}」写的「{t}」像算式：Runtime 不会算，只能写一个 $变量");
                else
                {
                    var v = (m.Groups[2].Success ? m.Groups[2].Value : m.Groups[3].Value).Trim();
                    if (!v.Contains('.') && !ctx.Variables.ContainsKey(v))
                        ctx.Warning(id, name, $"参数「{param}」用的「{v}」前面没有设过（表的列名、设变量都没有这个名字）：执行时会出错");
                }
                continue;
            }
            switch (def)
            {
                case NumberParameter np:
                    if (!CommandParameters.TryParseNumber(raw, out var d))
                        ctx.Warning(id, name, $"参数「{param}」的值「{raw}」不是数字，执行时会用默认值 {Values.Format(np.Value)}");
                    else if (d < np.MinValue || d > np.MaxValue)
                        ctx.Warning(id, name, $"参数「{param}」= {Values.Format(d)} 超出范围 {Values.Format(np.MinValue)} ~ {Values.Format(np.MaxValue)}");
                    break;
                case BooleanParameter:
                    if (!CommandParameters.TryParseBool(raw, out _))
                        ctx.Warning(id, name, $"参数「{param}」的值「{raw}」不是 true / false，执行时会用默认值");
                    break;
                case EnumParameter ep:
                    if (!CommandParameters.TryParseEnum(ep.EnumType, raw, out _))
                        ctx.Warning(id, name, $"参数「{param}」的值「{raw}」不在可选项里，执行时会用默认值");
                    break;
            }
        }
    }

    private IfNode CompileIf(ArchiveNode a, Dictionary<string, object?> props, Ctx ctx, string id, string name, ErrorPolicy? policy, string path)
    {
        var condition = Stale(More(new FlowCondition(
            Values.Str(props, "LeftOperand", "") ?? "",
            ReadOperator(props.TryGetValue("Operator", out var op) ? op : "Equal", ctx, id, name),
            Values.Str(props, "RightOperand", "") ?? ""), props, ctx, id, name), props, ctx, id, name);

        if (string.IsNullOrWhiteSpace(condition.Left))
            ctx.Warning(id, name, "条件判断还没写条件（左边是空的），执行时按「不成立」走");
        var then = new List<ArchiveNode>();
        var @else = new List<ArchiveNode>();
        foreach (var child in a.Children)
        {
            var branch = Values.Str(child.ExecutionProperties, "BranchType", "True");
            if (string.Equals(branch, "True", StringComparison.OrdinalIgnoreCase)) then.Add(child);
            else if (string.Equals(branch, "False", StringComparison.OrdinalIgnoreCase)) @else.Add(child);
            else ctx.Warning(child.NodeId, child.DisplayName, $"节点不在条件判断「{name}」的任何分支里（BranchType={branch}），不会执行");
        }
        return new IfNode(id, name, policy, condition, CompileList(then, ctx, path + "/then"), CompileList(@else, ctx, path + "/else"));
    }

    private LoopNode CompileLoop(ArchiveNode a, Dictionary<string, object?> props, Ctx ctx, string id, string name, ErrorPolicy? policy, string path)
    {
        // 按一张表（新设计器加的）：当成固定次数（行数），每一遍设这一行的变量
        LoopTable? table = null;
        if (string.Equals(Values.Str(props, "LoopType", ""), "Table", StringComparison.OrdinalIgnoreCase))
        {
            var lv = Values.Str(props, "LoopVariable", "i");
            table = ReadTable(props.TryGetValue("Table", out var tb) ? tb : null, ctx, id, name, string.IsNullOrWhiteSpace(lv) ? "i" : lv);
            props = new Dictionary<string, object?>(props) { ["LoopType"] = "FixedCount", ["LoopCount"] = (table?.Rows.Count ?? 1).ToString(CultureInfo.InvariantCulture) };
        }
        if (!Values.TryEnum<LoopMode>(props.TryGetValue("LoopType", out var lt) ? lt : null, out var mode))
        {
            if (lt != null) ctx.Warning(id, name, $"循环类型「{lt}」不认识，按固定次数处理");
            mode = LoopMode.FixedCount;
        }

        var interval = Math.Max(0, Values.ToInt(props.TryGetValue("WaitTime", out var wt) ? wt : 10, 10));
        var variable = Values.Str(props, "LoopVariable", "i");
        if (string.IsNullOrWhiteSpace(variable)) variable = "i";
        ctx.AddVariable(variable, "Integer", id);

        var background = ReadExecutionModeAsync(props.TryGetValue("ExecutionMode", out var em) ? em : null);
        if (background && mode == LoopMode.Infinite)
        {
            ctx.Warning(id, name, "无限循环不能后台执行（流程没法收尾），按前台执行");
            background = false;
        }

        string? count = null;
        FlowCondition? condition = null;
        var doWhile = false;
        switch (mode)
        {
            case LoopMode.FixedCount:
                if (!props.TryGetValue("LoopCount", out var lc) || lc == null)
                {
                    ctx.Error(id, name, "循环节点没有设置循环次数");
                    count = "1";
                    break;
                }
                count = Convert.ToString(lc, CultureInfo.InvariantCulture) ?? "1";
                var looksLikeVariable = count.StartsWith('$') || count.Contains("${", StringComparison.Ordinal);
                if (!looksLikeVariable && (!int.TryParse(count, NumberStyles.Integer, CultureInfo.InvariantCulture, out var n) || n <= 0))
                    ctx.Error(id, name, $"循环次数「{count}」无效（要大于 0 的整数，或者变量）");
                break;

            case LoopMode.Conditional:
                if (!props.ContainsKey("LeftOperand") || !props.ContainsKey("Operator") || !props.ContainsKey("RightOperand"))
                    ctx.Error(id, name, "条件循环缺少条件（左值 / 比较符 / 右值）");
                var left = Values.Str(props, "LeftOperand", "A") ?? "A";
                var right = Values.Str(props, "RightOperand", "B") ?? "B";
                if (string.IsNullOrWhiteSpace(left) || string.IsNullOrWhiteSpace(right))
                    ctx.Warning(id, name, "条件循环的左值或右值是空的");
                Values.TryEnum<ToleranceMode>(props.TryGetValue("ToleranceMode", out var tm) ? tm : null, out var tolMode);
                condition = More(new FlowCondition(left,
                    ReadOperator(props.TryGetValue("Operator", out var op) ? op : "Equal", ctx, id, name),
                    right, tolMode, Values.ToDouble(props.TryGetValue("ToleranceValue", out var tv) ? tv : null, 0)), props, ctx, id, name);
                doWhile = Values.ToBool(props.TryGetValue("IsDoWhile", out var dw) ? dw : null, false);
                break;

            case LoopMode.Infinite:
                ctx.Warning(id, name, "无限循环：只能靠停止流程或结束节点退出");
                break;
        }

        var body = a.Children
            .Select((c, i) => (c, i, key: Values.ToInt(c.ExecutionProperties.TryGetValue("LoopChildIndex", out var k) ? k : 0, 0)))
            .OrderBy(x => x.key).ThenBy(x => x.i)
            .Select(x => x.c).ToList();
        // 循环体的路径里带第几次，这里先用 i0 编，执行时换成实际次数
        return new LoopNode(id, name, policy, mode, count, condition, doWhile, interval, variable, background, CompileList(body, ctx, path + "/i0"), table);
    }

    /// <summary>
    /// 表：{ Columns: ["目标温度", "流速"], Rows: [["280", "1.6"], ...] }。列名是变量名（不能有空格、点、$），1–20 列，1–1000 行，
    /// 每行的格数和列数一样；空着的格子提醒（那一遍这个变量设成空）。
    /// </summary>
    /// <summary>表里的格子是不是普通的数（「007」「1E5」这种当文字，免得编号被改掉）。</summary>
    public static double? LoopTableNumber(string s) =>
        System.Text.RegularExpressions.Regex.IsMatch(s, @"^-?(0|[1-9]\d{0,14})(\.\d{1,12})?$") && double.TryParse(s, NumberStyles.Float, CultureInfo.InvariantCulture, out var v) && double.IsFinite(v) ? v : null;

    private static LoopTable? ReadTable(object? raw, Ctx ctx, string id, string name, string? loopVariable = null)
    {
        if (raw is not IReadOnlyDictionary<string, object?> d) { ctx.Error(id, name, "「按一张表」还没有表"); return null; }
        // 空着的格子、空着的列名也要读进来（不能像别处那样丢掉空的，不然格数对不上）
        static List<string> Cells(object? v) => v is IEnumerable<object?> e && v is not string ? e.Select(x => Convert.ToString(x, CultureInfo.InvariantCulture)?.Trim() ?? "").ToList() : new();
        var cols = Cells(d.TryGetValue("Columns", out var c) ? c : null);
        if (cols.Count == 0) { ctx.Error(id, name, "表里还没有列（列名就是变量名，比如「目标温度」）"); return null; }
        if (cols.Count > 20) { ctx.Error(id, name, "表最多 20 列"); return null; }
        foreach (var col in cols)
            if (col.Length == 0 || col.Length > 40 || col.Any(ch => char.IsWhiteSpace(ch) || ch is '.' or '$' or '{' or '}'))
            { ctx.Error(id, name, $"列名「{col}」不能用：不能空着，不能有空格、点、$"); return null; }
        if (cols.Distinct(StringComparer.Ordinal).Count() != cols.Count) { ctx.Error(id, name, "表里有两列同名"); return null; }
        if (loopVariable != null && cols.Contains(loopVariable)) { ctx.Error(id, name, $"列名不能是「{loopVariable}」：那是这个重复自己数第几遍用的"); return null; }
        var rows = new List<IReadOnlyList<string>>();
        if (d.TryGetValue("Rows", out var r) && r is IEnumerable<object?> list && r is not string)
            foreach (var row in list)
            {
                var cells = Cells(row);
                if (cells.Count != cols.Count) { ctx.Error(id, name, $"表的第 {rows.Count + 1} 行有 {cells.Count} 格，要和列数一样（{cols.Count}）"); return null; }
                rows.Add(cells);
            }
        if (rows.Count == 0) { ctx.Error(id, name, "表里还没有行（一行做一遍）"); return null; }
        if (rows.Count > 1000) { ctx.Error(id, name, "表最多 1000 行"); return null; }
        for (var k = 0; k < cols.Count; k++)
        {
            // 「1,6」多半是逗号小数：执行时会被当成 16，不让过
            if (rows.FirstOrDefault(row => System.Text.RegularExpressions.Regex.IsMatch(row[k], @"^-?\d+,\d+$")) is { } comma)
            { ctx.Error(id, name, $"表里「{cols[k]}」有「{comma[k]}」：小数点要写成「.」"); return null; }
            var allNum = rows.All(row => LoopTableNumber(row[k]) != null);
            if (ctx.Variables.TryGetValue(cols[k], out var had) && had.Type != (allNum ? "Number" : "String") && had.Type is "Number" or "String")
                ctx.Warning(id, name, $"「{cols[k]}」前面已经是{(had.Type == "Number" ? "数" : "文字")}，这张表里是{(allNum ? "数" : "文字")}");
            ctx.AddVariable(cols[k], allNum ? "Number" : "String", id);
            if (rows.Any(row => row[k].Length == 0)) ctx.Warning(id, name, $"表里「{cols[k]}」有空着的格子：那一遍这个变量是空的");
        }
        return new LoopTable(cols, rows);
    }

    private ParallelNode CompileParallel(ArchiveNode a, Dictionary<string, object?> props, Ctx ctx, string id, string name, ErrorPolicy? policy, string path)
    {
        var max = int.TryParse(Values.Str(props, "MaxParallelCount", "4"), NumberStyles.Integer, CultureInfo.InvariantCulture, out var m) ? m : 4;
        max = Math.Max(1, max);

        if (!Values.TryEnum<ParallelWaitStrategy>(props.TryGetValue("WaitStrategy", out var ws) ? ws : null, out var wait))
            wait = ParallelWaitStrategy.NoWait;   // 旧引擎的默认值

        double? timeout = double.TryParse(Values.Str(props, "TimeoutSeconds", "0"), NumberStyles.Float, CultureInfo.InvariantCulture, out var t) && t > 0 ? t : null;

        var groups = a.Children
            .GroupBy(c => int.TryParse(Values.Str(c.ExecutionProperties, "BranchIndex", "0"), NumberStyles.Integer, CultureInfo.InvariantCulture, out var b) ? b : 0)
            .OrderBy(g => g.Key)
            .ToList();
        var branches = new List<IReadOnlyList<FlowNode>>();
        for (var k = 0; k < groups.Count; k++)
            branches.Add(CompileList(groups[k].ToList(), ctx, $"{path}/b{k}"));

        if (branches.Count == 0) ctx.Warning(id, name, "并行节点里没有任何分支");
        if (wait == ParallelWaitStrategy.NoWait && branches.Count > 0)
            ctx.Warning(id, name, "并行策略是「不等待」：分支在后台执行，主流程立即继续");
        return new ParallelNode(id, name, policy, branches, max, wait, timeout);
    }

    /// <summary>
    /// 「连着用」：里面的步骤按顺序做；里面用到的轮流用设备开始前一起借、做完一起还（ISA-88 的资源申请 / 释放）。
    /// 不能套（一层层占着不放会卡死）；里面有长时间的等待会提醒「这段会一直占着」。
    /// </summary>
    private HoldNode CompileHold(ArchiveNode a, Dictionary<string, object?> props, Ctx ctx, string id, string name, ErrorPolicy? policy, string path)
    {
        var children = a.Children
            .Select((c, i) => (c, i, k: int.TryParse(Values.Str(c.ExecutionProperties, "HoldChildIndex", "0"), NumberStyles.Integer, CultureInfo.InvariantCulture, out var k) ? k : 0))
            .OrderBy(x => x.k).ThenBy(x => x.i).Select(x => x.c).ToList();
        ctx.HoldDepth++;
        var body = CompileList(children, ctx, $"{path}/h");
        ctx.HoldDepth--;
        if (ctx.HoldDepth > 0) ctx.Error(id, name, "「连着用」里不能再套「连着用」（一层层占着不放，几个实验会互相等死）");

        var devices = new SortedSet<string>(StringComparer.Ordinal);
        void Walk(IEnumerable<FlowNode> list)
        {
            foreach (var n in list)
            {
                switch (n)
                {
                    case DeviceCommandNode d: devices.Add(d.DeviceId); break;
                    case IfNode i: Walk(i.Then); Walk(i.Else); break;
                    case LoopNode l:
                        if (l.RunInBackground) ctx.Error(id, name, $"「连着用」里的「{l.DisplayName}」在后台跑：「连着用」做完还了设备它还在跑，会在别的实验借着的时候动设备");
                        Walk(l.Body);
                        break;
                    case ParallelNode p:
                        if (p.Wait != ParallelWaitStrategy.WaitAll) ctx.Error(id, name, $"「连着用」里的「{p.DisplayName}」不等各路都做完：剩下的几路会在还了设备以后接着跑");
                        foreach (var b in p.Branches) Walk(b);
                        break;
                    case HoldNode h: Walk(h.Body); break;
                    case WaitNode { Mode: WaitMode.Fixed } w when LongWait(w):
                        ctx.Warning(id, name, $"里面的「{w.DisplayName}」要等很久：这段会一直占着借来的设备，别的实验都得等");
                        break;
                    case WaitNode { Mode: WaitMode.Condition }:
                        ctx.Warning(id, name, "里面有等条件的步骤：等的时候一直占着借来的设备，别的实验都得等");
                        break;
                }
            }
        }
        Walk(body);
        if (body.Count == 0) ctx.Warning(id, name, "「连着用」里还没有步骤");
        else if (devices.Count == 0) ctx.Warning(id, name, "「连着用」里没有用到设备，借不了什么");

        double? maxWait = null;
        var mw = Values.Str(props, "MaxWaitMinutes", "");
        if (!string.IsNullOrWhiteSpace(mw))
        {
            if (!double.TryParse(mw, NumberStyles.Float, CultureInfo.InvariantCulture, out var m) || m < 0) ctx.Warning(id, name, "「最多等多久」不是数，一直等");
            else if (m > 0) maxWait = Math.Min(m, 24 * 60) * 60;
        }
        var onTimeout = (Values.Str(props, "OnTimeout", "pause") ?? "pause").Trim().ToLowerInvariant();
        if (onTimeout is not ("alarm" or "pause" or "error"))
        {
            ctx.Warning(id, name, $"等不到的时候「{onTimeout}」不认识，按暂停这个实验");
            onTimeout = "pause";
        }
        var urgent = props.TryGetValue("Urgent", out var u) && Values.ToBool(u, false);
        return new HoldNode(id, name, policy, body, devices.ToList(), maxWait, onTimeout, urgent);
    }

    // 固定时长等待超过 10 min 算长（时长是变量的算不出来，不提醒）
    private static bool LongWait(WaitNode w)
    {
        if (!double.TryParse(w.Duration, NumberStyles.Float, CultureInfo.InvariantCulture, out var d)) return false;
        var seconds = w.Unit switch { WaitTimeUnit.Milliseconds => d / 1000, WaitTimeUnit.Minutes => d * 60, WaitTimeUnit.Hours => d * 3600, _ => d };
        return seconds > 600;
    }

    private WaitNode CompileWait(Dictionary<string, object?> props, Ctx ctx, string id, string name, ErrorPolicy? policy)
    {
        var duration = Values.Str(props, "WaitTime", "5") ?? "5";
        if (!Values.TryEnum<WaitTimeUnit>(props.TryGetValue("TimeUnit", out var tu) ? tu : null, out var unit))
        {
            if (tu != null) ctx.Warning(id, name, $"时间单位「{tu}」不认识，按秒处理");
            unit = WaitTimeUnit.Seconds;
        }

        var leftVariable = Values.Str(props, "ConditionLeftVariable", "") ?? "";
        var stability = Values.ToBool(props.TryGetValue("WaitForStability", out var wfs) ? wfs : null, false);
        var mode = !string.IsNullOrWhiteSpace(leftVariable) ? WaitMode.Condition : stability ? WaitMode.Stability : WaitMode.Fixed;
        // 新设计器会写 WaitMode（旧存档没有）：「等到条件成立」还没填条件时不能悄悄当成固定等待
        if (Values.Str(props, "WaitMode") is { } declared && string.Equals(declared, "Condition", StringComparison.OrdinalIgnoreCase) && mode != WaitMode.Condition)
        {
            ctx.Error(id, name, "「等到条件成立」还没写条件");
            mode = WaitMode.Condition;
        }

        FlowCondition? until = null;
        double? conditionTimeout = null;
        var checkInterval = 1.0;
        if (mode == WaitMode.Condition)
        {
            until = Stale(More(new FlowCondition(leftVariable,
                ReadOperator(props.TryGetValue("ConditionOperator", out var op) ? op : "Equals", ctx, id, name),
                Values.Str(props, "ConditionRightValue", "") ?? ""), props, ctx, id, name), props, ctx, id, name);
            var infinite = Values.ToBool(props.TryGetValue("IsInfiniteTimeout", out var inf) ? inf : null, false);
            conditionTimeout = infinite ? null : Values.ToDouble(props.TryGetValue("TimeoutSeconds", out var to) ? to : null, 30);
            checkInterval = Values.ToDouble(props.TryGetValue("CheckIntervalSeconds", out var ci) ? ci : null, 1);
            if (checkInterval <= 0)
            {
                ctx.Warning(id, name, "条件检查间隔不大于 0，按 0.1 秒处理");
                checkInterval = 0.1;
            }
        }
        else
        {
            var looksLikeVariable = duration.TrimStart().StartsWith('$');
            if (!looksLikeVariable && (!double.TryParse(duration, NumberStyles.Float, CultureInfo.InvariantCulture, out var d) || d < 0))
                ctx.Error(id, name, $"等待时长「{duration}」无效（要不小于 0 的数字，或者变量）");
        }

        var stabilityIds = mode == WaitMode.Stability ? Values.ToStringList(props.TryGetValue("StabilityDeviceIds", out var ids) ? ids : null) : Array.Empty<string>();
        foreach (var devId in stabilityIds)
        {
            if (!ctx.Devices.TryGetDevice(devId, out _))
                ctx.Warning(id, name, $"要等稳定的设备 {ctx.DeviceLabel(devId, null)} 没有部署，等待时不看它");
            else
                ctx.UsedDevices.Add(devId);
        }
        if (mode == WaitMode.Stability && stabilityIds.Count == 0)
            ctx.Warning(id, name, "勾了「等设备稳定」但没选设备，只停留计时");

        return new WaitNode(id, name, policy, mode, duration, unit, stabilityIds,
            StabilityTimeoutSeconds: Values.ToInt(props.TryGetValue("StabilityTimeoutSeconds", out var st) ? st : null, 600),
            Until: until,
            ConditionTimeoutSeconds: conditionTimeout,
            CheckIntervalSeconds: checkInterval,
            IsWarning: Values.ToBool(props.TryGetValue("IsWarning", out var w) ? w : null, false),
            RunAsync: ReadExecutionModeAsync(props.TryGetValue("ExecutionMode", out var em) ? em : null),
            Description: Values.Str(props, "Description"),
            IsResidenceTimeWait: Values.ToBool(props.TryGetValue("IsResidenceTimeWait", out var rt) ? rt : null, false));
    }

    private static LogNode? CompileLog(Dictionary<string, object?> props, Ctx ctx, string id, string name, ErrorPolicy? policy)
    {
        var items = Values.ToStringList(props.TryGetValue("Items", out var v) ? v : null).Select(x => x.Trim()).Where(x => x.Length > 0).Distinct().ToList();
        var note = Values.Str(props, "Note", "")?.Trim();
        if (items.Count == 0 && string.IsNullOrEmpty(note))
        {
            ctx.Error(id, name, "「记一笔」没写记什么：加几个读数或变量，或者写一句备注");
            return null;
        }
        if (items.Count > 30) ctx.Error(id, name, "「记一笔」一次最多记 30 个");
        foreach (var it in items.Where(x => !x.StartsWith('$') && x.Split('.').Length < 3))
            ctx.Warning(id, name, $"「{it}」不像读数（设备名.命令名.读回名）也不像变量（$变量名）：记下来的会是这几个字本身");
        return new LogNode(id, name, policy, items, string.IsNullOrEmpty(note) ? null : note);
    }

    private static readonly string[] SampleActions = { "create", "wait", "move", "used" };

    // 「样品」：位置在不在、格子对不对跑的时候才知道（位置是 Runtime 里登记的，不在项目里）
    private static SampleNode? CompileSample(Dictionary<string, object?> props, Ctx ctx, string id, string name, ErrorPolicy? policy)
    {
        var action = (Values.Str(props, "SampleAction", "create") ?? "create").Trim().ToLowerInvariant();
        if (!SampleActions.Contains(action)) { ctx.Error(id, name, $"「样品」不认识的做法「{action}」"); return null; }
        string? Opt(string key) => Values.Str(props, key, "")?.Trim() is { Length: > 0 } v ? v : null;
        var loc = Opt("LocationId");
        if (action != "used" && loc == null) { ctx.Error(id, name, action == "wait" ? "「等样品到位」要选等哪个位置" : "「样品」要选放到哪个位置"); return null; }
        var from = Opt("From");
        if (action is "move" or "used")
        {
            if (from == null) { ctx.Error(id, name, "要选是前面哪一步新建的样品"); return null; }
            ctx.SampleUses.Add((id, name, from));
        }
        if (action == "create") ctx.SampleCreates.Add(id);
        double? maxWait = null;
        if (action == "wait" && Opt("MaxWaitMinutes") is { } mw)
        {
            if (!double.TryParse(mw, NumberStyles.Float, CultureInfo.InvariantCulture, out var m) || m <= 0)
                ctx.Error(id, name, "最多等多久要是大于 0 的分钟数（一直等就空着）");
            else maxWait = m;
        }
        var onTimeout = (Opt("OnTimeout") ?? "error").ToLowerInvariant();
        if (onTimeout is not ("error" or "continue")) { ctx.Warning(id, name, $"等不到时不认识「{onTimeout}」，按出错处理"); onTimeout = "error"; }
        return new SampleNode(id, name, policy, action, loc, Opt("Slot"), Opt("Container"), Opt("Content"), from, maxWait, onTimeout);
    }

    private static void CheckSamples(Ctx ctx)
    {
        foreach (var (id, name, from) in ctx.SampleUses)
        {
            if (!ctx.SampleCreates.Contains(from)) ctx.Error(id, name, "要用的样品得是前面一步「样品 · 新建」新建的");
            else if (ctx.Order.TryGetValue(from, out var at) && ctx.Order.TryGetValue(id, out var me) && at > me) ctx.Error(id, name, "新建样品的那一步要在这一步前面");
        }
    }

    private static readonly string[] NotifyLevels = { "info", "warning", "critical" };

    private static readonly string[] LoopPauseModes = { "hold", "safe", "continue" };

    /// <summary>
    /// 项目里定义的控制回路：缺什么、哪里不对，这里一条一条报出来（回路的名字当「哪一步」）。有错的回路不进流程。
    /// 安全输出、暂停时怎么办必须写，没有默认值（设计文档第 4 节）。
    /// </summary>
    private static List<ControlLoopDefinition> CompileLoops(Ctx ctx)
    {
        var ok = new List<ControlLoopDefinition>();
        var seen = new HashSet<string>(StringComparer.Ordinal);
        foreach (var l in ctx.Archive.ControlLoops)
        {
            var name = string.IsNullOrWhiteSpace(l.Name) ? (string.IsNullOrWhiteSpace(l.Id) ? "（没有名字的回路）" : l.Id) : l.Name;
            var before = ctx.Diagnostics.Count(d => d.Severity == FlowDiagnosticSeverity.Error);
            void Bad(string what) => ctx.Error(null, "回路「" + name + "」", what);

            if (string.IsNullOrWhiteSpace(l.Id)) Bad("没有 ID");
            else if (!seen.Add(l.Id)) Bad($"ID「{l.Id}」和别的回路重了");
            if (string.IsNullOrWhiteSpace(l.MeasureTag)) Bad("没写测哪个量（MeasureTag）");
            if (string.IsNullOrWhiteSpace(l.OutputDeviceId)) Bad("没写调哪台设备（OutputDeviceId）");
            else if (!ctx.Devices.TryGetDevice(l.OutputDeviceId, out var device)) Bad($"要调的设备 {ctx.DeviceLabel(l.OutputDeviceId, null)} 没有部署");
            else
            {
                var command = device.Commands.FirstOrDefault(c => c.Name == l.OutputCommand);
                if (command == null) Bad($"设备 {ctx.DeviceLabel(l.OutputDeviceId, null)} 没有「{l.OutputCommand}」这条指令");
                else if (command.InputParameters?.Variables.Any(v => v.Name == l.OutputParameter) != true)
                    Bad($"指令「{l.OutputCommand}」没有「{l.OutputParameter}」这个参数");
            }
            if (string.Equals(l.Algorithm, "mpc", StringComparison.OrdinalIgnoreCase))
            {
                if (l.Model == null) Bad("选了 MPC 但没有模型：先用「帮我调参数」算出设备怎么响应，再点「用这个模型做 MPC」");
                else if (double.IsNaN(l.Model.Gain) || l.Model.Gain == 0 || !(l.Model.TimeConstantSeconds >= 0) || !(l.Model.DelaySeconds >= 0)) Bad("MPC 的模型不对（增益是 0，或者时间是负的），重新算一个");
                if (l.MpcWeight is not ("tight" or "normal" or "steady")) Bad($"MPC 的「跟得紧 / 动得稳」写的是「{l.MpcWeight}」，只能是 tight / normal / steady");
                if (l.MpcHorizonSeconds is { } horizon && !(horizon > 0)) Bad("MPC 往前看多远要大于 0，或者不写");
                if (l.MeasuredMin is { } lo && l.MeasuredMax is { } hi && lo >= hi) Bad($"测量不许超过的范围不对：下限 {lo} 不小于上限 {hi}");
            }
            else if (l.Algorithm.ToLowerInvariant() is not ("pid" or "feedpid" or "flowpid" or "cascadepid")) Bad($"算法「{l.Algorithm}」这一版还没有（现在有 pid、feedpid / flowpid 防超调 PID、cascadepid 控温 PID、mpc）");
            if (l.RateWindowSeconds is { } window && !(window >= 3 && window <= 3600)) Bad("算变化速度时「平均多久」要在 3 秒到 1 小时之间");
            if (!(l.PeriodSeconds > 0)) Bad("周期（PeriodSeconds）要大于 0");
            if (double.IsNaN(l.OutputMin) || double.IsNaN(l.OutputMax)) Bad("没写输出范围（OutputMin / OutputMax）");
            else if (l.OutputMin >= l.OutputMax) Bad($"输出范围不对：下限 {l.OutputMin} 不小于上限 {l.OutputMax}");
            if (l.MaxStep is { } step && !(step > 0)) Bad("每次最多变多少（MaxStep）要大于 0，或者不写");
            if (double.IsNaN(l.SafeOutput)) Bad("没写安全输出（SafeOutput）：回路停下来时把输出写成多少，必须写");
            else if (!double.IsNaN(l.OutputMin) && !double.IsNaN(l.OutputMax) && (l.SafeOutput < l.OutputMin || l.SafeOutput > l.OutputMax))
                Bad($"安全输出 {l.SafeOutput} 不在输出范围 {l.OutputMin}–{l.OutputMax} 里");
            if (!LoopPauseModes.Contains(l.OnPause))
                Bad("没写流程暂停时怎么办（OnPause）：hold 保持输出 / safe 写成安全输出 / continue 照常调，必须三选一");

            if (ctx.Diagnostics.Count(d => d.Severity == FlowDiagnosticSeverity.Error) == before) ok.Add(l with { Name = name });
        }
        ctx.Loops = ok.ToDictionary(l => l.Id, StringComparer.Ordinal);
        return ok;
    }

    /// <summary>开始调节 / 改目标 / 停止调节。回路要调的那台设备算这个流程用到的设备（开始时分给这次运行，别的运行不能同时动它）。</summary>
    private static FlowNode? CompileRegulate(string kind, Dictionary<string, object?> props, Ctx ctx, string id, string name, ErrorPolicy? policy)
    {
        var what = kind switch { "regulatestart" => "开始调节", "regulateset" => "改目标", "regulatewait" => "等到稳定", _ => "停止调节" };
        var loopId = Values.Str(props, "LoopId", "")?.Trim() ?? "";
        if (loopId.Length == 0) { ctx.Error(id, name, $"「{what}」没选回路"); return null; }
        if (!ctx.Loops.TryGetValue(loopId, out var loop))
        {
            ctx.Error(id, name, ctx.Archive.ControlLoops.Any(l => l.Id == loopId) ? $"「{what}」用的回路「{loopId}」自己有错，先改好" : $"「{what}」用的回路「{loopId}」项目里没有");
            return null;
        }
        ctx.UsedDevices.Add(loop.OutputDeviceId);
        if (kind == "regulatestop") return new RegulateStopNode(id, name, policy, loopId);
        if (kind == "regulatewait")
        {
            // 这三个数没有默认值：多近算到了、要保持多久，是工艺上的事，不替人定
            var tolerance = Values.ToDouble(props.GetValueOrDefault("Tolerance"), double.NaN);
            var hold = Values.ToDouble(props.GetValueOrDefault("HoldSeconds"), double.NaN);
            var timeoutText = Values.Str(props, "TimeoutSeconds", "")?.Trim() ?? "";
            double? timeout = null;
            var bad = false;
            if (double.IsNaN(tolerance) || !(tolerance > 0)) { ctx.Error(id, name, "「等到稳定」没写离目标多近算到了（要大于 0）"); bad = true; }
            if (double.IsNaN(hold) || hold < 0) { ctx.Error(id, name, "「等到稳定」没写要保持多久（秒，0 = 一进到范围里就算）"); bad = true; }
            if (timeoutText.Length > 0)
            {
                if (!CommandParameters.TryParseNumber(timeoutText, out var t) || !(t > 0)) { ctx.Error(id, name, $"「等到稳定」的最多等多久「{timeoutText}」要是大于 0 的秒数，或者空着（一直等）"); bad = true; }
                else timeout = t;
            }
            return bad ? null : new RegulateWaitNode(id, name, policy, loopId, tolerance, hold, timeout);
        }

        var target = Values.Str(props, "Target", "")?.Trim() ?? "";
        if (target.Length == 0) { ctx.Error(id, name, $"「{what}」没写目标值"); return null; }
        if (!target.StartsWith('$') && !CommandParameters.TryParseNumber(target, out _))
        {
            ctx.Error(id, name, $"「{what}」的目标值「{target}」不是数，也不是 ${{变量}}");
            return null;
        }
        return kind == "regulatestart" ? new RegulateStartNode(id, name, policy, loopId, target) : new RegulateSetNode(id, name, policy, loopId, target);
    }

    private static NotifyNode? CompileNotify(Dictionary<string, object?> props, Ctx ctx, string id, string name, ErrorPolicy? policy)
    {
        var title = Values.Str(props, "Title", "")?.Trim() ?? "";
        if (title.Length == 0)
        {
            ctx.Error(id, name, "「发通知」没写标题");
            return null;
        }
        var level = Values.Str(props, "Level", "info") ?? "info";
        if (!NotifyLevels.Contains(level)) { ctx.Warning(id, name, $"不认识的级别「{level}」，按普通的发"); level = "info"; }
        var channels = Values.ToStringList(props.TryGetValue("ChannelIds", out var c) ? c : null).Where(x => x.Length > 0).Distinct().ToList();
        var users = Values.ToStringList(props.TryGetValue("UserIds", out var u) ? u : null).Where(x => x.Length > 0).Distinct().Take(50).ToList();
        if (channels.Count == 0 && users.Count == 0) ctx.Warning(id, name, "「发通知」没选发到哪、也没选发给谁：这一步不会发出去");
        var text = Values.Str(props, "Text", "")?.Trim();
        return new NotifyNode(id, name, policy, title, string.IsNullOrEmpty(text) ? null : text, level, channels, users);
    }

    private SetVariableNode? CompileSetVariable(Dictionary<string, object?> props, Ctx ctx, string id, string name, ErrorPolicy? policy)
    {
        var raw = Values.Str(props, "VariableName", "") ?? "";
        if (string.IsNullOrWhiteSpace(raw))
        {
            ctx.Error(id, name, "设置变量节点没有变量名");
            return null;
        }
        var variable = ExpressionEvaluator.ExtractActualVariableName(raw);
        var type = Values.Str(props, "VariableType", "String") ?? "String";
        ctx.AddVariable(variable, type, id);
        return new SetVariableNode(id, name, policy, variable, Values.Str(props, "VariableValue", "") ?? "", type);
    }

    // ---- 属性 ----

    private static bool ReadExecutionModeAsync(object? val)
        => val switch
        {
            null => false,
            bool b => b,
            int i => i == 1,
            double d => (int)d == 1,
            _ => string.Equals(Convert.ToString(val, CultureInfo.InvariantCulture)?.Trim(), "Asynchronous", StringComparison.OrdinalIgnoreCase)
                 || Convert.ToString(val, CultureInfo.InvariantCulture)?.Trim() == "1",
        };

    /// <summary>
    /// 再加的几条条件（新设计器加的）：MoreConditions = [{ Left, Operator, Right }]，Combine = And（且，默认）/ Or（或）。
    /// 左边空着的那条不算；最多 10 条。
    /// </summary>
    private static FlowCondition More(FlowCondition first, Dictionary<string, object?> props, Ctx ctx, string id, string name)
    {
        if (!props.TryGetValue("MoreConditions", out var raw) || raw is not IEnumerable<object?> list || raw is string) return first;
        var more = new List<FlowCondition>();
        foreach (var item in list)
        {
            if (item is not IReadOnlyDictionary<string, object?> d) continue;
            var left = Values.Str(d, "Left", "")?.Trim() ?? "";
            if (left.Length == 0) continue;
            more.Add(new FlowCondition(left, ReadOperator(d.TryGetValue("Operator", out var o) ? o : "Equal", ctx, id, name), Values.Str(d, "Right", "") ?? ""));
        }
        if (more.Count == 0) return first;
        if (more.Count > 10) { ctx.Warning(id, name, "再加的条件最多 10 条，后面的不算"); more = more.Take(10).ToList(); }
        if (string.IsNullOrWhiteSpace(first.Left)) ctx.Warning(id, name, "第一条条件的左边是空的：按空值去比");
        var any = string.Equals(Values.Str(props, "Combine", "And"), "Or", StringComparison.OrdinalIgnoreCase);
        return first with { More = more, AnyOf = any };
    }

    /// <summary>
    /// 读数旧了怎么办（新设计器加的）：StaleSeconds = 超过多少秒没更新算旧，OnStale = False（当成不成立，默认）/ Error（当成出错）/ Wait（等它更新）。
    /// 条件里没有设备读数时不起作用（提醒）。
    /// </summary>
    private static FlowCondition Stale(FlowCondition c, Dictionary<string, object?> props, Ctx ctx, string id, string name)
    {
        if (!props.TryGetValue("StaleSeconds", out var raw) || raw == null || (raw is string rs && rs.Trim().Length == 0)) return c;
        var sec = Values.ToDouble(raw, double.NaN);
        if (!double.IsFinite(sec) || sec <= 0) { ctx.Warning(id, name, "「读数超过多久算旧」不是大于 0 的数，不管旧不旧"); return c; }
        if (sec > 86400) { ctx.Warning(id, name, "「读数超过多久算旧」超过 1 天，按 1 天"); sec = 86400; }
        if (!Values.TryEnum<StaleAction>(props.TryGetValue("OnStale", out var a) ? a : "False", out var action)) { ctx.Warning(id, name, "不认识「读数旧了怎么办」，按当成不成立"); action = StaleAction.False; }
        var operands = new[] { c.Left, c.Right }.Concat((c.More ?? Array.Empty<FlowCondition>()).SelectMany(m => new[] { m.Left, m.Right }));
        if (!operands.Any(ExpressionEvaluator.LooksLikeDeviceReading))
            ctx.Warning(id, name, "条件里没有设备读数（设备名.命令.读回名），「读数旧了怎么办」不起作用");
        return c with { Stale = new StaleRule(sec, action) };
    }

    private static ConditionOperator ReadOperator(object? raw, Ctx ctx, string? id, string? name)
    {
        if (raw is int or long or double)
        {
            var n = Convert.ToInt32(raw, CultureInfo.InvariantCulture);
            if (n >= 0 && n < LegacyOperatorOrder.Length) return LegacyOperatorOrder[n];
        }
        var s = Convert.ToString(raw, CultureInfo.InvariantCulture)?.Trim() ?? "";
        if (int.TryParse(s, NumberStyles.Integer, CultureInfo.InvariantCulture, out var idx) && idx >= 0 && idx < LegacyOperatorOrder.Length)
            return LegacyOperatorOrder[idx];
        if (OperatorAliases.TryGetValue(s, out var alias)) return alias;
        if (Enum.TryParse<ConditionOperator>(s, ignoreCase: true, out var op) && Enum.IsDefined(op)) return op;
        ctx.Error(id, name, $"不认识的比较符「{s}」");
        return ConditionOperator.Equal;
    }

    /// <summary>
    /// 出错策略（新加的，旧存档没有）：ExecutionProperties.ErrorPolicy / FlowProperties.DefaultErrorPolicy，
    /// 可以写成 "Continue" 这样的字符串，或 { "Kind": "Retry", "RetryCount": 3, "RetryIntervalSeconds": 5 }。
    /// </summary>
    private static ErrorPolicy? ReadPolicy(object? raw, Ctx ctx, string? id, string? name)
    {
        switch (raw)
        {
            case null:
                return null;
            case string s:
                if (Values.TryEnum<ErrorPolicyKind>(s, out var k1)) return new ErrorPolicy(k1);
                ctx.Error(id, name, $"不认识的出错策略「{s}」");
                return null;
            case IReadOnlyDictionary<string, object?> d:
                if (!Values.TryEnum<ErrorPolicyKind>(Get(d, "Kind"), out var kind))
                {
                    ctx.Error(id, name, $"不认识的出错策略「{Get(d, "Kind")}」");
                    return null;
                }
                var count = Math.Max(0, Values.ToInt(Get(d, "RetryCount"), kind == ErrorPolicyKind.Retry ? 3 : 0));
                var interval = Math.Max(0, Values.ToDouble(Get(d, "RetryIntervalSeconds"), 0));
                if (kind == ErrorPolicyKind.Retry && count == 0) ctx.Warning(id, name, "出错策略是重试，但重试次数是 0，等于中止");
                return new ErrorPolicy(kind, count, interval);
            default:
                ctx.Error(id, name, "出错策略的格式不对");
                return null;
        }

        static object? Get(IReadOnlyDictionary<string, object?> d, string key)
            => d.FirstOrDefault(p => string.Equals(p.Key, key, StringComparison.OrdinalIgnoreCase)).Value;
    }

    // ---- 参数覆盖、节点 ID ----

    private static void CollectIds(IEnumerable<ArchiveNode> nodes, Ctx ctx)
    {
        foreach (var n in nodes)
        {
            if (!string.IsNullOrWhiteSpace(n.NodeId) && !ctx.NodeIds.Add(n.NodeId))
                ctx.Warning(n.NodeId, n.DisplayName, "节点 ID 重复：按节点 ID 的参数覆盖会同时作用在这几个节点上");
            CollectIds(n.Children, ctx);
        }
    }

    private static void ApplyOverrideCheck(Ctx ctx)
    {
        foreach (var key in ctx.Overrides.Keys)
        {
            var dot = key.IndexOf('.');
            if (dot <= 0 || dot == key.Length - 1)
                ctx.Error(null, null, $"参数覆盖「{key}」的格式不对，要写成 节点ID.参数名");
            else if (!ctx.NodeIds.Contains(key[..dot]))
                ctx.Error(null, null, $"参数覆盖「{key}」：流程里没有节点 {key[..dot]}");
        }
    }

    private sealed class Ctx
    {
        public Ctx(ProjectArchive archive, IFlowDeviceCatalog devices, IReadOnlyDictionary<string, string> overrides)
        {
            Archive = archive;
            Devices = devices;
            Overrides = overrides;
        }

        public ProjectArchive Archive { get; }
        public IFlowDeviceCatalog Devices { get; }
        public IReadOnlyDictionary<string, string> Overrides { get; }
        public List<FlowDiagnosticDto> Diagnostics { get; } = new();
        public HashSet<string> NodeIds { get; } = new(StringComparer.Ordinal);
        public SortedSet<string> UsedDevices { get; } = new(StringComparer.Ordinal);
        // 正在编译几层「连着用」里面
        public int HoldDepth { get; set; }
        // 时间窗：每一步第几个进来、外面是哪几层、设了时间窗的
        public Dictionary<string, int> Order { get; } = new(StringComparer.Ordinal);
        public Dictionary<string, HashSet<string>> Ancestors { get; } = new(StringComparer.Ordinal);
        public Dictionary<string, string> Paths { get; } = new(StringComparer.Ordinal);
        public Stack<string> Stack { get; } = new();
        public List<(string Id, string Name, TimeWindow Window)> Windows { get; } = new();
        // 「样品」：新建样品的那几步、要用前面哪一步新建的样品的
        public HashSet<string> SampleCreates { get; } = new(StringComparer.Ordinal);
        public List<(string Id, string Name, string From)> SampleUses { get; } = new();
        public Dictionary<string, VariableDefinition> Variables { get; } = new(StringComparer.Ordinal);
        // 查过没有错的控制回路（回路 ID → 定义）
        public Dictionary<string, ControlLoopDefinition> Loops { get; set; } = new(StringComparer.Ordinal);
        public bool HasErrors => Diagnostics.Any(d => d.Severity == FlowDiagnosticSeverity.Error);

        public void Error(string? id, string? name, string message) => Diagnostics.Add(new(FlowDiagnosticSeverity.Error, id, name, message));
        public void Warning(string? id, string? name, string message) => Diagnostics.Add(new(FlowDiagnosticSeverity.Warning, id, name, message));

        public IEnumerable<(string Param, string Value)> OverridesFor(string nodeId)
        {
            var prefix = nodeId + ".";
            foreach (var (k, v) in Overrides)
                if (k.StartsWith(prefix, StringComparison.Ordinal) && k.Length > prefix.Length) yield return (k[prefix.Length..], v);
        }

        public void AddVariable(string name, string type, string nodeId) => Variables.TryAdd(name, new VariableDefinition(name, type, nodeId));

        public string DeviceLabel(string id, string? name)
        {
            var display = Archive.DeviceDisplayNames.TryGetValue(id, out var dn) ? dn : name;
            return string.IsNullOrWhiteSpace(display) ? $"「{id}」" : $"「{display}」({id})";
        }
    }
}
