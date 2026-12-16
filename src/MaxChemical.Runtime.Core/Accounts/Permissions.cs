using MaxChemical.Contracts;

namespace MaxChemical.Runtime.Core.Accounts;

/// <summary>
/// 每种角色能做什么（设计稿 Helm-Users 的权限表，按 Runtime 现在有的功能改过）。
/// 角色是一级比一级多：只能看 &lt; 操作员 &lt; 工艺员 &lt; 管理员，所以每件事只记「最低要什么角色」。
/// 控制权另外查（ControlService.Check）：Where="control" 的要有控制权，"field" 的只能在现场工作站做。
/// </summary>
public static class Permissions
{
    // 每件事的 Key（界面按它判断按钮能不能点，GET /auth/me 的 Can 也是这些 Key）
    public const string View = "view";
    public const string RunOperate = "run.operate";
    public const string RunStop = "run.stop";
    public const string Respond = "run.respond";
    public const string Deploy = "run.deploy";
    public const string ControlAsk = "control.ask";
    public const string ControlAnswer = "control.answer";
    public const string ProjectEdit = "design.edit";
    public const string DeviceOperate = "device.operate";
    public const string AlarmAck = "alarm.ack";
    public const string AlarmShelve = "alarm.shelve";
    public const string AlarmRules = "alarm.rules";
    public const string EmergencyStop = "safety.estop";
    public const string HistoryNote = "history.note";
    public const string HistorySign = "history.sign";
    public const string AuditRead = "system.audit";
    public const string UserManage = "system.users";
    public const string SystemSettings = "system.settings";
    public const string FlowSubmit = "design.submit";
    public const string InterlockEdit = "safety.interlock.edit";
    public const string InterlockBypass = "safety.interlock.bypass";
    public const string InterlockReset = "safety.interlock.reset";
    public const string FlowPublish = "design.publish";
    public const string MaterialEdit = "material.edit";
    public const string MaterialRefill = "material.refill";
    public const string DoeEdit = "doe.edit";
    public const string DoeFill = "doe.fill";
    public const string DeviceUsage = "device.usage";
    public const string SampleLocationEdit = "sample.location";
    public const string SampleMove = "sample.move";
    public const string KineticsEdit = "kinetics.edit";
    public const string InterlockTest = "interlock.test";
    public const string AccessManage = "system.access";

    public sealed record Rule(string Key, string Group, string Action, UserRole MinRole, string Where, bool Sign, bool Reason, string Refusal);

