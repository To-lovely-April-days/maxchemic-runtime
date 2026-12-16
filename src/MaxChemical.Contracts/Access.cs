namespace MaxChemical.Contracts;

// 门禁（人脸门禁一体机）：把人、卡、人脸下发到门禁，收进出记录。
// 人以平台账号为准（门禁上的人员编号 = 工号）；门禁这边只多存卡号、人脸、有效期、让不让开门。
// 设备的接口密码、人脸照片加密存，接口不往外给。

/// <summary>一台门禁。State：Online 连着（在收记录）/ Offline 没连上（StateText 写为什么）/ Off 关着。</summary>
public sealed record AccessDeviceDto(
    string Id,
    string Name,
    string Host,
    int Port,
    string UserName,
    bool PasswordSet,
    // 模拟门禁：没有硬件时用，人、卡、人脸都只记在内存里
    bool Simulated,
    bool Enabled,
    string State,
    string? StateText,
    DateTimeOffset? LastRecordAt,
    string? Model,
    string? Serial,
    string? UpdatedBy,
    DateTimeOffset? UpdatedAt);

/// <param name="Id">null 是新加。</param>
/// <param name="Password">null 不改；新加真门禁时必填。</param>
public sealed record SaveAccessDeviceRequest(string? Id, string Name, string? Host, int? Port, string? UserName, string? Password, bool Simulated, bool Enabled = true);

public sealed record AccessTestResultDto(bool Ok, string Text, string? Model, string? Serial, string? Version);

/// <summary>一个人在一台门禁上的同步情况。State：Synced 已同步 / Pending 待同步 / Failed 失败（Error 写原因）。</summary>
public sealed record AccessSyncDto(string DeviceId, string DeviceName, string State, string? Error, DateTimeOffset? At);

public sealed record AccessPersonDto(
    // 账号 ID
    string UserId,
    // 门禁上的人员编号 = 工号
    string EmployeeNo,
    string Name,
    IReadOnlyList<string> Cards,
    bool HasFace,
    DateTimeOffset? FaceAt,
    string? FaceBy,
    DateTimeOffset? ValidFrom,
    DateTimeOffset? ValidTo,
    // 管理员勾的「允许开门」
    bool Allowed,
    // 现在门禁上该不该有这个人（允许开门 + 账号没停用 + 有卡或人脸）
    bool OnDevice,
    // OnDevice=false 时为什么
    string? WhyNot,
    IReadOnlyList<AccessSyncDto> Sync);

public sealed record SaveAccessPersonRequest(IReadOnlyList<string>? Cards, DateTimeOffset? ValidFrom, DateTimeOffset? ValidTo, bool Allowed);

/// <param name="Photo">JPEG 的 base64（界面先压到 100 KB 以内）。</param>
/// <param name="Consent">本人已经书面同意录入人脸；不勾不收。</param>
public sealed record SaveAccessFaceRequest(string? Photo, bool Consent);

/// <summary>读卡：在门禁上刷到的卡号；UsedBy 是这张卡现在绑着谁（没绑是 null）。</summary>
public sealed record AccessCardReadDto(string CardNo, string? UsedBy);

/// <summary>一条进出记录。Method：卡 / 人脸 / 密码 / 二维码 / 远程 / 出门按钮……；Granted：开没开门。</summary>
public sealed record AccessRecordDto(
    string Id,
    string DeviceId,
    string DeviceName,
    // 工号（门禁上的人员编号）；门禁不认识的卡是 null
    string? EmployeeNo,
    string? Name,
    string? CardNo,
    string Method,
    bool Granted,
    string? Error,
    int Door,
    // 门禁上的时间
    DateTimeOffset At,
    DateTimeOffset ReceivedAt);

/// <summary>全量同步的结果：以平台为准，下发了几个人、从门禁上删了几个平台没有的、几个没成。</summary>
public sealed record AccessFullSyncDto(int Pushed, int Removed, int Failed, string? Note);

public sealed record AccessSwipeRequest(string? CardNo, string? EmployeeNo);
