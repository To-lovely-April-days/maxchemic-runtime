using System.Globalization;
using System.Text.Json;

namespace MaxChemical.Runtime.Core.Mqtt;

/// <summary>
/// 一种经网关上云的设备的说明文件（每种设备一份 JSON，格式都一样，内容不一样）。
/// 里面说了：连哪个 MQTT 服务、用哪几个主题、设备会报哪些值、能发哪些指令、会报哪些报警。
/// Runtime 当订阅方：照这份文件生成一种设备（MqttModelDevice），不用为每种设备写驱动。
///
/// 文件里给网关用的（modbus.registerMap / writeMap）和给手机 APP 画界面用的（display / commands）Runtime 不用，
/// 只从里面取两样：多久没消息算离线、哪几个值是主要读数。
/// </summary>
public sealed class MqttProductModel
{
    public string ProductKey { get; private init; } = "";
    public string ModelName { get; private init; } = "";
    public string Manufacturer { get; private init; } = "";
    public string Description { get; private init; } = "";
    /// <summary>设备库里放哪一类（文件 meta.category；没写就是空的）。</summary>
    public string Category { get; private init; } = "";
    public string ModelVersion { get; private init; } = "";

    public MqttBroker Broker { get; private init; } = new();
    public MqttTopics Topics { get; private init; } = new();
    public IReadOnlyList<MqttField> Fields { get; private init; } = Array.Empty<MqttField>();
    public IReadOnlyList<MqttService> Services { get; private init; } = Array.Empty<MqttService>();
    public IReadOnlyList<MqttAlarmEvent> Alarms { get; private init; } = Array.Empty<MqttAlarmEvent>();
    /// <summary>界面那一段点了名的值（display.groups）：当主要读数。</summary>
    public IReadOnlySet<string> KeyFields { get; private init; } = new HashSet<string>();

    /// <summary>网关多久报一次（modbus.reportIntervalMs），没写按 5 秒。</summary>
    public int ReportIntervalMs { get; private init; } = 5000;
    /// <summary>多久没消息算离线（modbus.offlineTimeoutMs），没写按 90 秒。</summary>
    public int OfflineTimeoutMs { get; private init; } = 90000;

    /// <summary>Runtime 里这种设备的类型名：存档里记的就是它，所以只跟 productKey 走。</summary>
    /// <summary>这份文件是给哪个驱动用的（meta.driver，驱动的类名）。没写就看文件名。</summary>
    public string Driver { get; private init; } = "";
    /// <summary>网关那头的寄存器表：哪个寄存器是哪个读数（modbus.registerMap）。</summary>
    public IReadOnlyList<MqttRegister> Registers { get; private init; } = Array.Empty<MqttRegister>();
    /// <summary>网关那头的写入表：哪条指令写哪个寄存器（modbus.writeMap）。</summary>
    public IReadOnlyList<MqttRegisterWrite> Writes { get; private init; } = Array.Empty<MqttRegisterWrite>();
    /// <summary>驱动自己的寄存器表（<see cref="MqttDriverMaps"/>）。有它就不看上面两张表的地址：说明文件只出名字和指令。</summary>
    public IReadOnlyList<MqttRegister>? DriverRegisters { get; set; }

    private static readonly JsonDocumentOptions Lenient = new() { AllowTrailingCommas = true, CommentHandling = JsonCommentHandling.Skip };

