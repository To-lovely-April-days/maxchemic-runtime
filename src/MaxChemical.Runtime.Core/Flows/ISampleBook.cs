namespace MaxChemical.Runtime.Core.Flows;

/// <summary>流程里「样品」这一步要的样品记录（由 SampleService 提供；没开时流程走到这一步出错）。返回的是写进这一步输出的一句话。</summary>
public interface ISampleBook
{
    /// <summary>新建一个样品放到位置上（架子不写格子放第一个空格）。</summary>
    /// stepKey：这一步在这次运行里的位置（带第几遍）：同一个 stepKey 已经新建过（断电前做了、检查点没记上）就返回那一个。
    /// 模拟运行也记（标「模拟」）：没接设备的时候也能把样品这一套走一遍。
    (string Code, string Where) Create(string runId, string flowName, string nodeId, string stepKey, string step, bool simulation, string locationId, string? slot, string? container, string? content);

    /// <summary>位置（格子）上有没有这次运行的样品、或者 since 以后放上去的样品（别的实验、以前留下的不算）。</summary>
    bool Present(string locationId, string? slot, string runId, DateTimeOffset since);

    /// <summary>位置的名字（「样品架 A · B3」）；没有这个位置返回 null。</summary>
    string? Describe(string locationId, string? slot);

    /// <summary>这次运行里 nodeId 那一步最近新建的样品移到位置上。</summary>
    (string Code, string Where) MoveLatest(string runId, string nodeId, string locationId, string? slot, string by);

    /// <summary>这次运行里 nodeId 那一步最近新建的样品记成用完了。</summary>
    string UseLatest(string runId, string nodeId, string by);
}
