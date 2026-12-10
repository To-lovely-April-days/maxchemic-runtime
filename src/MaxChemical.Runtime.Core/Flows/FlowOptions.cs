namespace MaxChemical.Runtime.Core.Flows;

/// <summary>appsettings 的 "Flows" 节（流程运行时，架构 4.4）。</summary>
public sealed class FlowOptions
{
    public const string Section = "Flows";

    /// <summary>
    /// 一个分支在等待（倒计时、等稳定、条件确认）时，其它前台分支在节点之间停住，等它结束再继续。
    /// 旧引擎就是这样（对话框打开时暂停其它分支）；后台循环不受影响。关掉后各分支互不影响。
    /// </summary>
    public bool PauseOtherBranchesDuringWaits { get; set; } = true;

    /// <summary>条件等待满足后请人确认：多久没人回复就自动继续。0 表示一直等（和旧程序一样）。</summary>
    public double ConditionConfirmTimeoutSeconds { get; set; } = 0;

    /// <summary>流程出错中止（Error）时，让流程用到的设备进入安全态。</summary>
    public bool SafeStateOnError { get; set; } = true;

    /// <summary>开始运行时，流程用到的真实设备还没连上，最多等多久（期间会要求监督器去连）。</summary>
    public double ConnectTimeoutSeconds { get; set; } = 30;

    /// <summary>停止流程时让设备停下（StopAllActiveStates）的时间上限。</summary>
    public double StopDevicesTimeoutSeconds { get; set; } = 10;

    /// <summary>停止或出错后，还在执行的设备命令最多再等多久（驱动的命令不能中途取消）。</summary>
    public double CommandGraceSeconds { get; set; } = 10;

    /// <summary>
    /// 检查点文件。相对路径相对于 Runtime 程序目录。几个实验同时跑时每个一份，放在它旁边的 runs 目录里
    /// （「State/runs/运行ID.json」）；这个文件本身只在读旧版本留下的检查点时用。
    /// </summary>
    public string CheckpointFile { get; set; } = "State/current-run.json";

    /// <summary>同时最多跑几个实验（每个只占自己用到的设备）。</summary>
    public int MaxConcurrentRuns { get; set; } = 4;

    /// <summary>排程每次最多算几秒（OR-Tools CP-SAT；超时用当时找到的最好结果）。</summary>
    public double PlannerSeconds { get; set; } = 2;

    /// <summary>两次写检查点之间至少隔多久（毫秒）。节点开始、结束都会触发写，太快的循环会被合并。</summary>
    public int CheckpointMinIntervalMs { get; set; } = 200;

    public RecoveryOptions Recovery { get; set; } = new();

    /// <summary>运行开始时的变量（旧程序从 MySQL 读的自定义变量，Runtime 接数据库之前先写在这里）。</summary>
    public Dictionary<string, string?> Variables { get; set; } = new();

    /// <summary>内存里保留最近多少次运行的记录（GET /runs）。</summary>
    public int KeepRuns { get; set; } = 20;
}

/// <summary>Runtime 重启后发现上次的运行没做完（架构 4.4.7）。</summary>
public sealed class RecoveryOptions
{
    /// <summary>
    /// 等人选择续跑还是停止之前，设备怎么办：
    /// "SafeState"（默认）流程用到的设备全部进入安全态；"Hold" 保持现状；
    /// "Listed" 只让 SafeStateDevices 里列的设备（设备 ID 或驱动类型名）进入安全态。
    /// </summary>
    public string HoldMode { get; set; } = "SafeState";

    public List<string> SafeStateDevices { get; set; } = new();
}
