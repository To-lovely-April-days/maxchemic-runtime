using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using MaxChemical.Contracts;

namespace MaxChemical.Runtime.Core.Doe;

/// <summary>
/// 填 DOE 结果时拖进来的分析仪文件（HPLC / GC 导出的 CSV、TXT）：只认名字对得上的数，不猜。
/// - 编码：带 BOM 的 UTF-8 / UTF-16；没有 BOM 先按 UTF-8，不是就按 GB18030（国产仪器常见）。
/// - 分隔：逗号、Tab、分号里出现最多的那个；双引号包着的照 CSV 规矩拆。
/// - 「名字, 数」这样的行：名字和这个 DOE 的目标、另外记的数对得上（收率 / Yield、选择性 / Selectivity……）就算认出来。
/// - 表头带这些名字的表：一行一个样品；好几个样品时按样品名里的数对上第几次（「DOE-08」「第 8 次」「S8」）。
/// - 峰表（名字 + 面积 % / 面积）：列出来给人点，哪个峰是产物 Runtime 不猜。
/// </summary>
public static class ResultFileReader
{
    public const int MaxBytes = 2 * 1024 * 1024;

    // 同一个意思的几种写法（都比较「去掉空格、括号里的单位、% 以后的小写」）
    private static readonly string[][] Aliases =
    {
        new[] { "收率", "产率", "yield" },
        new[] { "选择性", "selectivity" },
        new[] { "纯度", "purity" },
        new[] { "转化率", "conversion" },
        new[] { "含量", "content", "assay" },
        new[] { "ee", "ee值", "对映体过量" },
    };
    // 样品名那一列：排在前面的优先（「进样号」不算样品名）
    private static readonly string[] SampleKeys = { "samplename", "样品名", "样品名称", "sampleid", "样品编号", "样品号", "样品", "sample", "进样名", "数据文件", "datafile", "filename" };
    private static readonly string[] PeakNameKeys = { "peakname", "compoundname", "compound", "name", "峰名称", "峰名", "化合物", "组分名称", "组分名", "组分", "名称" };
    private static readonly string[] RtKeys = { "rt", "retentiontime", "ret.time", "rettime", "保留时间", "时间" };
    private static readonly string[] AreaPctKeys = { "area%", "areapercent", "areapercent%", "area%%", "%area", "面积%", "面积百分比", "面积百分比%", "面积百分含量", "面积百分含量%", "峰面积%" };
    private static readonly string[] AreaKeys = { "area", "面积", "峰面积" };
    private static readonly HashSet<string> TotalRows = new() { "total", "totals", "sum", "合计", "总计", "总和" };

