using System.Globalization;
using System.Text;
using MaxChemical.Contracts;

namespace MaxChemical.Runtime.Core.History;

/// <summary>
/// 数据页导出 CSV（Excel 直接能打开：UTF-8 带 BOM）。点都是记下的原样，不抽稀。
/// 一次运行：每行一个时刻，每个字段一列（这一刻没记这个字段就空着）。
/// 几次运行：每行一个点，带「开始后多少秒」，按这个就能对齐着画。
/// </summary>
public static class DataExport
{
    public const string VarPrefix = "var:";

    /// <summary>一次最多导出多少个点（几次运行、几个字段加起来）。再多就让人缩短时间段或少选几个字段，免得把 Runtime 的内存吃满。</summary>
    public const int MaxPoints = 500_000;

    /// <summary>一次运行里一个字段的全部点。</summary>
    public sealed record Field(string Key, string Label, string? Unit, IReadOnlyList<(DateTimeOffset T, string Value)> Points);

    public sealed record Run(ExperimentDto Experiment, IReadOnlyList<Field> Fields);

    public static string Label(ExperimentDetailDto d, string key)
    {
        if (key.StartsWith(VarPrefix, StringComparison.Ordinal)) return "变量 " + key[VarPrefix.Length..];
        return ExperimentReport.SeriesLabel(d, key);
    }

    /// <summary>流程变量的变化（只要能当数用的：数字、真假）。</summary>
    public static IReadOnlyList<(DateTimeOffset T, string Value)> VariablePoints(ExperimentDetailDto d, string name, DateTimeOffset? from, DateTimeOffset? to) =>
        d.Variables.Where(v => v.Name == name && (from == null || v.At >= from) && (to == null || v.At <= to))
            .Select(v => (v.At, Numeric(v.Value)))
            .Where(p => p.Item2 != null)
            .Select(p => (p.At, p.Item2!))
            .ToList();

    private static string? Numeric(string? v)
    {
        if (v == null) return null;
        if (double.TryParse(v, NumberStyles.Float, CultureInfo.InvariantCulture, out var d) && double.IsFinite(d)) return d.ToString("R", CultureInfo.InvariantCulture);
        if (bool.TryParse(v, out var b)) return b ? "1" : "0";
        return null;
    }

    /// <summary>
    /// 读数写成字：设备给的多是单精度数（24.9 存下来是 24.899999618530273），能按单精度原样还原的就按单精度写最短的样子。
    /// </summary>
    public static string Num(double v)
    {
        var f = (float)v;
        return float.IsFinite(f) && (double)f == v ? f.ToString("R", CultureInfo.InvariantCulture) : v.ToString("R", CultureInfo.InvariantCulture);
    }

    public static byte[] Csv(IReadOnlyList<Run> runs)
    {
        var sb = new StringBuilder("\uFEFF");   // BOM：Excel 按 UTF-8 打开
        if (runs.Count == 1)
        {
            var r = runs[0];
            var start = r.Experiment.StartedAt;
            Line(sb, new[] { "时间", "开始后 (s)" }.Concat(r.Fields.Select(Head)));
            var maps = r.Fields.Select(f => f.Points.GroupBy(p => p.T).ToDictionary(g => g.Key, g => g.Last().Value)).ToList();
            foreach (var t in r.Fields.SelectMany(f => f.Points.Select(p => p.T)).Distinct().OrderBy(t => t))
                Line(sb, new[] { Time(t), Secs(t - start) }.Concat(maps.Select(m => m.TryGetValue(t, out var v) ? v : "")));
        }
        else
        {
            Line(sb, new[] { "运行", "流程", "开始", "字段", "单位", "时间", "开始后 (s)", "值" });
            foreach (var r in runs)
            {
                var e = r.Experiment;
                foreach (var f in r.Fields)
                    foreach (var p in f.Points)
                        Line(sb, new[] { e.RunId, e.FlowName, Time(e.StartedAt), f.Label, f.Unit ?? "", Time(p.T), Secs(p.T - e.StartedAt), p.Value });
            }
        }
        return Encoding.UTF8.GetBytes(sb.ToString());
    }

    private static string Head(Field f) => string.IsNullOrEmpty(f.Unit) ? f.Label : $"{f.Label} ({f.Unit})";

    private static string Time(DateTimeOffset t) => t.ToLocalTime().ToString("yyyy-MM-dd HH:mm:ss.fff", CultureInfo.InvariantCulture);

    private static string Secs(TimeSpan s) => s.TotalSeconds.ToString("0.###", CultureInfo.InvariantCulture);

    private static void Line(StringBuilder sb, IEnumerable<string> cells)
    {
        sb.Append(string.Join(",", cells.Select(Cell)));
        sb.Append("\r\n");
    }

    // 有逗号、引号、换行的加引号；= + - @ 开头的前面加 '，免得 Excel 当公式（数字除外）
    private static string Cell(string v)
    {
        if (v.Length > 0 && "=+-@\t\r".Contains(v[0]) && !double.TryParse(v, NumberStyles.Float, CultureInfo.InvariantCulture, out _)) v = "'" + v;
        return v.IndexOfAny(new[] { ',', '"', '\r', '\n' }) >= 0 ? "\"" + v.Replace("\"", "\"\"") + "\"" : v;
    }
}