    /// <summary>权限表。Refusal 是角色不够时给人看的话。</summary>
    public static readonly IReadOnlyList<Rule> Rules = new Rule[]
    {
        new(RunOperate, "运行", "开始、暂停、接着跑，排队（加、删、换顺序、开始队列）", UserRole.Operator, "control", false, false, "只能看的账号不能开始、暂停流程"),
        new(RunStop, "运行", "停止整个流程", UserRole.Operator, "control", true, true, "只能看的账号不能停止流程（急停不受限制）"),
        new(Respond, "运行", "回复等待和确认（跳过等待、确认继续……）", UserRole.Operator, "control", false, false, "只能看的账号不能回复流程的等待和确认"),
        new(Deploy, "运行", "部署项目（把项目装到 Runtime 上准备运行）", UserRole.Operator, "control", false, false, "只能看的账号不能部署项目"),
        new(ControlAsk, "运行", "申请远程控制", UserRole.Operator, "any", false, false, "只能看的账号不能申请控制"),
        new(ControlAnswer, "运行", "同意别人远程控制、收回控制", UserRole.Operator, "field", false, false, "只能看的账号不能同意或收回控制"),
        new(ProjectEdit, "设计", "改工艺画布、改流程（新建、保存、删除项目）", UserRole.Engineer, "field", false, false, "改项目要工艺员或管理员"),
        new(FlowSubmit, "设计", "提交流程审核（要签名「我执行」）", UserRole.Engineer, "field", true, false, "提交审核要工艺员或管理员"),
        new(FlowPublish, "设计", "审核别人提交的流程：批准发布或退回（要签名，不能审核自己提交的）", UserRole.Admin, "any", true, false, "批准发布要管理员"),
        new(DoeEdit, "DOE", "新建、改、停止、删 DOE，另开一轮（开始、暂停、接着做按「开始、暂停、接着跑」）", UserRole.Engineer, "any", false, false, "DOE 要工艺员或管理员来设"),
        new(DoeFill, "DOE", "填 DOE 每一次的结果", UserRole.Operator, "any", false, false, "只能看的账号不能填结果"),
        new(MaterialEdit, "原料", "登记、改、删原料", UserRole.Engineer, "any", false, false, "登记和改原料要工艺员或管理员"),
        new(MaterialRefill, "原料", "补料、改余量", UserRole.Operator, "any", false, false, "只能看的账号不能补料"),
        new(SampleLocationEdit, "样品", "加、改、删放样品的位置（架子、单个位置）", UserRole.Engineer, "any", false, false, "加和改位置要工艺员或管理员"),
        new(SampleMove, "样品", "登记样品、移样品（扫码）、记成用完了", UserRole.Operator, "any", false, false, "只能看的账号不能动样品"),
        new(InterlockTest, "联锁", "全部测试（每条算一遍、查设备和读数，不动设备）", UserRole.Engineer, "any", false, false, "联锁全部测试要工艺员或管理员"),
        new(KineticsEdit, "动力学", "导入数据、改段和基线、拟合、算安全参数", UserRole.Engineer, "any", false, false, "导入数据、拟合要工艺员或管理员"),
        new(DeviceOperate, "设备", "调试、手动发命令、连接 / 断开设备，确认「要人看」的设备", UserRole.Operator, "control", false, false, "只能看的账号不能操作设备"),
        new(DeviceUsage, "设备", "改设备在几个实验之间怎么用（独占 / 轮流用 / 同时用、谁先给、交出去之前做什么）", UserRole.Engineer, "field", false, false, "改设备怎么用要工艺员或管理员"),
        new(AlarmAck, "报警", "确认报警", UserRole.Operator, "control", false, false, "只能看的账号不能确认报警"),
        new(AlarmShelve, "报警", "屏蔽报警、取消屏蔽", UserRole.Engineer, "control", false, false, "屏蔽报警要工艺员或管理员"),
        new(AlarmRules, "报警", "改报警规则", UserRole.Admin, "field", true, false, "改报警规则要管理员"),
        new(HistoryNote, "历史", "给做完的实验补备注（运行记录本身不能改）", UserRole.Operator, "any", false, false, "只能看的账号不能补备注"),
        new(HistorySign, "历史", "在实验报告上签名：执行（操作员以上）、审核（工艺员以上，不能审核自己签执行的）；签了以后结果不能再改", UserRole.Operator, "any", true, false, "只能看的账号不能在报告上签名"),
        new(EmergencyStop, "安全", "急停", UserRole.Viewer, "any", false, false, ""),
        new(InterlockEdit, "安全", "加、改、删联锁", UserRole.Admin, "field", true, true, "改联锁要管理员"),
        new(InterlockBypass, "安全", "旁路联锁（还要另一个人签名批准）、提前结束旁路", UserRole.Engineer, "field", true, true, "旁路联锁要工艺员或管理员"),
        new(InterlockReset, "安全", "联锁触发后到现场复位", UserRole.Operator, "field", true, false, "只能看的账号不能复位联锁"),
        new(AuditRead, "系统", "看审计记录", UserRole.Engineer, "any", false, false, "审计记录只有工艺员和管理员能看"),
        new(UserManage, "系统", "管理账号和角色（加人、改角色、重设密码、停用）", UserRole.Admin, "any", true, false, "管理账号要管理员"),
        new(AccessManage, "系统", "门禁：给人绑卡、录人脸、改有效期、下发到门禁、看进出记录（加 / 删门禁设备按「改设置」）", UserRole.Admin, "any", false, false, "门禁要管理员来管"),
        new(SystemSettings, "系统", "改设置（只能在现场）、看数据目录和驱动、现在备份一次、导出诊断信息", UserRole.Admin, "field", false, false, "设置要管理员"),
    };

    private static readonly Dictionary<string, Rule> ByKey = Rules.ToDictionary(r => r.Key, StringComparer.Ordinal);

    public static Rule? Get(string key) => ByKey.GetValueOrDefault(key);

    public static string RoleName(UserRole r) => r switch
    {
        UserRole.Viewer => "只能看",
        UserRole.Operator => "操作员",
        UserRole.Engineer => "工艺员",
        UserRole.Admin => "管理员",
        _ => r.ToString(),
    };

    public static bool Allows(UserRole role, string key) => key == View || (ByKey.TryGetValue(key, out var r) && role >= r.MinRole);

    /// <summary>这个角色能不能做这件事：能做返回 null，不能做返回给人看的原因。</summary>
    public static string? Refuse(UserRole role, string key)
    {
        if (key == View) return null;
        if (!ByKey.TryGetValue(key, out var r)) return "这件事没有登记权限，先不让做";
        return role >= r.MinRole ? null : r.Refusal;
    }

    public static bool NeedsSign(string key) => ByKey.TryGetValue(key, out var r) && r.Sign;

    public static bool NeedsReason(string key) => ByKey.TryGetValue(key, out var r) && r.Reason;

    private static string Cell(Rule r, UserRole role)
        => role < r.MinRole ? "no" : r.Sign ? "sign" : r.Where == "any" ? "yes" : "field";

    public static PermissionMatrixDto Matrix() => new(
        Rules.Select(r => new PermissionRowDto(r.Key, r.Group, r.Action,
            Enum.GetValues<UserRole>().ToDictionary(role => role, role => Cell(r, role)), r.Where, r.Sign, r.Reason)).ToList(),
        Enum.GetValues<UserRole>().ToDictionary(r => r, RoleName));

    /// <summary>这个角色能做的事：Key → "yes" / "field" / "sign"。</summary>
    public static IReadOnlyDictionary<string, string> For(UserRole role)
        => Rules.Where(r => role >= r.MinRole).ToDictionary(r => r.Key, r => Cell(r, role));
}
