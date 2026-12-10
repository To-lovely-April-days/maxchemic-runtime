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
}
