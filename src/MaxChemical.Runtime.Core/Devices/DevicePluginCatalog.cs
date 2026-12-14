using System.ComponentModel.Composition;
using System.ComponentModel.Composition.Hosting;
using System.Diagnostics.CodeAnalysis;
using System.Reflection;
using System.Reflection.Metadata;
using System.Reflection.PortableExecutable;
using System.Runtime.Loader;
using DevicePlugins.Devices;
using MaxChemical.Contracts;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace MaxChemical.Runtime.Core.Devices;

/// <summary>
/// 驱动插件目录：用 MEF 扫插件目录里 [Export(typeof(IDevice))] 的驱动，只提供「有哪些设备类型」，
/// 不持有运行中的设备（那是 DeviceRegistry 的事），架构 4.2.1。逻辑沿用旧程序的 DeviceManager：
/// 一个坏插件只丢它自己，不拖垮其余的。
///
/// 和旧程序不同的两点：
/// - 只把引用了 DevicePlugins 的 dll 当插件扫；DevicePlugins、Serilog 这些共享程序集 Runtime 自己已经有，跳过，
///   避免同一个程序集从两个路径加载。
/// - 插件目录挂到程序集解析上：驱动自带的依赖（如 MicroReactor 的 MathNet.Numerics）放在插件目录里也能找到。
///   旧程序这类依赖到不了主目录就会静默加载失败。
/// </summary>
public sealed class DevicePluginCatalog : IDisposable
{
    private readonly ILogger<DevicePluginCatalog> _logger;
    private readonly string _pluginPath;
    private readonly string _mqttModelPath;
    private readonly Dictionary<string, DeviceTypeEntry> _types = new(StringComparer.Ordinal);
    private CompositionContainer? _container;
    private bool _resolverAttached;
    private readonly List<PluginLoadErrorDto> _errors = new();

    /// <summary>上次加载时没加载上的插件（设置页「设备驱动」里列出来）。</summary>
    public IReadOnlyList<PluginLoadErrorDto> LoadErrors => _errors.ToList();

    public DevicePluginCatalog(IOptions<DeviceHostOptions> options, ILogger<DevicePluginCatalog> logger)
    {
        _logger = logger;
        var path = options.Value.PluginPath;
        _pluginPath = Path.IsPathRooted(path) ? path : Path.Combine(AppContext.BaseDirectory, path);
        var mqtt = options.Value.MqttModelPath;
        _mqttModelPath = Path.IsPathRooted(mqtt) ? mqtt : Path.Combine(AppContext.BaseDirectory, mqtt);
        if (!string.IsNullOrWhiteSpace(options.Value.MqttClientName)) Mqtt.MqttLinks.ClientName = options.Value.MqttClientName.Trim();
    }

    /// <summary>MQTT 说明文件放哪个文件夹。</summary>
    public string MqttModelPath => _mqttModelPath;

    public string PluginPath => _pluginPath;

    public IReadOnlyCollection<DeviceTypeEntry> Types => _types.Values;

    public bool TryGetType(string typeName, [MaybeNullWhen(false)] out DeviceTypeEntry entry) => _types.TryGetValue(typeName, out entry);

    public void Load()
    {
        _types.Clear();
        _errors.Clear();
        _container?.Dispose();
        _container = null;

        if (!Directory.Exists(_pluginPath))
        {
            _logger.LogWarning("驱动插件目录不存在：{Path}。没有驱动插件。", _pluginPath);
            LoadMqttModels();
            return;
        }

        AttachResolver();

        var catalog = new AggregateCatalog();
        foreach (var dll in Directory.EnumerateFiles(_pluginPath, "*.dll"))
        {
            var file = Path.GetFileName(dll);
            try
            {
                if (!ReferencesDevicePlugins(dll)) continue;

                var assemblyCatalog = new AssemblyCatalog(dll);
                // AssemblyCatalog 是惰性的：在这里摸一下 Parts，逼它当场加载，坏插件就地丢掉
                _ = assemblyCatalog.Parts.Count();
                catalog.Catalogs.Add(assemblyCatalog);
            }
            catch (ReflectionTypeLoadException ex)
            {
                var detail = string.Join("; ", ex.LoaderExceptions.Where(e => e != null).Select(e => e!.Message).Distinct().Take(5));
                _logger.LogWarning("驱动插件 {File} 加载失败：类型加载失败（{Detail}）。通常是驱动的依赖没有一起放进插件目录。", file, detail);
                _errors.Add(new PluginLoadErrorDto(file, $"类型加载失败（{detail}）。通常是驱动的依赖没有一起放进插件目录"));
            }
            catch (Exception ex)
            {
                _logger.LogWarning("驱动插件 {File} 加载失败：{Error}", file, ex.Message);
                _errors.Add(new PluginLoadErrorDto(file, ex.Message));
            }
        }

        // 默认的静默拒绝：某个驱动的导出组合失败时只少它一个
        _container = new CompositionContainer(catalog);
        IEnumerable<Lazy<IDevice>> exports;
        try
        {
            exports = _container.GetExports<IDevice>().ToList();
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "枚举驱动插件失败");
            return;
        }