    /// <param name="trialNo">DOE 的第几次（按样品名对上）；历史实验里是 null：好几个样品时都让人点。</param>
    /// <param name="codes">这一次的样品码（流程「样品」步骤新建的）：样品名里有这个码的先对上，比按数字猜准。</param>
    public static ResultFileDto Read(string fileName, byte[] bytes, IReadOnlyList<string> targets, int? trialNo, IReadOnlyCollection<string>? codes = null)
    {
        bool Mine(string name) => codes != null && codes.Any(c => HasCode(name, c));
        var (text, enc) = Decode(bytes);
        var (rows, sep) = Split(text);
        var found = new List<ResultFoundDto>();
        var samples = new List<ResultSampleDto>();
        var peaks = new List<ResultPeakDto>();
        string? sample = null;
        string? tableSample = null;
        int? matched = null;
        string? warn = null;
        double? N(string c) => Num(c, sep);

        var tkeys = targets.Select(t => (T: t, K: Key(t, dropPercent: true))).ToList();
        string? TargetOf(string cell)
        {
            var k = Key(cell, dropPercent: true);
            if (k.Length == 0) return null;
            // 先找名字一模一样的，再找同一个意思的写法；两项同属一组时不认（分不清填哪个）
            if (tkeys.FirstOrDefault(x => x.K == k).T is { } exact) return exact;
            var group = Aliases.FirstOrDefault(g => g.Contains(k));
            if (group == null) return null;
            var hits = tkeys.Where(x => group.Contains(x.K)).ToList();
            return hits.Count == 1 ? hits[0].T : null;
        }

        // 1. 「名字, 数」的行（表头之前的样品信息、结果汇总）：只认紧跟在名字后面的那一格（后面可以再跟单位）
        for (var i = 0; i < rows.Count; i++)
        {
            var r = rows[i];
            var cells = r.Select(c => c.Trim()).ToList();
            var filled = cells.Where(c => c.Length > 0).ToList();
            if (filled.Count < 2 || cells[0].Length == 0) continue;
            var next = cells.Skip(1).First(c => c.Length > 0);
            var head = Key(cells[0], dropPercent: false);
            if (sample == null && filled.Count == 2 && SampleKeys.Contains(head)) { sample = next; continue; }
            var rest = filled.Skip(2).ToList();
            // 值后面紧跟的还是数：是横着排的好几个样品，不知道是哪个，不认
            var unitOnly = rest.Count == 0 || N(rest[0]) == null;
            if (unitOnly && TargetOf(cells[0]) is { } t && found.All(f => f.Target != t) && N(next) is { } v)
                found.Add(new ResultFoundDto(t, v, $"第 {i + 1} 行「{Cut(cells[0], 20)}」"));
        }

        // 2. 表：找表头（下面一行有数的那一行）
        for (var i = 0; i + 1 < rows.Count; i++)
        {
            var h = rows[i];
            if (h.Count < 2 || h.Count(c => c.Trim().Length > 0 && N(c) == null) < 2) continue;
            if (!rows[i + 1].Any(c => N(c) != null)) continue;
            var keys = h.Select(c => Key(c, dropPercent: false)).ToList();
            int Col(string[] ranked) { foreach (var k in ranked) { var at = keys.IndexOf(k); if (at >= 0) return at; } return -1; }
            var sampleCol = Col(SampleKeys);
            var nameCol = Col(PeakNameKeys);
            var pctCol = Col(AreaPctKeys);
            var areaCol = Col(AreaKeys);
            var rtCol = Col(RtKeys);
            var isPeakTable = nameCol >= 0 && (pctCol >= 0 || areaCol >= 0);
            // 峰表里的「含量」这类列是每个峰的，不是这一次的结果：不拿来填
            var targetCols = isPeakTable ? new List<(string? T, int K)>()
                : h.Select((c, k) => (T: TargetOf(c), K: k)).Where(x => x.T != null).GroupBy(x => x.T).Select(g => g.First()).ToList();
            if (targetCols.Count == 0 && !isPeakTable) continue;

            var data = new List<(int Line, List<string> Cells)>();
            for (var j = i + 1; j < rows.Count && rows[j].Any(c => c.Trim().Length > 0) && data.Count < 500; j++) data.Add((j, rows[j]));

            if (targetCols.Count > 0 && found.Count == 0 && samples.Count == 0)
            {
                var list = data.Select(d => (d.Line, Name: sampleCol >= 0 && sampleCol < d.Cells.Count ? d.Cells[sampleCol].Trim() : "",
                        Values: targetCols.Where(t => t.K < d.Cells.Count && N(d.Cells[t.K]) != null).ToDictionary(t => t.T!, t => N(d.Cells[t.K])!.Value)))
                    .Where(x => x.Values.Count > 0).ToList();
                if (list.Count == 1)
                {
                    found.AddRange(list[0].Values.Select(kv => new ResultFoundDto(kv.Key, kv.Value, $"第 {list[0].Line + 1} 行「{Cut(h[targetCols.First(t => t.T == kv.Key).K].Trim(), 20)}」列")));
                    if (list[0].Name.Length > 0) tableSample = list[0].Name;
                }
                else if (list.Count > 1 && sampleCol >= 0)
                {
                    samples.AddRange(list.Take(100).Select(x => new ResultSampleDto(x.Name.Length > 0 ? Cut(x.Name, 60) : $"第 {x.Line + 1} 行（没写样品名）", x.Values)));
                    var hits = list.Take(100).Select((x, k) => (x, k)).Where(x => x.x.Name.Length > 0 && Mine(x.x.Name)).ToList();
                    if (hits.Count == 0 && trialNo != null)
                        hits = list.Take(100).Select((x, k) => (x, k)).Where(x => x.x.Name.Length > 0 && TrialNumber(x.x.Name) == trialNo).ToList();
                    if (hits.Count == 1)
                    {
                        matched = hits[0].k;
                        found.AddRange(hits[0].x.Values.Select(kv => new ResultFoundDto(kv.Key, kv.Value, $"样品「{Cut(hits[0].x.Name, 40)}」（第 {hits[0].x.Line + 1} 行）")));
                        tableSample = hits[0].x.Name;
                    }
                }
                else if (list.Count > 1)
                    warn = $"表里有 {list.Count} 行结果，但没有样品名那一列，认不出哪一行是{(trialNo is { } tn ? $"第 {tn} 次" : "这一次")}：照着手填";
            }
            if (isPeakTable && peaks.Count == 0)
            {
                foreach (var (_, c) in data)
                {
                    var name = nameCol < c.Count ? c[nameCol].Trim() : "";
                    if (TotalRows.Contains(Key(name, dropPercent: true)) || (name.Length == 0 && c.Any(x => TotalRows.Contains(Key(x, dropPercent: true))))) continue;
                    double? At(int k) => k >= 0 && k < c.Count ? N(c[k]) : null;
                    var pct = At(pctCol);
                    var area = At(areaCol);
                    if (pct == null && area == null) continue;
                    peaks.Add(new ResultPeakDto(name.Length > 0 ? Cut(name, 40) : "（没名字的峰）", At(rtCol), pct, area));
                    if (peaks.Count >= 50) break;
                }
            }
        }

        // 表里认出来的样品名比前面「样品名, xx」那一行可信
        sample = tableSample ?? sample;
        if (samples.Count > 1 && matched == null)
            warn = trialNo is { } tno ? $"表里有 {samples.Count} 个样品，从样品名认不出哪个是第 {tno} 次：点一下选一个" : $"表里有 {samples.Count} 个样品：点一下选这一次是哪个";
        else if (warn == null && trialNo != null && sample != null && samples.Count <= 1 && !Mine(sample) && TrialNumber(sample) is { } n && n != trialNo)
            warn = $"文件里的样品是「{Cut(sample, 40)}」，看着像第 {n} 次，不是第 {trialNo} 次：确认一下是不是拖错了文件";
        string? why = null;
        if (found.Count == 0 && samples.Count == 0)
            why = $"没认出能直接填的数：文件里没有叫{string.Join("、", targets.Select(t => $"「{t}」"))}的行或列" + (peaks.Count > 0 ? "。下面是峰表，点一下把面积 % 填进去" : "");
        return new ResultFileDto(Cut(fileName, 80), enc, sample, found, samples, matched, peaks, warn, why);
    }

