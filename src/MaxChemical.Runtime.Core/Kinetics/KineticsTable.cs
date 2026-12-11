using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using ClosedXML.Excel;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Doe;
using MaxChemical.Runtime.Core.Flows;

namespace MaxChemical.Runtime.Core.Kinetics;

/// <summary>
/// 通用表格（画板 Helm-KinImport）：一行一个时间点，第一行是表头，至少要时间、温度、热流三列。csv / tsv / txt（逗号、Tab、分号都认）和 xlsx（第一张表）。
/// 按表头猜每一列是什么、单位是什么；导入时按用户选的列和单位换成 秒 / ℃ / W/kg。
/// </summary>
public static class KineticsTable
{
    public const int MaxRows = 200_000;
    // 网页传过来是 base64（大三分之一），Runtime 收的请求最大约 28 MB
    public const int MaxBytes = 20 * 1024 * 1024;

    public static readonly string[] TimeUnits = { "s", "min", "h" };
    public static readonly string[] TempUnits = { "℃", "K" };
    // mW、W 是整个样品的：要样品质量换成每千克
    public static readonly string[] HeatUnits = { "W/kg", "W/g", "mW/g", "mW/mg", "mW", "W" };

    public sealed record Table(string Encoding, List<string> Header, List<List<string>> Rows);

    public static Table Read(string fileName, byte[] bytes)
    {
        if (bytes.Length == 0) throw FlowRuntimeException.BadRequest("文件是空的");
        if (bytes.Length > MaxBytes) throw FlowRuntimeException.BadRequest($"文件太大（{bytes.Length / 1024 / 1024} MB），最大 {MaxBytes / 1024 / 1024} MB");
        var isXlsx = fileName.EndsWith(".xlsx", StringComparison.OrdinalIgnoreCase) || (bytes.Length > 4 && bytes[0] == 0x50 && bytes[1] == 0x4B);
        List<List<string>> rows;
        string enc;
        if (isXlsx)
        {
            try
            {
                using var wb = new XLWorkbook(new MemoryStream(bytes));
                var ws = wb.Worksheets.First();
                var used = ws.RangeUsed();
                rows = new List<List<string>>();
                if (used != null)
                    foreach (var r in used.RowsUsed().Take(MaxRows + 1))
                        rows.Add(r.Cells(1, used.ColumnCount()).Select(c => c.DataType == XLDataType.Number
                            ? c.GetDouble().ToString("R", CultureInfo.InvariantCulture) : c.GetString()).ToList());
            }
            catch (Exception ex) when (ex is not FlowRuntimeException)
            {
                throw FlowRuntimeException.BadRequest("Excel 文件读不出来：" + ex.Message);
            }
            enc = "xlsx";
        }
        else
        {
            var (text, e) = ResultFileReader.Decode(bytes);
            enc = e;
            var lines = text.Replace("\r\n", "\n").Replace('\r', '\n').Split('\n');
            var sample = lines.Take(60).ToList();
            var sep = new[] { '\t', ';', ',' }.Select((c, k) => (c, k, n: sample.Sum(l => l.Count(x => x == c)))).OrderByDescending(x => x.n).ThenBy(x => x.k).First().c;
            rows = lines.Take(MaxRows + 20).Select(l => l.Split(sep).Select(c => c.Trim().Trim('"')).ToList()).ToList();
            // 分号、Tab 分隔的文件常拿逗号当小数点
            if (sep is ';' or '\t') rows = rows.Select(r => r.Select(c => Regex.IsMatch(c, @"^[-+]?\d+,\d+([eE][-+]?\d+)?$") ? c.Replace(',', '.') : c).ToList()).ToList();
        }
        // 表头：第一行下面紧跟一行全是数的那一行
        for (var i = 0; i + 1 < Math.Min(rows.Count, 40); i++)
        {
            var h = rows[i];
            if (h.Count(c => c.Length > 0) < 3) continue;
            var next = rows[i + 1];
            if (next.Count(c => Num(c) != null) >= 3 && h.Count(c => c.Length > 0 && Num(c) == null) >= 2)
                return new Table(enc, h, rows.Skip(i + 1).Where(r => r.Any(c => c.Length > 0)).Take(MaxRows).ToList());
        }
        throw FlowRuntimeException.BadRequest("没找到表头：第一行要写每一列是什么（时间、温度、热流），下面一行一个时间点");
    }