        foreach (var export in exports)
        {
            try
            {
                // 模板实例：只用来读名称、分类、命令等元数据，不连接、不初始化
                var template = export.Value;
                var type = template.GetType();
                if (_types.ContainsKey(type.Name))
                {
                    _logger.LogWarning("驱动类型名重复：{Type}（{Assembly}），后一个忽略", type.Name, type.Assembly.GetName().Name);
                    continue;
                }
                if (type.GetConstructor(Type.EmptyTypes) == null)
                {
                    _logger.LogWarning("驱动 {Type} 没有无参构造函数，无法按存档创建实例，忽略", type.Name);
                    continue;
                }
                _types[type.Name] = new DeviceTypeEntry(type, template);
                _logger.LogInformation("驱动插件：{Name}（{Type}，{Category}）", template.Name, type.Name, template.Category);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "创建驱动模板实例失败");
            }
        }

        LoadMqttModels();
        _logger.LogInformation("驱动插件加载完成，共 {Count} 种设备类型，目录 {Path}", _types.Count, _pluginPath);
    }

    /// <summary>
    /// 经网关上云的设备：MQTT 说明文件夹里每份 .json 是一种设备（Mqtt.MqttProductModel），不用写驱动。
    /// 一份文件读不了只丢它自己，列进「没加载上的插件」。
    /// </summary>
    private void LoadMqttModels()
    {
        if (!Directory.Exists(_mqttModelPath)) return;
        foreach (var file in Directory.EnumerateFiles(_mqttModelPath, "*.json").OrderBy(f => f, StringComparer.Ordinal))
        {
            var name = Path.GetFileName(file);
            try
            {
                var model = Mqtt.MqttProductModel.Parse(File.ReadAllText(file));
                if (_types.ContainsKey(model.TypeName))
                {
                    _logger.LogWarning("MQTT 说明文件 {File} 的型号 {Key} 已经有了，后一个忽略", name, model.ProductKey);
                    _errors.Add(new PluginLoadErrorDto(name, $"型号 {model.ProductKey} 已经有另一份说明文件了，这一份没用上"));
                    continue;
                }
                _types[model.TypeName] = new DeviceTypeEntry(model.TypeName, new Mqtt.MqttModelDevice(model), () => new Mqtt.MqttModelDevice(model), "MQTT 说明文件 " + name, model.ModelVersion);
                _logger.LogInformation("MQTT 设备：{Name}（{Type}，{Fields} 个读数，{Services} 条指令）", model.ModelName, model.TypeName, model.Fields.Count, model.Services.Count);
            }
            catch (Exception ex)
            {
                _logger.LogWarning("MQTT 说明文件 {File} 读不了：{Error}", name, ex.Message);
                _errors.Add(new PluginLoadErrorDto(name, "MQTT 说明文件读不了：" + ex.Message));
            }
        }
    }

    /// <summary>不加载程序集，只读元数据，看它是否引用了 DevicePlugins。</summary>
    private static bool ReferencesDevicePlugins(string path)
    {
        using var stream = File.OpenRead(path);
        using var pe = new PEReader(stream);
        if (!pe.HasMetadata) return false;
        var md = pe.GetMetadataReader();
        if (!md.IsAssembly) return false;
        var selfName = md.GetString(md.GetAssemblyDefinition().Name);
        if (selfName == "DevicePlugins") return false;
        foreach (var handle in md.AssemblyReferences)
        {
            if (md.GetString(md.GetAssemblyReference(handle).Name) == "DevicePlugins") return true;
        }
        return false;
    }

    private void AttachResolver()
    {
        if (_resolverAttached) return;
        AssemblyLoadContext.Default.Resolving += ResolveFromPluginFolder;
        _resolverAttached = true;
    }

    private Assembly? ResolveFromPluginFolder(AssemblyLoadContext context, AssemblyName name)
    {
        if (string.IsNullOrEmpty(name.Name)) return null;
        var candidate = Path.Combine(_pluginPath, name.Name + ".dll");
        if (!File.Exists(candidate)) return null;
        _logger.LogDebug("从插件目录解析依赖 {Assembly}", name.Name);
        return context.LoadFromAssemblyPath(candidate);
    }

    public void Dispose()
    {
        _container?.Dispose();
        if (_resolverAttached) AssemblyLoadContext.Default.Resolving -= ResolveFromPluginFolder;
    }
}

/// <summary>一种设备类型：驱动类 + 一个只读元数据的模板实例。</summary>
public sealed class DeviceTypeEntry
{
    private readonly Func<IDevice> _create;
    private readonly string _assembly;
    private readonly string? _version;

