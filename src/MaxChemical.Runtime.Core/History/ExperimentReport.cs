using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using ClosedXML.Excel;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Audit;

namespace MaxChemical.Runtime.Core.History;

/// <summary>
/// 实验报告（架构 4.7「Excel 导出放在 Runtime 里」）。数字都取自运行记录，不能手改。
/// 校验码 = 报告内容（运行记录 + 选的内容 + 导出人和时间）算 SHA-256 取前 12 位，导出时记进审计。
/// 拿到一份报告，到审计里查这个校验码，就知道是不是 Runtime 导出过的、谁在什么时候导出的。
/// 报告本身不另存，所以不能从校验码反推内容；Excel 的原始数据页不算在校验码里。
/// </summary>
public static class ExperimentReport
{
    public const int CurvePoints = 600;

    /// <summary>报告内容的校验码：「7F3A-91C2-E04B」。</summary>
    public static string Fingerprint(ReportDto report)
    {
        var json = JsonSerializer.Serialize(report with { Fingerprint = "" }, HistoryStore.Json);
        var hex = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(json)))[..12];
        return $"{hex[..4]}-{hex[4..8]}-{hex[8..12]}";
    }

    public static string StateText(string state) => state switch
    {
        nameof(FlowRunState.Completed) => "做完了",
        nameof(FlowRunState.Stopped) => "被停止",
        nameof(FlowRunState.Error) => "出错停了",
        nameof(FlowRunState.Paused) or nameof(FlowRunState.Pausing) => "暂停中",
        nameof(FlowRunState.Recovering) => "等人决定怎么续跑",
        "Interrupted" => "中途断了（Runtime 退出时还在跑）",
        "Unknown" => "没有结束记录",
        _ => "在跑",
    };

    public static string StatusText(NodeRunStatus s) => s switch
    {
        NodeRunStatus.Running => "在做",
        NodeRunStatus.Succeeded => "做完了",
        NodeRunStatus.Failed => "出错",
        NodeRunStatus.Skipped => "跳过了",
        NodeRunStatus.Retrying => "出错，重试",
        NodeRunStatus.Cancelled => "被打断",
        _ => s.ToString(),
    };

    public static string Duration(double? seconds)
    {
        if (seconds is not { } s) return "—";
        if (s < 60) return $"{s:0.#} s";
        var m = (int)Math.Round(s / 60);
        return m >= 60 ? $"{m / 60} h {m % 60} min" : $"{m} min";
    }

    private static string Time(DateTimeOffset? t) => t is { } v ? v.ToLocalTime().ToString("yyyy-MM-dd HH:mm:ss", CultureInfo.InvariantCulture) : "—";

    /// <summary>Excel 报告。rawData：每一路读数全部的点（不抽稀），只有 Excel 有。</summary>
    public static byte[] Excel(ReportDto report, IReadOnlyList<TagHistoryDto> rawData)
    {
        var d = report.Detail;
        var e = d.Experiment;
        var o = report.Options;
        using var wb = new XLWorkbook();
        wb.Properties.Title = $"实验报告 · {e.FlowName} · {e.RunId}";
        wb.Properties.Author = report.GeneratedBy;

        void Header(IXLWorksheet ws)
        {
            ws.PageSetup.Header.Center.AddText(string.IsNullOrWhiteSpace(o.Watermark) ? $"{e.FlowName} · {e.RunId}" : o.Watermark!);
            ws.PageSetup.Footer.Right.AddText("校验码 " + report.Fingerprint);
        }

        IXLWorksheet Table(string name, string[] head, IEnumerable<object?[]> rows)
        {
            var ws = wb.Worksheets.Add(name);
            Header(ws);
            for (int c = 0; c < head.Length; c++) ws.Cell(1, c + 1).Value = head[c];
            ws.Row(1).Style.Font.Bold = true;
            int r = 2;
            foreach (var row in rows)
            {
                for (int c = 0; c < row.Length; c++) ws.Cell(r, c + 1).Value = XLCellValue.FromObject(row[c]);
                r++;
            }
            ws.SheetView.FreezeRows(1);
            ws.Columns().AdjustToContents(1, Math.Min(r, 200), 8, 60);
            return ws;
        }

        // 概要（总是有：校验码、导出人都在这里）
        var summary = new List<object?[]>
        {
            new object?[] { "流程", e.FlowName },
            new object?[] { "运行编号", e.RunId },
            new object?[] { "项目", e.ProjectName ?? "—" },
            new object?[] { "流程版本", e.FlowVersion ?? "—" },
            new object?[] { "结果", StateText(e.State) },
            new object?[] { "说明", e.Message ?? "—" },
            new object?[] { "出错", e.Error ?? "—" },
            new object?[] { "开始", Time(e.StartedAt) },
            new object?[] { "结束", Time(e.EndedAt) },
            new object?[] { "用时", Duration(e.DurationSeconds) },
            new object?[] { "做了几步", $"{e.CompletedNodes} / {e.TotalNodes}" },
            new object?[] { "谁开始的", e.StartedBy ?? "—" },
            new object?[] { "在哪", e.Terminal ?? "—" },
            new object?[] { "模式", e.Simulation ? "模拟设备" : "真实设备" },
            new object?[] { "用到的设备", string.Join("、", d.Devices.Select(x => x.DeviceName ?? x.DeviceId)) },
            new object?[] { "", "" },
            new object?[] { "导出人", report.GeneratedBy },
            new object?[] { "导出时间", Time(report.GeneratedAt) },
            new object?[] { "校验码", report.Fingerprint },
            new object?[] { "说明", "报告里的数字直接取自运行记录。校验码对报告内容算出（原始数据页不算在内），导出这件事连同校验码记在审计里，可以到审计里核对。" },
        };
        if (!string.IsNullOrWhiteSpace(o.Watermark)) summary.Insert(0, new object?[] { o.Watermark, "" });
        if (e.Results is { Count: > 0 } results)
        {
            summary.Add(new object?[] { "", "" });
            foreach (var r in results)
                summary.Add(new object?[] { "结果 · " + r.Name, $"{r.Value.ToString("0.###", System.Globalization.CultureInfo.InvariantCulture)}{(r.Unit != null ? " " + r.Unit : "")}（{r.Source ?? "手填"} · {r.FilledBy} {Time(r.FilledAt)} 填）" });
        }
        if (d.Notes.Count > 0)
        {
            summary.Add(new object?[] { "", "" });
            foreach (var n in d.Notes) summary.Add(new object?[] { "备注", $"{Time(n.At)} {n.Author}：{n.Text}" });
        }
        // 只列这次记了读数的那几路上的
        if (e.Limits?.Where(l => d.Series.Any(s => s.Tag == l.Tag)).ToList() is { Count: > 0 } limits)
        {
            summary.Add(new object?[] { "", "" });
            var names = d.Series.ToDictionary(s => s.Tag, s => $"{s.DeviceName ?? s.DeviceId} {s.Name}{(s.Unit != null ? $"（{s.Unit}）" : "")}");
            foreach (var l in limits)
                summary.Add(new object?[] { "报警限值", $"{names.GetValueOrDefault(l.Tag, l.Tag)} {(l.Direction == "Low" ? "下限" : "上限")} {l.Limit.ToString("0.###", System.Globalization.CultureInfo.InvariantCulture)}（{(l.Priority == AlarmPriority.Critical ? "严重" : l.Priority == AlarmPriority.Warning ? "警告" : "提示")} · 开始时的设置）" });
        }
        if (e.Pauses is { Count: > 0 } pauses)
        {
            summary.Add(new object?[] { "", "" });
            foreach (var p in pauses)
                summary.Add(new object?[] { "暂停", $"{Time(p.From)} – {(p.To is { } to ? Time(to) : "没接着跑")}" +
                    $"（{(p.Manual ? p.By ?? "有人" : "出错自动停下")}{(string.IsNullOrWhiteSpace(p.Reason) ? "" : "：" + p.Reason)}）" });
        }
        if (d.Signatures is { Count: > 0 } signs)
        {
            summary.Add(new object?[] { "", "" });
            foreach (var s in signs.OrderBy(x => x.Meaning))
                summary.Add(new object?[] { s.Meaning == SignatureMeaning.Review ? "审核" : "执行", $"{s.Name} · {Time(s.At)} 签名" });
        }
        Table("概要", new[] { "这次运行", "" }, summary);

        if (o.Parameters)
            Table("参数", new[] { "参数", "值" }, e.ParameterOverrides.Count == 0
                ? new[] { new object?[] { "这次没有覆盖参数", "按流程里写的" } }
                : e.ParameterOverrides.OrderBy(p => p.Key, StringComparer.Ordinal).Select(p => new object?[] { p.Key, p.Value }));

        if (o.Steps)
            Table("步骤", new[] { "序号", "开始", "结束", "用时 (s)", "步骤", "类型", "设备", "命令", "结果", "第几次", "出错", "设置的参数", "输出" },
                d.Nodes.Select(n => new object?[]
                {
                    n.Seq, Time(n.StartedAt), Time(n.EndedAt), n.DurationMs is { } ms ? Math.Round(ms / 1000, 3) : null, n.DisplayName, n.NodeType,
                    n.DeviceName ?? n.DeviceId, n.CommandName, StatusText(n.Status), n.Attempt, n.Error,
                    n.Inputs is { Count: > 0 } i ? string.Join("；", i.Select(p => $"{p.Key}={p.Value}")) : null,
                    n.Outputs is { Count: > 0 } op ? string.Join("；", op.Select(p => $"{p.Key}={p.Value}")) : null,
                }));

        if (o.Steps && d.Variables.Count > 0)
            Table("变量", new[] { "时间", "变量", "值", "类型", "哪一步" },
                d.Variables.Select(v => new object?[] { Time(v.At), v.Name, v.Value, v.Type, v.NodeId }));

        if (o.Curves && report.Curves.Count > 0)
        {
            // 选的几路读数并排：同一时刻采的放一行（运行期间每路按 2–5 s 一笔，抽稀到最多 600 点）
            var times = report.Curves.SelectMany(c => c.Points.Select(p => p.T)).Distinct().OrderBy(t => t).ToList();
            var maps = report.Curves.Select(c => c.Points.GroupBy(p => p.T).ToDictionary(g => g.Key, g => g.First().V)).ToList();
            var head = new[] { "时间" }.Concat(report.Curves.Select(c => SeriesLabel(d, c.Tag) + (string.IsNullOrEmpty(c.Unit) ? "" : $" ({c.Unit})"))).ToArray();
            Table("曲线", head, times.Select(t => new object?[] { Time(t) }.Concat(maps.Select(m => m.TryGetValue(t, out var v) ? (object?)v : null)).ToArray()));
        }

        if (o.Alarms)
            Table("报警", new[] { "报出来", "恢复", "确认", "谁确认的", "级别", "报警", "设备", "值", "限值", "单位", "当时" },
                d.Alarms.Count == 0
                    ? new[] { new object?[] { "这次没有报警" } }
                    : d.Alarms.Select(a => new object?[]
                    {
                        Time(a.RaisedAt), Time(a.ReturnedAt), Time(a.AckedAt), a.AckedBy, a.Priority switch { AlarmPriority.Critical => "严重", AlarmPriority.Warning => "警告", _ => "提示" },
                        a.Title, a.DeviceName, a.Value, a.Limit, a.Unit, a.Context,
                    }));

        if (o.Operations || o.Audit)
            Table(o.Audit ? "操作和审计" : "操作记录", o.Audit
                    ? new[] { "时间", "谁", "在哪", "做了什么", "对什么", "原因", "改了什么", "签名", "结果", "指纹" }
                    : new[] { "时间", "谁", "在哪", "做了什么", "对什么", "原因", "改了什么", "签名", "结果" },
                report.Operations.Select(a =>
                {
                    var row = new List<object?>
                    {
                        Time(a.At), a.User.Name, a.Terminal, a.Action, a.Target, a.Reason, a.Change,
                        a.Signature is { } s ? $"{s.Signer} · {AuditLog.MeaningText(s.Meaning)}" : null, a.Result,
                    };
                    if (o.Audit) row.Add(a.Hash);
                    return row.ToArray();
                }));

        if (o.RawData)
            Table("原始数据", new[] { "时间", "设备", "读数", "值", "单位" },
                rawData.SelectMany(c => c.Points.Select(p => new object?[]
                {
                    Time(p.T), DeviceOf(d, c.Tag), SeriesLabel(d, c.Tag), p.V, c.Unit,
                })).OrderBy(r => (string)r[0]!, StringComparer.Ordinal));

        using var ms = new MemoryStream();
        wb.SaveAs(ms);
        return ms.ToArray();
    }

    public static string SeriesLabel(ExperimentDetailDto d, string tag) =>
        d.Series.FirstOrDefault(s => s.Tag == tag) is { } s ? $"{s.DeviceName ?? s.DeviceId} {s.Name}" : tag;

    private static string DeviceOf(ExperimentDetailDto d, string tag) =>
        d.Series.FirstOrDefault(s => s.Tag == tag) is { } s ? s.DeviceName ?? s.DeviceId : "";

    public const int MaxBatch = 200;

    private static readonly System.Text.RegularExpressions.Regex PlainNumber = new(@"^-?(0|[1-9]\d{0,14})(\.\d{1,12})?$");

    /// <summary>批量导出的校验码：选的几次运行（概要、参数、结果）+ 导出人、时间、水印。</summary>
    public static string BatchFingerprint(IReadOnlyList<ExperimentDto> runs, string by, DateTimeOffset at, string? watermark)
    {
        // 和表里看到的一样：时间到秒、参数按名字排好（字典的先后不影响）
        var canon = runs.Select(r => r with { ParameterOverrides = new SortedDictionary<string, string>(r.ParameterOverrides.ToDictionary(kv => kv.Key, kv => kv.Value), StringComparer.Ordinal) }).ToList();
        var json = JsonSerializer.Serialize(new { runs = canon, by, at = Time(at), watermark }, HistoryStore.Json);
        var hex = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(json)))[..12];
        return $"{hex[..4]}-{hex[4..8]}-{hex[8..12]}";
    }

    /// <summary>参数覆盖的键「节点ID.参数名」→ 列名「参数名」；两个节点同名的参数要分开时用完整的键。</summary>
    private static Dictionary<string, string> ParamHeaders(IEnumerable<string> keys)
    {
        var list = keys.Distinct(StringComparer.Ordinal).OrderBy(k => k, StringComparer.Ordinal).ToList();
        string Short(string k) { var i = k.LastIndexOf('.'); return i > 0 ? k[(i + 1)..] : k; }
        var dup = list.GroupBy(Short).Where(g => g.Count() > 1).Select(g => g.Key).ToHashSet();
        return list.ToDictionary(k => k, k => dup.Contains(Short(k)) ? k : Short(k));
    }

    /// <summary>
    /// 批量导出的 Excel：「汇总」一次一行（运行编号、流程、开始结束、用时、结果、参数一列一个、填的结果一列一个、说明）；
    /// 「说明」页写导出人、时间、校验码。数字都取自运行记录。
    /// </summary>
    public static byte[] BatchExcel(IReadOnlyList<ExperimentDto> runs, string by, DateTimeOffset at, string fingerprint, string? watermark)
    {
        using var wb = new XLWorkbook();
        wb.Properties.Title = $"实验汇总 · {runs.Count} 次";
        wb.Properties.Author = by;
        var paramCols = ParamHeaders(runs.SelectMany(r => r.ParameterOverrides.Keys));
        if (runs.Count == 0) throw new ArgumentException("没有要导出的运行", nameof(runs));
        // 结果：名字和单位都一样才算一列（单位不同的分开，免得 mg 写到 % 那一列里）
        var resultCols = runs.SelectMany(r => r.Results ?? Array.Empty<ExperimentResultDto>())
            .GroupBy(x => (x.Name.ToLowerInvariant(), (x.Unit ?? "").Trim()))
            .Select(g => (Name: g.First().Name, Unit: g.First().Unit)).ToList();

        var ws = wb.Worksheets.Add("汇总");
        ws.PageSetup.Header.Center.AddText(string.IsNullOrWhiteSpace(watermark) ? $"实验汇总 · {runs.Count} 次" : watermark!);
        ws.PageSetup.Footer.Right.AddText("校验码 " + fingerprint);
        var head = new List<string> { "运行编号", "流程", "项目", "流程版本", "开始", "结束", "用时 (s)", "结果", "做了几步", "谁开始的", "模式" };
        head.AddRange(paramCols.Values.Select(v => "参数 · " + v));
        head.AddRange(resultCols.Select(r => r.Name + (string.IsNullOrEmpty(r.Unit) ? "" : $" ({r.Unit})")));
        head.AddRange(new[] { "说明", "出错" });
        for (var c = 0; c < head.Count; c++) ws.Cell(1, c + 1).Value = head[c];
        ws.Row(1).Style.Font.Bold = true;
        var row = 2;
        foreach (var e in runs)
        {
            var cells = new List<object?>
            {
                e.RunId, e.FlowName, e.ProjectName, e.FlowVersion, Time(e.StartedAt), Time(e.EndedAt),
                e.DurationSeconds is { } d ? Math.Round(d, 1) : null, StateText(e.State), $"{e.CompletedNodes} / {e.TotalNodes}", e.StartedBy, e.Simulation ? "模拟" : "真实",
            };
            foreach (var k in paramCols.Keys)
            {
                var v = e.ParameterOverrides.GetValueOrDefault(k);
                // 普通的小数写成数（Excel 里能直接算）；「007」「1e3」「NaN」这种照原样写成字
                cells.Add(v != null && PlainNumber.IsMatch(v.Trim()) && double.TryParse(v, NumberStyles.Float, CultureInfo.InvariantCulture, out var n) && double.IsFinite(n) ? n : v);
            }
            foreach (var r in resultCols)
                cells.Add(e.Results?.FirstOrDefault(x => string.Equals(x.Name, r.Name, StringComparison.OrdinalIgnoreCase) && (x.Unit ?? "").Trim() == (r.Unit ?? "").Trim())?.Value);
            cells.Add(e.Message);
            cells.Add(e.Error);
            for (var c = 0; c < cells.Count; c++)
                ws.Cell(row, c + 1).Value = XLCellValue.FromObject(cells[c] is string str && str.Length > 32000 ? str[..32000] + "…" : cells[c]);
            row++;
        }
        ws.SheetView.FreezeRows(1);
        ws.SheetView.FreezeColumns(2);
        ws.Columns().AdjustToContents(1, Math.Min(row, 200), 8, 50);

        var info = wb.Worksheets.Add("说明");
        var lines = new (string, string)[]
        {
            ("导出了几次", runs.Count.ToString(CultureInfo.InvariantCulture)),
            ("最早的一次", Time(runs.Min(r => r.StartedAt))),
            ("最晚的一次", Time(runs.Max(r => r.StartedAt))),
            ("导出人", by),
            ("导出时间", Time(at)),
            ("校验码", fingerprint),
            ("说明", "表里的数字直接取自运行记录（参数是那次运行实际用的覆盖值；没覆盖的按流程里写的，这里空着）。校验码对这几次运行的内容算出，导出这件事连同校验码记在审计里，可以核对。每一次的步骤、曲线、报警在单次报告里看。"),
        };
        if (!string.IsNullOrWhiteSpace(watermark)) info.Cell(1, 1).Value = watermark;
        var r0 = string.IsNullOrWhiteSpace(watermark) ? 1 : 3;
        foreach (var (k, v) in lines) { info.Cell(r0, 1).Value = k; info.Cell(r0, 2).Value = v; r0++; }
        info.Column(1).Style.Font.Bold = true;
        info.Column(1).Width = 14;
        info.Column(2).Width = 80;
        info.Column(2).Style.Alignment.WrapText = true;

        using var ms = new MemoryStream();
        wb.SaveAs(ms);
        return ms.ToArray();
    }
}
