using Microsoft.AspNetCore.SignalR;

namespace MaxChemical.Runtime.Hubs;

/// <summary>实时推送：读数（Tag）、运行状态、报警、交互请求。见架构文档 4.8.2。</summary>
public sealed class RuntimeHub : Hub
{
}
