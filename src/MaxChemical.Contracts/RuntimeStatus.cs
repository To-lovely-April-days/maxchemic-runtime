namespace MaxChemical.Contracts;

/// <summary>GET /api/v1/status 的返回：Runtime 自己的状态。</summary>
public sealed record RuntimeStatus(
    string Version,
    string Station,
    bool Simulation,
    DateTimeOffset StartedAt);
