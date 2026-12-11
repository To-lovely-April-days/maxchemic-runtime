using System.Text.Json.Serialization;

namespace MaxChemical.Contracts;

// 反应动力学和热安全（画板 Helm-KinData / KinImport / KinFit / KinSafety，docs/architecture/动力学和热安全.md）。
// 导入的是通用表格（时间、温度、热流三列，带表头）；拟合、安全参数在 Python 服务（services/doe，scipy）里算。

/// <summary>一组导入的数据。Mode：isothermal 等温（反应量热）/ scanning 升温（DSC，算分解）。热流一律存成 W/kg。</summary>
public sealed record KinDatasetDto(
    string Id,
    string Name,
    string Mode,
    double? TemperatureC,
    double? HeatingRateKMin,
    double? MassKg,
    double? ConcentrationMolKg,
    double? CpKJkgK,
    // end：取最后一段平均当水平线（等温默认：反应做完了热流回到基线）；linear：两端各取一段平均连直线（升温 DSC 默认）；none：不扣
    string Baseline,
    // 积分的段（秒，从这组第一个点算）；空 = 全部
    double? StartS,
    double? EndS,
    bool UseForFit,
    string FileName,
    // 「时间 s · 釜温 ℃ · 热流 W/kg」
    string Columns,
    int Points,
    double DurationS,
    double TempMeanC,
    double TempSpreadC,
    string ImportedBy,
    DateTimeOffset ImportedAt,
    KinSummaryDto Summary);

/// <summary>按现在的段和基线算的：积分放热、最大热流、峰温（升温的）、最后一段的热流（看做完没有）。</summary>
public sealed record KinSummaryDto([property: JsonPropertyName("qKJkg")] double QKJkg, double QMaxWkg, double QMaxAtS, double? PeakTempC, double EndHeatFlowWkg, double StartS, double EndS);

/// <summary>画图用的（最多 2000 点）。基线是段的两端两个值，中间连直线。</summary>
public sealed record KinSeriesDto(string Id, IReadOnlyList<double> TimeS, IReadOnlyList<double> TempC, IReadOnlyList<double> HeatFlowWkg,
    double BaselineStartWkg, double BaselineEndWkg, double StartS, double EndS);

/// <summary>导入前看一眼：每一列猜是什么（time / temp / heat / none）和单位，前几行，几行，猜的实验方式。</summary>
public sealed record KinColumnDto(int Index, string Header, string Guess, string Unit);
public sealed record KinPreviewDto(string FileName, string Encoding, IReadOnlyList<KinColumnDto> Columns, IReadOnlyList<IReadOnlyList<string>> Rows,
    int RowCount, string? ModeGuess, double? TempMeanC, double? HeatingRateKMin, IReadOnlyList<string> Issues);

public sealed record KinFileRequest(string FileName, string ContentBase64);
public sealed record KinColumnPick(int Column, string Unit);
public sealed record KinImportRequest(string FileName, string ContentBase64, KinColumnPick Time, KinColumnPick Temp, KinColumnPick Heat,
    string Mode, double? TemperatureC, double? HeatingRateKMin, string Name, double? MassKg,
    // 仪器把放热画成负的（吸热朝上）：导入时整列取反，放热一律是正的
    bool ExoDown = false);
public sealed record SaveKinDatasetRequest(KinDatasetDto Dataset);

// ---- 拟合 ----
public sealed record KinFitRequest(IReadOnlyList<string> DatasetIds, string Model);
public sealed record KinCiDto(double Value, double? Low, double? High);
public sealed record KinCurvePointDto(double T, double AlphaExp, double AlphaFit, double QExp, double QFit);
public sealed record KinDatasetFitDto(string DatasetId, string Name, double TemperatureC, [property: JsonPropertyName("qKJkg")] double QKJkg, double QMeasKJkg, double? DHrKJmol, double K, double R2,
    IReadOnlyList<KinCurvePointDto> Curve);
public sealed record KinFriedmanDto(double Alpha, double EaKJmol);
public sealed record KinModelCheckDto(string Model, double R2);
/// <summary>Model：zero / nth / first。A 按转化率算（1/s）；DHr 是负的（放热）。</summary>
public sealed record KinFitDto(string Model, KinCiDto N, KinCiDto EaKJmol, KinCiDto LnA, KinCiDto? DHrKJmol, double R2, double R2Alpha, double RmsWkg, int Points,
    IReadOnlyList<KinDatasetFitDto> Datasets, IReadOnlyList<KinFriedmanDto> Friedman, double? FriedmanEaKJmol, IReadOnlyList<KinModelCheckDto> Others,
    IReadOnlyList<string> Notes, DateTimeOffset At, string By, double MeanQKJkg);

// ---- 安全参数 ----
/// <summary>Mode：batch 一次加完 / semibatch 滴加。QKJkg 空 = 用拟合的平均总放热。</summary>
public sealed record KinSafetyInputDto(double TpC, double CpKJkgK, string Mode, double DoseMin, double? MttC, bool UseFit,
    IReadOnlyList<string> DecompositionIds, [property: JsonPropertyName("qKJkg")] double? QKJkg);
public sealed record KinPointDto(double X, double Y);
public sealed record KinDecompositionDto(double EaKJmol, double LnA, double QdKJkg, IReadOnlyList<KinPointDto> Peaks, double? R2);
public sealed record KinScenarioDto(double DoseMin, double XMax, double MtsrC, int? Stoessel);
public sealed record KinSafetyDto(KinSafetyInputDto Input, [property: JsonPropertyName("qKJkg")] double QKJkg, double DTadK, double XMax, double TAtMaxMin, double MtsrC,
    IReadOnlyList<KinPointDto> Accumulation, KinDecompositionDto? Decomposition, double? Td24C, double? TmrAtMtsrH, int? Stoessel,
    IReadOnlyList<string> Why, KinScenarioDto? Alternative, DateTimeOffset At, string By, DateTimeOffset? FitAt);

/// <summary>整页：几组数据、上次拟合、上次算的安全参数、上次填的工艺条件。</summary>
public sealed record KineticsDto(IReadOnlyList<KinDatasetDto> Datasets, KinFitDto? Fit, KinSafetyDto? Safety, KinSafetyInputDto? SafetyInput,
    // 拟合以后用到的数据改过、删过：拟合结果还在，但要重新拟合
    bool FitStale = false);

/// <summary>
/// 报告（界面排版、用浏览器打印成 PDF，和实验报告一样）：这次拟合用到的数据、拟合结果、安全参数。
/// Fingerprint 是内容的校验码（「7F3A-91C2-E04B」），导出这件事连同校验码记在审计里。
/// </summary>
public sealed record KinReportRequest(string? Title, string? Note);
public sealed record KinReportDto(string Title, string? Note, IReadOnlyList<KinDatasetDto> Datasets, KinFitDto? Fit, KinSafetyDto? Safety, bool FitStale,
    string GeneratedBy, DateTimeOffset GeneratedAt, string Station, string Fingerprint);
