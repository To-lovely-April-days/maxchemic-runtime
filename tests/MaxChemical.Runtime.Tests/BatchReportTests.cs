using ClosedXML.Excel;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.History;

namespace MaxChemical.Runtime.Tests;

/// <summary>批量导出：一次一行；参数、结果一列一个（同名参数分开）；校验码跟内容走。</summary>
public class BatchReportTests
{
    private static ExperimentDto Run(string id, int day, IReadOnlyDictionary<string, string> p, IReadOnlyList<ExperimentResultDto>? results) =>
        new(id, "升温后连续反应", "p", "升温后连续反应", "v1", "Completed", true, new DateTimeOffset(2026, 12, day, 8, 0, 0, TimeSpan.FromHours(8)),
            new DateTimeOffset(2026, 12, day, 9, 0, 0, TimeSpan.FromHours(8)), 3600, 10, 10, "按结束节点正常结束", null, "张伟", "现场工作站", p, false, results);

    [Fact]
    public void One_row_per_run_with_params_and_results()
    {
        var at = new DateTimeOffset(2026, 12, 10, 12, 0, 0, TimeSpan.FromHours(8));
        var runs = new[]
        {
            Run("r1", 1, new Dictionary<string, string> { ["n1.TargetFlow"] = "1.6", ["n3.TargetTemperature"] = "280" },
                new[] { new ExperimentResultDto("收率", 82.3, "%", "手填", "王磊", at) }),
            Run("r2", 2, new Dictionary<string, string> { ["n1.TargetFlow"] = "2.0", ["n9.TargetFlow"] = "0.5" },
                new[] { new ExperimentResultDto("收率", 85, "%", null, "王磊", at), new ExperimentResultDto("纯度", 98.1, "%", null, "王磊", at) }),
        };
        var fp = ExperimentReport.BatchFingerprint(runs, "管理员", at, null);
        var bytes = ExperimentReport.BatchExcel(runs, "管理员", at, fp, null);
        using var wb = new XLWorkbook(new MemoryStream(bytes));
        var ws = wb.Worksheet("汇总");
        var head = ws.Row(1).CellsUsed().Select(c => c.GetString()).ToList();
        Assert.Contains("参数 · TargetTemperature", head);
        Assert.Contains("参数 · n1.TargetFlow", head);      // 两步都有 TargetFlow：用完整的键分开
        Assert.Contains("参数 · n9.TargetFlow", head);
        Assert.Contains("收率 (%)", head);
        Assert.Contains("纯度 (%)", head);
        int Col(string h) => head.IndexOf(h) + 1;
        Assert.Equal("r1", ws.Cell(2, 1).GetString());
        Assert.Equal(1.6, ws.Cell(2, Col("参数 · n1.TargetFlow")).GetDouble());
        Assert.Equal(82.3, ws.Cell(2, Col("收率 (%)")).GetDouble());
        Assert.True(ws.Cell(2, Col("纯度 (%)")).IsEmpty());
        Assert.Equal(98.1, ws.Cell(3, Col("纯度 (%)")).GetDouble());
        Assert.Contains(fp, wb.Worksheet("说明").CellsUsed().Select(c => c.GetString()));

        // 「007」「NaN」照原样写成字；单位不同的结果分两列
        var odd = new[]
        {
            Run("r3", 3, new Dictionary<string, string> { ["n1.Code"] = "007", ["n1.X"] = "NaN" }, new[] { new ExperimentResultDto("收率", 5, "mg", null, "王磊", at) }),
            Run("r4", 4, new Dictionary<string, string>(), new[] { new ExperimentResultDto("收率", 80, "%", null, "王磊", at) }),
        };
        using var wb2 = new XLWorkbook(new MemoryStream(ExperimentReport.BatchExcel(odd, "管理员", at, "x", null)));
        var ws2 = wb2.Worksheet("汇总");
        var head2 = ws2.Row(1).CellsUsed().Select(c => c.GetString()).ToList();
        Assert.Equal("007", ws2.Cell(2, head2.IndexOf("参数 · Code") + 1).GetString());
        Assert.Equal("NaN", ws2.Cell(2, head2.IndexOf("参数 · X") + 1).GetString());
        Assert.Contains("收率 (mg)", head2);
        Assert.Contains("收率 (%)", head2);
        Assert.True(ws2.Cell(3, head2.IndexOf("收率 (mg)") + 1).IsEmpty());

        // 内容变了校验码就变
        Assert.NotEqual(fp, ExperimentReport.BatchFingerprint(runs.Take(1).ToList(), "管理员", at, null));
    }
}
