namespace MaxChemical.Runtime.Core.History;

/// <summary>数据记录（架构 4.7）的配置，appsettings.json 的 "History" 段。</summary>
public sealed class HistoryOptions
{
    public const string Section = "History";

    /// <summary>
    /// MySQL 连接串，例如 "Server=192.168.1.10;Database=maxchemical;Uid=…;Pwd=…;CharSet=utf8mb4"。
    /// 不填就存在本机的 SQLite 文件（LocalFile），适合没装数据库的电脑和开发机。
    /// 填了但连不上时：先把要写的记在 SpoolFolder，连上以后按顺序补写，同时报一条警告。
    /// </summary>
    public string? MySql { get; set; }

    /// <summary>没配 MySQL 时用的本机文件。</summary>
    public string LocalFile { get; set; } = "State/history.db";

    /// <summary>数据库写不进去时先记在这里（每批一个 .jsonl 文件）。</summary>
    public string SpoolFolder { get; set; } = "State/history-spool";

    /// <summary>运行期间设备读数写库：值变了（超过 Deadband）至少隔这么久才写一笔……</summary>
    public double SampleMinSeconds { get; set; } = 2;

    /// <summary>……没怎么变也至少这么久写一笔（和旧程序一样 2–5 秒）。</summary>
    public double SampleMaxSeconds { get; set; } = 5;

    /// <summary>相对死区：变化超过上次写入值的这个比例才算「变了」（模拟量有噪声，不能变一点就写）。</summary>
    public double Deadband { get; set; } = 0.01;

    /// <summary>写库队列最多放多少条。满了只丢设备读数，运行和步骤记录先记到本机文件。</summary>
    public int QueueCapacity { get; set; } = 20000;

    /// <summary>每次最多写多少条（一个事务）。</summary>
    public int BatchSize { get; set; } = 500;

    /// <summary>数据库写不进去以后，隔多久再试一次。</summary>
    public double RetrySeconds { get; set; } = 30;

    /// <summary>数据页「存过的组合」（大家共用，换电脑也有）。</summary>
    public string DataViewsFile { get; set; } = "State/data-views.json";
}
