using System.Text.Json;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Devices;

namespace MaxChemical.Runtime.Core.Flows;

/// <summary>
/// 工艺存档（.mcp）里和运行有关的部分：画布上的设备、流程节点树。
/// 存档是旧程序 ProjectDocument 的 System.Text.Json 序列化；旧程序读档时属性名不区分大小写，这里也一样。
/// 节点属性（LogicCommandProperties 等）按旧程序 ObjectDictionaryConverter 的规则转成普通值：
/// 字符串、int / double、bool、null、嵌套字典、列表。
/// </summary>
public sealed class ProjectArchive
{
    public string? ProjectId { get; init; }
    public string? ProjectName { get; init; }
    public string FlowId { get; init; } = "";
    public string FlowName { get; init; } = "";
    public IReadOnlyList<DeviceInstanceConfig> Devices { get; init; } = Array.Empty<DeviceInstanceConfig>();
    /// <summary>设备 ID → 画布上的显示名（「泵#1」）。</summary>
    public IReadOnlyDictionary<string, string> DeviceDisplayNames { get; init; } = new Dictionary<string, string>();
    public IReadOnlyList<ArchiveNode> Nodes { get; init; } = Array.Empty<ArchiveNode>();
    public IReadOnlyDictionary<string, object?> FlowProperties { get; init; } = new Dictionary<string, object?>();
    public string? Description { get; init; }
    /// <summary>
    /// 这个项目里定义的控制回路（存档最外层的 "ControlLoops" 数组；旧程序不认识这一项，会原样留着）。
    /// 这里只是照着读出来，对不对在编译流程时查（FlowCompiler）。
    /// </summary>
    public IReadOnlyList<ControlLoopDefinition> ControlLoops { get; init; } = Array.Empty<ControlLoopDefinition>();
    /// <summary>画布布局：设备位置、管道（界面画工艺画布和项目缩略图用，运行不用）。</summary>
    public CanvasLayoutDto Canvas { get; init; } = new(1200, 800, Array.Empty<CanvasDeviceDto>(), Array.Empty<CanvasPipeDto>());

    private static readonly JsonDocumentOptions DocOptions = new() { AllowTrailingCommas = true, CommentHandling = JsonCommentHandling.Skip };

    public static ProjectArchive Load(string path)
    {
        using var stream = File.OpenRead(path);
        using var doc = JsonDocument.Parse(stream, DocOptions);
        return From(doc.RootElement);
    }

    public static ProjectArchive Parse(string json)
    {
        using var doc = JsonDocument.Parse(json, DocOptions);
        return From(doc.RootElement);
    }

    public static ProjectArchive From(JsonElement root)
    {
        if (root.ValueKind != JsonValueKind.Object)
            throw new FormatException("存档内容不是 JSON 对象");

        var devices = ProjectDeviceReader.Read(root);
        var names = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var d in devices)
            if (!string.IsNullOrEmpty(d.Name)) names[d.Id] = d.Name!;

        var flow = Prop(root, "FlowDesign");
        var nodes = new List<ArchiveNode>();
        if (flow is { } f && Prop(f, "CommandNodes") is { ValueKind: JsonValueKind.Array } list)
            nodes.AddRange(list.EnumerateArray().Select(ReadNode));