    public static double? Num(string s) =>
        double.TryParse(s.Trim(), NumberStyles.Float, CultureInfo.InvariantCulture, out var v) && double.IsFinite(v) ? v : null;

    private static string Key(string s) => Regex.Replace(s.Trim().ToLowerInvariant(), @"[\s_\-:：]", "");

    /// <summary>
    /// 按表头猜：time / temp / heat / none，和单位。先看单位（括号里的，或者「_s」「_C」「_Wkg」这种后缀），再看名字。
    /// 「T」单独一个看单位：℃ / K 是温度，s / min / h 是时间。
    /// </summary>
    public static (string Guess, string Unit) Guess(string header)
    {
        var k = Key(header).Replace("°", "").Replace("·", "");
        var m = Regex.Match(k, @"[\(\[（【](.*?)[\)\]）】]");
        var unit = m.Success ? m.Groups[1].Value : "";
        var name = Regex.Replace(k, @"[\(\[（【].*?[\)\]）】]", "");
        if (unit.Length == 0)
        {
            // 后缀：time_s → s、Tr_C → c、q_Wkg → wkg
            var suf = Regex.Match(header.Trim().ToLowerInvariant(), @"[_\s]([a-z/℃°]+)$");
            if (suf.Success) { unit = suf.Groups[1].Value.Replace("°", ""); name = Key(header[..suf.Index]); }
        }
        string HeatUnit(string u) => u switch
        {
            _ when u.Contains("mw/mg") || u == "mwmg" => "mW/mg",
            _ when u.Contains("mw/g") || u == "mwg" => "mW/g",
            _ when u.Contains("w/kg") || u == "wkg" => "W/kg",
            _ when u.Contains("w/g") || u == "wg" => "W/g",
            "mw" => "mW",
            "w" => "W",
            _ => "W/kg",
        };
        bool Has(params string[] w) => w.Any(x => name.Contains(x));
        if (unit is "℃" or "c" or "k" or "degc" or "℃k") return ("temp", unit == "k" ? "K" : "℃");
        if (unit is "s" or "sec" or "min" or "h" or "hr") return ("time", unit is "min" ? "min" : unit is "h" or "hr" ? "h" : "s");
        if (unit.Contains('w')) return ("heat", HeatUnit(unit));
        if (Has("heatflow", "热流", "dsc", "power", "放热速率") || name is "q" or "hf" or "qr") return ("heat", HeatUnit(unit));
        if (Has("时间", "time", "elapsed") || name is "t") return ("time", "s");
        if (Has("温度", "temp", "釜温") || name is "tr" or "treact" or "tsample") return ("temp", "℃");
        return ("none", "");
    }

    public static KinPreviewDto Preview(string fileName, byte[] bytes)
    {
        var t = Read(fileName, bytes);
        var cols = t.Header.Select((h, i) => { var (g, u) = Guess(h); return (i, h, g, u); }).ToList();
        // 同一种只认第一列（别的列当「不用」，用户可以改）
        var seen = new HashSet<string>();
        var picked = cols.Select(c => c.g != "none" && seen.Add(c.g) ? c : (c.i, c.h, g: "none", u: "")).ToList();
        // 第一列没猜出来、又只有一列没被认：当时间
        if (!seen.Contains("time") && picked.Count > 0 && picked[0].g == "none") picked[0] = (picked[0].i, picked[0].h, "time", "s");
        var issues = new List<string>();
        int bad = t.Rows.Count(r => picked.Where(c => c.g != "none").Any(c => c.i >= r.Count || Num(r[c.i]) == null));
        if (bad > 0) issues.Add($"有 {bad} 行缺数或不是数，导入时跳过");
        foreach (var g in new[] { "time", "temp", "heat" })
            if (!seen.Contains(g) && !(g == "time" && picked.Any(c => c.g == "time")))
                issues.Add($"没认出{(g == "time" ? "时间" : g == "temp" ? "温度" : "热流")}列，下面选一下");

        string? mode = null;
        double? mean = null, rate = null;
        var tc = picked.FirstOrDefault(c => c.g == "temp");
        var tm = picked.FirstOrDefault(c => c.g == "time");
        if (tc.h != null && tm.h != null)
        {
            var pairs = t.Rows.Select(r => (T: tc.i < r.Count ? Num(r[tc.i]) : null, X: tm.i < r.Count ? Num(r[tm.i]) : null))
                .Where(p => p.T != null && p.X != null).Select(p => (T: p.T!.Value - (tc.u == "K" ? 273.15 : 0), X: p.X!.Value * (tm.u == "min" ? 60 : tm.u == "h" ? 3600 : 1))).ToList();
            if (pairs.Count >= 10)
            {
                var ts = pairs.Select(p => p.T).ToList();
                mean = ts.Average();
                var spread = ts.Max() - ts.Min();
                if (spread < 3) mode = "isothermal";
                else
                {
                    var slope = Slope(pairs.Select(p => p.X).ToList(), ts) * 60;
                    if (slope > 0.2) { mode = "scanning"; rate = Math.Round(slope, 2); }
                }
            }
        }
        var rows = new List<IReadOnlyList<string>> { t.Header };
        rows.AddRange(t.Rows.Take(6).Select(r => (IReadOnlyList<string>)r));
        return new KinPreviewDto(fileName, t.Encoding, picked.Select(c => new KinColumnDto(c.i, c.h, c.g, c.u)).ToList(), rows, t.Rows.Count, mode,
            mean is { } m ? Math.Round(m, 2) : null, rate, issues);
    }

