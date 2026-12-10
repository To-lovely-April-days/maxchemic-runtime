using System.Text.Json.Serialization;
using MaxChemical.Contracts;

namespace MaxChemical.Runtime.Core.History;

/// <summary>
/// 写库队列里的一条。数据库写不进去时整批按 JSON 记到本机文件（每行一条），所以都要能序列化（"k" 区分种类）。
/// </summary>
[JsonPolymorphic(TypeDiscriminatorPropertyName = "k")]
[JsonDerivedType(typeof(RunItem), "run")]
[JsonDerivedType(typeof(NodeItem), "node")]
[JsonDerivedType(typeof(SampleItem), "sample")]
[JsonDerivedType(typeof(VariableItem), "var")]
[JsonDerivedType(typeof(AlarmItem), "alarm")]
[JsonDerivedType(typeof(DevicesItem), "devices")]
public abstract record HistoryItem(string RunId);

/// <summary>一次运行：开始时插入，之后每次状态变化按 RunId 覆盖。</summary>
public sealed record RunItem(ExperimentDto Run) : HistoryItem(Run.RunId);

/// <summary>一步做完（成功 / 失败 / 跳过 / 重试前那一次 / 被打断）：插入一条。</summary>
public sealed record NodeItem(NodeRecordDto Node) : HistoryItem(Node.RunId);

/// <summary>运行期间的一个设备读数。</summary>
public sealed record SampleItem(
    string RunId, string DeviceId, string? DeviceName, string Name, string? DisplayName, string? Unit, double Value, DateTimeOffset At)
    : HistoryItem(RunId);

public sealed record VariableItem(string RunId, VariableRecordDto Variable) : HistoryItem(RunId);

/// <summary>运行期间的报警：按 AlarmId 覆盖（确认、恢复都会更新）。</summary>
public sealed record AlarmItem(string RunId, ExperimentAlarmDto Alarm) : HistoryItem(RunId);

/// <summary>这次运行用到的设备（ID → 名字），开始时写一次，跟在 RunItem 后面。</summary>
public sealed record DevicesItem(string RunId, IReadOnlyList<ExperimentDeviceDto> Devices) : HistoryItem(RunId);
