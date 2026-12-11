namespace MaxChemical.Contracts;

// 项目（工艺存档 .mcp）和画布布局（架构 4.8.1 的 projects 接口）。

/// <summary>画布上的一台设备（存档里的位置和大小，画布坐标）。</summary>
public sealed record CanvasDeviceDto(string Id, string Name, string TypeName, string? Category, double X, double Y, double Width, double Height);

/// <summary>画布上的一段管道。Type：Straight 直管 / Elbow 弯管 / ZShape Z 形 / Tee 三通（主管 Length、支管 VerticalLength；旧 MaxChemic 程序不认）。长度字段按类型用。</summary>
public sealed record CanvasPipeDto(
    string Id, string Type, double X, double Y, double Width, double Rotation,
    double? Length, double? HorizontalLength, double? VerticalLength, double? TopHorizontalLength, double? BottomHorizontalLength);

public sealed record CanvasLayoutDto(double Width, double Height, IReadOnlyList<CanvasDeviceDto> Devices, IReadOnlyList<CanvasPipeDto> Pipes);

/// <summary>项目列表里的一项。</summary>
public sealed record ProjectSummaryDto(
    // 文件名（不带 .mcp），接口里用它找项目
    string Id,
    string Name,
    string? Description,
    DateTimeOffset ModifiedAt,
    string FlowName,
    int NodeCount,
    CanvasLayoutDto Canvas,
    // 这个项目就是 Runtime 当前部署的那个
    bool Deployed,
    // 读存档出错时的原因（列表里照样列出来，打不开）
    string? Error,
    // 最新发布的版本（没发布过是 null）
    int? PublishedVersion = null,
    // 在审核中的那次：「v8 等张伟审核」「v8 被退回」
    string? ReviewText = null,
    // 存档里的项目 Id（运行记着的是它：FlowRunDto.ProjectId）
    string? ArchiveId = null);

public sealed record CreateProjectRequest(string Name);

/// <summary>导入项目文件：Content 是 .mcp 的原文（JSON），Name 选填（不填用存档里的名字），FileName 只记审计。</summary>
public sealed record ImportProjectRequest(string Content, string? Name = null, string? FileName = null);