    /// <summary>读一份说明文件。缺了非有不可的东西（productKey、服务器地址、读数主题）就抛异常，说清楚缺什么。</summary>
    public static MqttProductModel Parse(string json)
    {
        using var doc = JsonDocument.Parse(json, Lenient);
        var root = doc.RootElement;
        if (root.ValueKind != JsonValueKind.Object) throw new FormatException("说明文件最外面应该是一个 { }");

        var meta = Obj(root, "meta");
        var mqtt = Obj(root, "mqtt");
        var topics = Obj(root, "mqttTopics");
        var modbus = Obj(root, "modbus");

        var productKey = Str(meta, "productKey");
        if (productKey == "") throw new FormatException("说明文件里没有 meta.productKey（这种设备的型号）");
        var broker = new MqttBroker
        {
            Host = Str(mqtt, "broker"),
            Port = (int)(Num(mqtt, "port") ?? 1883),
            ClientIdPrefix = Str(mqtt, "clientIdPrefix"),
            GroupId = Str(mqtt, "groupId"),
            InstanceId = Str(mqtt, "instanceId"),
            AccessKey = Str(mqtt, "accessKey"),
            SecretKey = Str(mqtt, "secretKey"),
            KeepAliveSeconds = (int)(Num(mqtt, "keepAlive") ?? 120),
            CleanSession = Bool(mqtt, "cleanSession") ?? true,
        };
        if (broker.Host == "") throw new FormatException("说明文件里没有 mqtt.broker（MQTT 服务器地址）");
        var t = new MqttTopics
        {
            Data = Str(topics, "deviceData"),
            Command = Str(topics, "command"),
            CommandReply = Str(topics, "commandReply"),
            Alarm = Str(topics, "alarm"),
            Online = Str(topics, "online"),
        };
        if (t.Data == "") throw new FormatException("说明文件里没有 mqttTopics.deviceData（读数发到哪个主题）");

        var fields = Arr(root, "dataFields").Select(ReadField).Where(f => f.Identifier != "").ToList();
        var services = Arr(root, "serviceCommands").Select(s => new MqttService
        {
            Identifier = Str(s, "identifier"),
            Name = Str(s, "name") is { Length: > 0 } n ? n : Str(s, "identifier"),
            Inputs = Arr(s, "inputParams").Select(ReadField).Where(f => f.Identifier != "").ToList(),
        }).Where(s => s.Identifier != "").ToList();
        var alarms = Arr(root, "alarmEvents").Select(a => new MqttAlarmEvent
        {
            Identifier = Str(a, "identifier"),
            Name = Str(a, "name") is { Length: > 0 } n ? n : Str(a, "identifier"),
            Level = Str(a, "level"),
            // 报警类型那一项的选项：哪个数是「正常」、哪个是报警了
            Types = Arr(a, "params").Select(ReadField).FirstOrDefault(p => p.Identifier == "alarmType")?.Options
                ?? new Dictionary<string, string>(),
        }).Where(a => a.Identifier != "").ToList();

        var key = new HashSet<string>(StringComparer.Ordinal);
        foreach (var g in Arr(Obj(root, "display"), "groups"))
            foreach (var f in Arr(g, "fields"))
                if (Str(f, "identifier") is { Length: > 0 } id) key.Add(id);

        // 文件里的地址是 4xxxx 的写法（40001 = 第 0 个保持寄存器）
        static int Pdu(double address) => (int)address >= 40001 ? (int)address - 40001 : (int)address;
        var registers = Arr(modbus, "registerMap").Where(r => Str(r, "identifier") != "" && Num(r, "address") != null).Select(r => new MqttRegister
        {
            Identifier = Str(r, "identifier"),
            Address = Pdu(Num(r, "address")!.Value),
            Count = (int)Math.Clamp(Num(r, "registerCount") ?? 1, 1, 4),
            DataType = Str(r, "dataType"),
            Scale = Num(r, "scale") is { } sc && sc != 0 ? sc : 1,
            Offset = Num(r, "offset") ?? 0,
        }).ToList();
        var writes = new List<MqttRegisterWrite>();
        foreach (var w in Arr(modbus, "writeMap"))
            foreach (var x in Arr(w, "writes"))
            {
                if (Str(w, "serviceIdentifier") == "" || Num(x, "address") == null) continue;
                writes.Add(new MqttRegisterWrite
                {
                    Service = Str(w, "serviceIdentifier"),
                    Input = Str(x, "inputIdentifier"),
                    Address = Pdu(Num(x, "address")!.Value),
                    Count = (int)Math.Clamp(Num(x, "registerCount") ?? 1, 1, 4),
                    Scale = Num(x, "scale") is { } sc && sc != 0 ? sc : 1,
                    Constant = Num(x, "value"),
                });
            }

        return new MqttProductModel
        {
            Driver = Str(meta, "driver"),
            Registers = registers,
            Writes = writes,
            ProductKey = productKey,
            ModelName = Str(meta, "modelName") is { Length: > 0 } m ? m : productKey,
            Manufacturer = Str(meta, "manufacturer"),
            Description = Str(meta, "description"),
            Category = Str(meta, "category"),
            ModelVersion = Str(meta, "modelVersion"),
            Broker = broker,
            Topics = t,
            Fields = fields,
            Services = services,
            Alarms = alarms,
            KeyFields = key,
            ReportIntervalMs = (int)Math.Clamp(Num(modbus, "reportIntervalMs") ?? 5000, 200, 600_000),
            OfflineTimeoutMs = (int)Math.Clamp(Num(modbus, "offlineTimeoutMs") ?? 90000, 5000, 3_600_000),
        };
    }

    private static MqttField ReadField(JsonElement e)
    {
        var options = new Dictionary<string, string>(StringComparer.Ordinal);
        if (e.ValueKind == JsonValueKind.Object && e.TryGetProperty("options", out var o) && o.ValueKind == JsonValueKind.Object)
            foreach (var p in o.EnumerateObject())
                if (p.Value.ValueKind == JsonValueKind.String) options[p.Name.Trim()] = p.Value.GetString()!.Trim();
        return new MqttField
        {
            Identifier = Str(e, "identifier"),
            Name = Str(e, "name") is { Length: > 0 } n ? n : Str(e, "identifier"),
            DataType = Str(e, "dataType").ToLowerInvariant(),
            Unit = Str(e, "unit"),
            Min = Num(e, "min"),
            Max = Num(e, "max"),
            Step = Num(e, "step"),
            Options = options,
        };
    }

    private static JsonElement Obj(JsonElement e, string name)
        => e.ValueKind == JsonValueKind.Object && e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.Object ? v : default;