        return new ProjectArchive
        {
            Description = Str(root, "Description"),
            ControlLoops = ReadLoops(Prop(root, "ControlLoops")),
            Canvas = ReadCanvas(Prop(root, "CanvasDesign"), names),
            ProjectId = Str(root, "Id"),
            ProjectName = Str(root, "Name"),
            FlowId = (flow is { } f1 ? Str(f1, "Id") : null) ?? Str(root, "Id") ?? "flow",
            FlowName = (flow is { } f2 ? Str(f2, "Name") : null) ?? Str(root, "Name") ?? "流程",
            Devices = devices,
            DeviceDisplayNames = names,
            Nodes = nodes,
            FlowProperties = flow is { } f3 && Prop(f3, "FlowProperties") is { ValueKind: JsonValueKind.Object } fp ? ReadDict(fp) : new Dictionary<string, object?>(),
        };
    }

    private static IReadOnlyList<ControlLoopDefinition> ReadLoops(JsonElement? loops)
    {
        if (loops is not { ValueKind: JsonValueKind.Array } list) return Array.Empty<ControlLoopDefinition>();
        var result = new List<ControlLoopDefinition>();
        foreach (var e in list.EnumerateArray())
        {
            if (e.ValueKind != JsonValueKind.Object) continue;
            var d = new Dictionary<string, object?>(ReadDict(e), StringComparer.OrdinalIgnoreCase);
            string S(string key, string fallback = "") => (d.TryGetValue(key, out var v) ? v?.ToString() : null)?.Trim() ?? fallback;
            double N(string key, double fallback) => d.TryGetValue(key, out var v) ? Values.ToDouble(v, fallback) : fallback;
            double? Opt(string key) => d.TryGetValue(key, out var v) && v != null && Values.TryToDouble(v, out var x) && !double.IsNaN(x) ? x : null;
            // 没写的数先放 NaN：是不是必须写、范围对不对，编译时统一查、统一报
            result.Add(new ControlLoopDefinition(
                Id: S("Id"), Name: S("Name"),
                // 测的是变化速度：回路实际读的是 Runtime 算出来的「原读数.rate」
                MeasureTag: Opt("MeasureRateWindowSeconds") != null && S("MeasureTag").Length > 0 ? Loops.RateTagService.RateTagOf(S("MeasureTag")) : S("MeasureTag"),
                OutputDeviceId: S("OutputDeviceId"), OutputCommand: S("OutputCommand"), OutputParameter: S("OutputParameter"),
                Algorithm: S("Algorithm", "pid"), Kp: N("Kp", 0), Ki: N("Ki", 0), Kd: N("Kd", 0),
                Reverse: d.TryGetValue("Reverse", out var r) && Values.ToBool(r, false),
                PeriodSeconds: N("PeriodSeconds", 1), OutputMin: N("OutputMin", double.NaN), OutputMax: N("OutputMax", double.NaN),
                MaxStep: d.TryGetValue("MaxStep", out var ms) && ms != null ? Values.ToDouble(ms, double.NaN) : null,
                SafeOutput: N("SafeOutput", double.NaN), OnPause: S("OnPause").ToLowerInvariant())
            {
                // MPC 用的：模型的五个数平铺着存（ModelGain……），没有 ModelGain 就是没有模型
                Model = d.ContainsKey("ModelGain") && d["ModelGain"] != null
                    ? new LoopProcessModelDto(N("ModelGain", double.NaN), N("ModelTimeConstantSeconds", 0), N("ModelDelaySeconds", 0), N("ModelFitPercent", 0), N("ModelBaseOutput", 0), N("ModelBaseMeasured", 0))
                    : null,
                MeasureSourceTag = Opt("MeasureRateWindowSeconds") != null && S("MeasureTag").Length > 0 ? S("MeasureTag") : null,
                RateWindowSeconds = Opt("MeasureRateWindowSeconds"),
                RateInvert = d.TryGetValue("MeasureRateInvert", out var inv) && Values.ToBool(inv, false),
                MpcHorizonSeconds = Opt("MpcHorizonSeconds"), MpcWeight = S("MpcWeight", "normal").ToLowerInvariant(),
                MeasuredMin = Opt("MeasuredMin"), MeasuredMax = Opt("MeasuredMax"),
            });
        }
        return result;
    }

    private static CanvasLayoutDto ReadCanvas(JsonElement? canvas, IReadOnlyDictionary<string, string> names)
    {
        if (canvas is not { ValueKind: JsonValueKind.Object } c) return new(1200, 800, Array.Empty<CanvasDeviceDto>(), Array.Empty<CanvasPipeDto>());
        var devices = new List<CanvasDeviceDto>();
        if (Prop(c, "Devices") is { ValueKind: JsonValueKind.Array } ds)
        {
            foreach (var d in ds.EnumerateArray())
            {
                var id = Str(d, "DeviceId");
                if (string.IsNullOrEmpty(id)) continue;
                devices.Add(new CanvasDeviceDto(id, names.TryGetValue(id, out var n) ? n : Str(d, "DeviceName") ?? id, Str(d, "DeviceType") ?? "",
                    Str(d, "Category"), Num(d, "X") ?? 0, Num(d, "Y") ?? 0, Num(d, "Width") ?? 0, Num(d, "Height") ?? 0));
            }
        }
        var pipes = new List<CanvasPipeDto>();
        if (Prop(c, "Pipes") is { ValueKind: JsonValueKind.Array } ps)
        {
            foreach (var p in ps.EnumerateArray())
            {
                pipes.Add(new CanvasPipeDto(Str(p, "PipeId") ?? "", Str(p, "PipeType") ?? "Straight", Num(p, "X") ?? 0, Num(p, "Y") ?? 0,
                    Num(p, "PipeWidth") ?? 0, Num(p, "RotationAngle") ?? 0, Num(p, "PipeLength"), Num(p, "HorizontalLength"), Num(p, "VerticalLength"),
                    Num(p, "TopHorizontalLength"), Num(p, "BottomHorizontalLength")));
            }
        }
        return new CanvasLayoutDto(Num(c, "CanvasWidth") ?? 1200, Num(c, "CanvasHeight") ?? 800, devices, pipes);
    }

    private static double? Num(JsonElement e, string name)
        => Prop(e, name) is { ValueKind: JsonValueKind.Number } v ? v.GetDouble() : null;

    private static ArchiveNode ReadNode(JsonElement e)
    {
        var overrides = new Dictionary<string, string>(StringComparer.Ordinal);
        if (Prop(e, "ParameterOverrides") is { ValueKind: JsonValueKind.Object } po)
        {
            foreach (var p in po.EnumerateObject())
            {
                var raw = DeviceInstanceFactory.ToRaw(p.Value);
                if (raw != null) overrides[p.Name] = raw;
            }
        }

        var children = new List<ArchiveNode>();
        if (Prop(e, "Children") is { ValueKind: JsonValueKind.Array } ch)
            children.AddRange(ch.EnumerateArray().Select(ReadNode));

        return new ArchiveNode
        {
            NodeId = Str(e, "NodeId") ?? "",
            DisplayName = Str(e, "DisplayName") ?? "",
            CommandType = Str(e, "CommandType"),
            DeviceCommandName = Str(e, "DeviceCommandName"),
            BoundDeviceId = Str(e, "BoundDeviceId"),
            BoundDeviceName = Str(e, "BoundDeviceName"),
            ParameterOverrides = overrides,
            LogicCommandType = Str(e, "LogicCommandType"),
            LogicCommandName = Str(e, "LogicCommandName"),
            LogicProperties = Prop(e, "LogicCommandProperties") is { ValueKind: JsonValueKind.Object } lp ? ReadDict(lp) : new Dictionary<string, object?>(),
            ExecutionProperties = Prop(e, "ExecutionProperties") is { ValueKind: JsonValueKind.Object } xp ? ReadDict(xp) : new Dictionary<string, object?>(),
            Children = children,
        };
    }

    /// <summary>属性名不区分大小写地取（旧程序读档用 PropertyNameCaseInsensitive）。</summary>
    internal static JsonElement? Prop(JsonElement e, string name)
    {
        if (e.ValueKind != JsonValueKind.Object) return null;
        if (e.TryGetProperty(name, out var v)) return v;
        foreach (var p in e.EnumerateObject())
            if (string.Equals(p.Name, name, StringComparison.OrdinalIgnoreCase)) return p.Value;
        return null;
    }

    private static string? Str(JsonElement e, string name)
        => Prop(e, name) is { ValueKind: JsonValueKind.String } v ? v.GetString() : null;

    /// <summary>和旧程序 ObjectDictionaryConverter 一样：数字能放进 int 就是 int，否则 double。</summary>
    internal static Dictionary<string, object?> ReadDict(JsonElement obj)
    {
        var d = new Dictionary<string, object?>(StringComparer.Ordinal);
        foreach (var p in obj.EnumerateObject()) d[p.Name] = ToPlain(p.Value);
        return d;
    }

    internal static object? ToPlain(JsonElement v) => v.ValueKind switch
    {
        JsonValueKind.String => v.GetString(),
        JsonValueKind.Number => v.TryGetInt32(out var i) ? (object)i : v.GetDouble(),
        JsonValueKind.True => true,
        JsonValueKind.False => false,
        JsonValueKind.Object => ReadDict(v),
        JsonValueKind.Array => v.EnumerateArray().Select(ToPlain).ToList(),
        _ => null,
    };
}