    internal static (string Text, string Encoding) Decode(byte[] b)
    {
        if (b.Length >= 3 && b[0] == 0xEF && b[1] == 0xBB && b[2] == 0xBF) return (Encoding.UTF8.GetString(b, 3, b.Length - 3), "UTF-8");
        if (b.Length >= 2 && b[0] == 0xFF && b[1] == 0xFE) return (Encoding.Unicode.GetString(b, 2, b.Length - 2), "UTF-16");
        if (b.Length >= 2 && b[0] == 0xFE && b[1] == 0xFF) return (Encoding.BigEndianUnicode.GetString(b, 2, b.Length - 2), "UTF-16");
        try { return (new UTF8Encoding(false, true).GetString(b), "UTF-8"); }
        catch (DecoderFallbackException) { }
        Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);
        return (Encoding.GetEncoding("GB18030").GetString(b), "GB18030");
    }

    internal static (List<List<string>> Rows, char Sep) Split(string text)
    {
        var lines = text.Replace("\r\n", "\n").Replace('\r', '\n').Split('\n').Take(5000).ToList();
        var sample = lines.Take(60).ToList();
        // 一样多时 Tab、分号优先（用分号分隔的文件常常拿逗号当小数点）
        var sep = new[] { '\t', ';', ',' }.Select((c, k) => (c, k, n: sample.Sum(l => l.Count(x => x == c)))).OrderByDescending(x => x.n).ThenBy(x => x.k).First().c;
        return (lines.Select(l => Cells(l, sep)).ToList(), sep);
    }

    private static List<string> Cells(string line, char sep)
    {
        var cells = new List<string>();
        var sb = new StringBuilder();
        var quoted = false;
        for (var i = 0; i < line.Length; i++)
        {
            var ch = line[i];
            if (quoted)
            {
                if (ch == '"' && i + 1 < line.Length && line[i + 1] == '"') { sb.Append('"'); i++; }
                else if (ch == '"') quoted = false;
                else sb.Append(ch);
            }
            else if (ch == '"' && sb.ToString().Trim().Length == 0) { sb.Clear(); quoted = true; }
            else if (ch == sep) { cells.Add(sb.ToString()); sb.Clear(); }
            else sb.Append(ch);
        }
        cells.Add(sb.ToString());
        return cells;
    }

    /// <summary>比名字用：小写、去掉空格和括号里的单位（「RT [min]」→「rt」）；dropPercent 再去掉 %（「收率 (%)」「Yield %」→「收率」「yield」）。</summary>
    internal static string Key(string s, bool dropPercent)
    {
        var t = Regex.Replace(s.Trim().ToLowerInvariant(), @"[\(\[（【][^\)\]）】]*[\)\]）】]", m => m.Value.Contains('%') && !dropPercent ? "%" : "");
        t = Regex.Replace(t, @"[\s_:：]", "");
        if (dropPercent) t = t.Replace("%", "");
        return t;
    }

    /// <summary>格子里的数：末尾可以带 %；「1,234.5」的千位逗号去掉；用分号分隔的文件里「82,3」当 82.3。NaN、无穷大不算。</summary>
    internal static double? Num(string s, char sep = ',')
    {
        var t = s.Trim().TrimEnd('%').Trim();
        if (t.Length == 0 || t.Length > 30) return null;
        if (Regex.IsMatch(t, @"^[-+]?\d{1,3}(,\d{3})+(\.\d+)?$")) t = t.Replace(",", "");
        else if (sep == ';' && Regex.IsMatch(t, @"^[-+]?\d+,\d+$")) t = t.Replace(',', '.');
        return double.TryParse(t, NumberStyles.Float, CultureInfo.InvariantCulture, out var v) && double.IsFinite(v) ? v : null;
    }

    /// <summary>
    /// 样品名对应第几次：先看「DOE-08」「第 8 次」「S8」「T8」「Run 8」「#8」这种带前缀的；没有就去掉日期、时间、进样号、平行号、扩展名后
    /// 只剩一个数时用它；分不清（「A3B5」）就不认。
    /// </summary>
    public static int? TrialNumber(string s)
    {
        // Runtime 给的样品码（S-1211-003）不是第几次：先去掉
        var t = Regex.Replace(s, @"(?i)(?<![A-Za-z0-9])S-\d{4}-\d{3,}(?![A-Za-z0-9])", " ");
        t = Regex.Replace(t, @"\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|(?<!\d)20\d{6}(?!\d)|\d{1,2}:\d{2}(:\d{2})?", " ");
        t = Regex.Replace(t, @"(?i)(inj(ection)?|rep(eat)?|进样|针|重复|平行)\s*[-_#]?\s*\d+|\.[a-z][a-z0-9]{0,3}$", " ");
        var pre = Regex.Matches(t, @"(?i)(doe|第|run|trial|no\.?|s|t|#)\s*[-_#]?\s*0*(\d{1,4})(?!\d)").Select(m => int.Parse(m.Groups[2].Value, CultureInfo.InvariantCulture)).Distinct().ToList();
        if (pre.Count == 1) return pre[0];
        if (pre.Count > 1) return null;
        var all = Regex.Matches(t, @"\d+").Select(m => m.Value).ToList();
        return all.Count == 1 && all[0].Length <= 4 ? int.Parse(all[0], CultureInfo.InvariantCulture) : null;
    }

    private static string Cut(string s, int n) => s.Length <= n ? s : s[..n] + "…";

    /// <summary>样品名里有这个码（前后不是字母数字：S-1211-001 不会对上 S-1211-0012）。</summary>
    public static bool HasCode(string name, string code) =>
        code.Length > 0 && Regex.IsMatch(name, @"(?<![A-Za-z0-9])" + Regex.Escape(code) + @"(?![A-Za-z0-9])", RegexOptions.IgnoreCase);

}