    public DeviceTypeEntry(Type type, IDevice template)
    {
        Type = type;
        TypeName = type.Name;
        Template = template;
        _create = () => (IDevice)Activator.CreateInstance(type)!;
        _assembly = type.Assembly.GetName().Name ?? "";
        _version = type.Assembly.GetName().Version?.ToString();
    }

    /// <summary>不是一个类一种设备的（MQTT 说明文件生成的）：类型名、怎么建、从哪来都自己给。</summary>
    public DeviceTypeEntry(string typeName, IDevice template, Func<IDevice> create, string source, string? version)
    {
        Type = template.GetType();
        TypeName = typeName;
        Template = template;
        _create = create;
        _assembly = source;
        _version = string.IsNullOrWhiteSpace(version) ? null : version;
    }

    public Type Type { get; }
    /// <summary>存档里记的类型名。驱动插件是类名；MQTT 设备是 Mqtt_ + 型号。</summary>
    public string TypeName { get; }
    public IDevice Template { get; }

    public IDevice CreateInstance() => _create();

    /// <summary>驱动的配置参数（串口号、站号……，部署时按存档里设备的 Parameters 套上去）。</summary>
    public IReadOnlyList<CommandParameterDto> ConfigParameters() => Params(Template.Parameters);

    /// <summary>一台已部署设备现在实际用的配置参数值。</summary>
    public static IReadOnlyList<CommandParameterDto> CurrentParameters(IDevice device) => Params(device.Parameters);

    /// <summary>命令和参数表（来自模板实例，只读）。</summary>
    public IReadOnlyList<DeviceCommandDto> Commands()
        => (Template.Commands ?? new List<DeviceCommand>()).Where(c => c != null).Select(c => new DeviceCommandDto(
            c.Name, c.HelpText ?? "", Params(c.InputParameters), Params(c.OutputParameters), c.Hidden, c.MergedInto)).ToList();

    private static IReadOnlyList<ParameterChoiceDto>? Choices(ParameterBase p)
        => p.Choices is { Count: > 0 } c ? c.Select(x => new ParameterChoiceDto(x.Value, x.Label)).ToList() : null;

    private static IReadOnlyList<CommandParameterDto> Params(DeviceParameters? p)
        => (p?.Variables ?? new System.Collections.ObjectModel.ObservableCollection<ParameterBase>()).Where(v => v != null).Select(v => v switch
        {
            NumberParameter n => new CommandParameterDto(n.Name, Label(n), "number", Raw(n.Value),
                double.IsFinite(n.MinValue) && n.MinValue > double.MinValue ? n.MinValue : null,
                double.IsFinite(n.MaxValue) && n.MaxValue < double.MaxValue ? n.MaxValue : null, n.DecimalPlaces, n.Unit, Array.Empty<string>(), Choices(n)),
            BooleanParameter b => new CommandParameterDto(b.Name, Label(b), "boolean", b.Value is true ? "true" : "false", null, null, null, b.Unit, Array.Empty<string>(), Choices(b)),
            EnumParameter e => new CommandParameterDto(e.Name, Label(e), "enum", e.Value?.ToString(), null, null, null, e.Unit,
                e.EnumType == null ? Array.Empty<string>() : Enum.GetNames(e.EnumType)),
            StringParameter s => new CommandParameterDto(s.Name, Label(s), "text", s.Value?.ToString(), null, null, null, s.Unit,
                s.Options?.ToList() ?? new List<string>()),
            _ => new CommandParameterDto(v.Name, Label(v), "text", v.Value?.ToString(), null, null, null, v.Unit, Array.Empty<string>()),
        }).ToList();

    private static string Label(ParameterBase p) => !string.IsNullOrWhiteSpace(p.Label) ? p.Label : string.IsNullOrWhiteSpace(p.HelpText) ? p.Name : p.HelpText;

    private static string? Raw(object? v) => v switch
    {
        null => null,
        double d => d.ToString(System.Globalization.CultureInfo.InvariantCulture),
        IFormattable f => f.ToString(null, System.Globalization.CultureInfo.InvariantCulture),
        _ => v.ToString(),
    };

    public DeviceTypeDto ToDto() => new(
        TypeName,
        Template.Name,
        Template.Category,
        Template.Manufacturer,
        _assembly,
        Template.SupportsZLanGateway,
        typeof(ISafeStateCapable).IsAssignableFrom(Type),
        Template.Commands?.Where(c => !c.Hidden).Select(c => c.Name).ToList() ?? new List<string>(),
        (Template as Device)?.CollectableParameters.Select(p => new CollectableParameterDto(p.Name, p.DisplayName, p.Unit)).ToList()
            ?? new List<CollectableParameterDto>(),
        _version,
        (Template.AllowedRegions ?? new List<MaxChemical.Core.RegionType>()).Where(r => r != MaxChemical.Core.RegionType.None).Distinct().Select(r => r.ToString()).ToList());
}