    internal static double Slope(IReadOnlyList<double> x, IReadOnlyList<double> y)
    {
        var mx = x.Average(); var my = y.Average();
        double sxy = 0, sxx = 0;
        for (var i = 0; i < x.Count; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) * (x[i] - mx); }
        return sxx > 0 ? sxy / sxx : 0;
    }

    /// <summary>按选的列和单位读出 秒 / ℃ / W/kg，去掉缺数的行，按时间排好，时间从 0 起。</summary>
    public static (double[] T, double[] Temp, double[] Q, int Skipped) Extract(Table t, KinColumnPick time, KinColumnPick temp, KinColumnPick heat, double? massKg, bool exoDown = false)
    {
        if (!TimeUnits.Contains(time.Unit)) throw FlowRuntimeException.BadRequest($"时间单位只能是 {string.Join(" / ", TimeUnits)}");
        if (!TempUnits.Contains(temp.Unit)) throw FlowRuntimeException.BadRequest($"温度单位只能是 {string.Join(" / ", TempUnits)}");
        if (!HeatUnits.Contains(heat.Unit)) throw FlowRuntimeException.BadRequest($"热流单位只能是 {string.Join(" / ", HeatUnits)}");
        if (new[] { time.Column, temp.Column, heat.Column }.Distinct().Count() < 3) throw FlowRuntimeException.BadRequest("时间、温度、热流要选三个不同的列");
        if (new[] { time.Column, temp.Column, heat.Column }.Any(c => c < 0 || c >= t.Header.Count)) throw FlowRuntimeException.BadRequest("选的列不在表里");
        if (heat.Unit is "mW" or "W" && (massKg is not { } mk || mk <= 0)) throw FlowRuntimeException.BadRequest("热流是整个样品的（mW / W），要填样品质量才能换成每千克");
        double tf = time.Unit == "min" ? 60 : time.Unit == "h" ? 3600 : 1;
        double qf = (exoDown ? -1 : 1) * heat.Unit switch { "W/g" => 1000, "mW/g" => 1, "mW/mg" => 1000, "mW" => 1e-3 / massKg!.Value, "W" => 1 / massKg!.Value, _ => 1 };
        var pts = new List<(double T, double Temp, double Q)>();
        var skipped = 0;
        foreach (var r in t.Rows)
        {
            double? a = time.Column < r.Count ? Num(r[time.Column]) : null, b = temp.Column < r.Count ? Num(r[temp.Column]) : null, c = heat.Column < r.Count ? Num(r[heat.Column]) : null;
            if (a == null || b == null || c == null) { skipped++; continue; }
            pts.Add((a.Value * tf, b.Value - (temp.Unit == "K" ? 273.15 : 0), c.Value * qf));
        }
        if (pts.Count < 10) throw FlowRuntimeException.BadRequest($"能用的行太少（{pts.Count} 行），看看选的列对不对");
        pts.Sort((x, y) => x.T.CompareTo(y.T));
        var t0 = pts[0].T;
        return (pts.Select(p => p.T - t0).ToArray(), pts.Select(p => p.Temp).ToArray(), pts.Select(p => p.Q).ToArray(), skipped);
    }
}