    private static IEnumerable<JsonElement> Arr(JsonElement e, string name)
        => e.ValueKind == JsonValueKind.Object && e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.Array
            ? v.EnumerateArray().Where(x => x.ValueKind == JsonValueKind.Object).ToList() : Array.Empty<JsonElement>();

    private static string Str(JsonElement e, string name)
        => e.ValueKind == JsonValueKind.Object && e.TryGetProperty(name, out var v)
            ? v.ValueKind == JsonValueKind.String ? v.GetString()!.Trim() : v.ValueKind == JsonValueKind.Number ? v.GetRawText() : "" : "";

    private static double? Num(JsonElement e, string name)
    {
        if (e.ValueKind != JsonValueKind.Object || !e.TryGetProperty(name, out var v)) return null;
        if (v.ValueKind == JsonValueKind.Number && v.TryGetDouble(out var d)) return d;
        if (v.ValueKind == JsonValueKind.String && double.TryParse(v.GetString(), NumberStyles.Float, CultureInfo.InvariantCulture, out d)) return d;
        return null;
    }

    private static bool? Bool(JsonElement e, string name)
        => e.ValueKind == JsonValueKind.Object && e.TryGetProperty(name, out var v)
            ? v.ValueKind == JsonValueKind.True ? true : v.ValueKind == JsonValueKind.False ? false : null : null;
}

/// <summary>连哪个 MQTT 服务（阿里云微消息队列 MQTT 版：用 accessKey / secretKey 签名登录）。</summary>
public sealed class MqttBroker
{
    public string Host { get; init; } = "";
    public int Port { get; init; } = 1883;
    public string ClientIdPrefix { get; init; } = "";
    public string GroupId { get; init; } = "";
    public string InstanceId { get; init; } = "";
    public string AccessKey { get; init; } = "";
    public string SecretKey { get; init; } = "";
    public int KeepAliveSeconds { get; init; } = 120;
    public bool CleanSession { get; init; } = true;
}

/// <summary>主题模板，里面的 {deviceId} 换成那台设备的编号。</summary>
public sealed class MqttTopics
{
    public string Data { get; init; } = "";
    public string Command { get; init; } = "";
    public string CommandReply { get; init; } = "";
    public string Alarm { get; init; } = "";
    public string Online { get; init; } = "";

    public static string For(string template, string deviceId) => template.Replace("{deviceId}", deviceId, StringComparison.Ordinal);
}

/// <summary>一个值（设备报上来的，或者指令的一个参数）。Options 不空就是「几选一」：数 → 意思。</summary>
public sealed class MqttField
{
    public string Identifier { get; init; } = "";
    public string Name { get; init; } = "";
    public string DataType { get; init; } = "";
    public string Unit { get; init; } = "";
    public double? Min { get; init; }
    public double? Max { get; init; }
    public double? Step { get; init; }
    public IReadOnlyDictionary<string, string> Options { get; init; } = new Dictionary<string, string>();

    /// <summary>小数位：照 step 来（0.01 → 2 位），整数类型是 0。</summary>
    public int Decimals
    {
        get
        {
            if (DataType is "int" or "uint16" or "int16" or "uint32" or "int32" or "bool" or "enum") return 0;
            if (Step is not { } s || s <= 0 || s >= 1) return Step is >= 1 ? 0 : 2;
            return Math.Clamp((int)Math.Ceiling(-Math.Log10(s) - 1e-9), 0, 6);
        }
    }
}

public sealed class MqttService
{
    public string Identifier { get; init; } = "";
    public string Name { get; init; } = "";
    public IReadOnlyList<MqttField> Inputs { get; init; } = Array.Empty<MqttField>();
}

public sealed class MqttAlarmEvent
{
    public string Identifier { get; init; } = "";
    public string Name { get; init; } = "";
    /// <summary>alert / error（文件里怎么写就怎么存）。</summary>
    public string Level { get; init; } = "";
    public IReadOnlyDictionary<string, string> Types { get; init; } = new Dictionary<string, string>();
}

/// <summary>寄存器表里的一行：读数 = 寄存器里的数 × Scale + Offset。</summary>
public sealed class MqttRegister
{
    public string Identifier { get; init; } = "";
    /// <summary>从 0 数的寄存器地址（文件里的 40001 是 0）。</summary>
    public int Address { get; init; }
    public int Count { get; init; } = 1;
    public string DataType { get; init; } = "";
    public double Scale { get; init; } = 1;
    public double Offset { get; init; }
    public bool Is32 => DataType.Contains("32", StringComparison.Ordinal);
    public bool Signed => DataType.StartsWith("int", StringComparison.OrdinalIgnoreCase);
}

/// <summary>写入表里的一行：指令的参数 × Scale 写进寄存器；没有参数的是写一个固定的数。</summary>
public sealed class MqttRegisterWrite
{
    public string Service { get; init; } = "";
    public string Input { get; init; } = "";
    public int Address { get; init; }
    public int Count { get; init; } = 1;
    public double Scale { get; init; } = 1;
    public double? Constant { get; init; }
}
