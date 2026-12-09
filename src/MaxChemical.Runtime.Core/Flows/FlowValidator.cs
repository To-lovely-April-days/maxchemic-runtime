using DevicePlugins.Devices;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Devices;

namespace MaxChemical.Runtime.Core.Flows;

/// <summary>
/// 只校验不部署：流程设计器编辑时用。设备按存档画布上的设备类型找驱动模板（不需要这台设备已经部署），
/// 编译规则和部署时完全一样（同一个 FlowCompiler）。
/// </summary>
public sealed class FlowValidator
{
    private readonly DevicePluginCatalog _catalog;
    private readonly FlowCompiler _compiler = new();

    public FlowValidator(DevicePluginCatalog catalog) => _catalog = catalog;

    public FlowValidationDto Validate(ProjectArchive archive)
    {
        var result = _compiler.Compile(archive, new ArchiveDevices(archive, _catalog), "validate");
        var flow = result.Flow;
        return new FlowValidationDto(!result.HasErrors, flow?.NodeCount ?? 0, flow?.Variables ?? Array.Empty<VariableDefinition>(), result.Diagnostics);
    }

    /// <summary>存档画布上的设备 → 对应驱动类型的模板实例（只读命令表）。</summary>
    private sealed class ArchiveDevices : IFlowDeviceCatalog
    {
        private readonly Dictionary<string, IDevice> _byId = new(StringComparer.Ordinal);

        public ArchiveDevices(ProjectArchive archive, DevicePluginCatalog catalog)
        {
            foreach (var d in archive.Devices)
            {
                var entry = catalog.TryGetType(d.TypeName, out var e) ? e : catalog.Types.FirstOrDefault(t => t.Template.Name == d.TypeName);
                if (entry != null) _byId[d.Id] = entry.Template;
            }
        }

        public bool TryGetDevice(string deviceId, out IDevice device) => _byId.TryGetValue(deviceId, out device!);
    }
}
