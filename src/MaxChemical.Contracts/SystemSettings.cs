namespace MaxChemical.Contracts;

// 设置页（画板 Helm-SetGeneral / SetNotify / SetData / SetDrivers / SetAbout）。只有管理员能改，改了都记审计。

/// <summary>
/// 存在 Runtime 上、所有终端共用的设置。
/// StationName：这台工作站叫什么（登录页、关于、大屏上显示）；AutoLockMinutes：没人动多久自动锁屏，0 = 不锁；
/// TimeFormat："24h" 或 "12h"。
/// </summary>
/// ReadingsKeepDays：运行结束多少天以后删掉原始读数（步骤、结果、报警、签名留着；签了名的不删），0 = 一直存；
/// LogKeepDays：Runtime 日志留几天；KeepBackups：「现在备份一次」留几份。
public sealed record SystemSettingsDto(string StationName, int AutoLockMinutes, string TimeFormat, DateTimeOffset? UpdatedAt, string? UpdatedBy,
    int ReadingsKeepDays = 0, int LogKeepDays = 30, int KeepBackups = 30);

/// <summary>改设置：不给的不改。</summary>
public sealed record SystemSettingsRequest(string? StationName = null, int? AutoLockMinutes = null, string? TimeFormat = null,
    int? ReadingsKeepDays = null, int? LogKeepDays = null, int? KeepBackups = null);

/// <summary>改「原始读数存多久」之前看一眼：按这个天数现在会删掉几次运行、多少笔读数（签了名的不算）。</summary>
public sealed record RetentionPreviewDto(int Days, int Runs, long Points);

/// <summary>数据和备份：数据放在哪、各占多少、硬盘还剩多少、各种数据存多久。</summary>
public sealed record StorageDto(
    string DataFolder,
    string? Drive,
    long? DriveTotalBytes,
    long? DriveFreeBytes,
    IReadOnlyList<StoragePartDto> Parts,
    IReadOnlyList<RetentionDto> Retention,
    HistoryStatusDto History,
    IReadOnlyList<BackupDto> Backups,
    string BackupFolder);

/// <summary>一类数据占多少（Bytes 为 null 表示不在这台电脑上，比如存在 MySQL 里）。</summary>
public sealed record StoragePartDto(string Name, string Where, long? Bytes, string? Note);

/// <summary>一类数据存多久（照实际的规则写；原始读数、日志、备份能在设置里改）。</summary>
public sealed record RetentionDto(string Name, string Rule);

public sealed record BackupDto(string File, long Bytes, DateTimeOffset At, IReadOnlyList<string> Contents, string? Note);

public sealed record PluginLoadErrorDto(string File, string Error);

/// <summary>设备驱动：插件目录、已加载的设备类型、没加载上的插件。</summary>
public sealed record DriversDto(string PluginPath, IReadOnlyList<DeviceTypeDto> Types, IReadOnlyList<PluginLoadErrorDto> Errors);

public sealed record ComponentDto(string Name, string Version, string License, string Where);

/// <summary>关于：版本、运行环境、用到的开源组件。</summary>
public sealed record AboutDto(
    string Product,
    string Version,
    DateTimeOffset? BuiltAt,
    string Runtime,
    string Os,
    string Station,
    DateTimeOffset StartedAt,
    IReadOnlyList<ComponentDto> Components);