/// <summary>存档里的一个流程节点（FlowCommandNodeData），只留执行要用的字段。</summary>
public sealed class ArchiveNode
{
    public string NodeId { get; init; } = "";
    public string DisplayName { get; init; } = "";
    /// <summary>"DeviceCommand" 或 "LogicCommand"（旧存档也可能没写，按其它字段判断）。</summary>
    public string? CommandType { get; init; }
    public string? DeviceCommandName { get; init; }
    public string? BoundDeviceId { get; init; }
    public string? BoundDeviceName { get; init; }
    public IReadOnlyDictionary<string, string> ParameterOverrides { get; init; } = new Dictionary<string, string>();
    public string? LogicCommandType { get; init; }
    public string? LogicCommandName { get; init; }
    public IReadOnlyDictionary<string, object?> LogicProperties { get; init; } = new Dictionary<string, object?>();
    /// <summary>分支标记：If 子节点的 BranchType（True / False），并行子节点的 BranchIndex，循环子节点的 LoopChildIndex；新加的 ErrorPolicy。</summary>
    public IReadOnlyDictionary<string, object?> ExecutionProperties { get; init; } = new Dictionary<string, object?>();
    public IReadOnlyList<ArchiveNode> Children { get; init; } = Array.Empty<ArchiveNode>();
}
