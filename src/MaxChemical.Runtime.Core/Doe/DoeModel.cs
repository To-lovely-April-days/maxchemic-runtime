using System.Globalization;
using MaxChemical.Contracts;

namespace MaxChemical.Runtime.Core.Doe;

/// <summary>
/// DOE 的「怎么试」：先用拉丁超立方均匀铺几组；有结果以后用高斯过程（RBF 核，长度和噪声按边际似然在一组候选里挑）
/// 拟合已有结果，按期望提升（EI）在几千个随机候选点里挑最可能更好的一组。在跑 / 等结果的几次按模型的预计值先算进去（不会重复建议同一组）。
/// 另外记的数有下限时，再乘上「达到下限的概率」。这是 Runtime 自己算的（C#），不是 Ax / BoTorch。
/// 变量都换算到 0–1 再算；choice 变量按可选值的顺序换算，建议出来再对到最近的可选值。
/// </summary>
public static class DoeModel
{
    public const string Method = "高斯过程 + 期望提升（Runtime 自己算）";

    // ================= 换算 =================

    private static double[] Sorted(DoeVariableDto v) => v.Choices.OrderBy(x => x).ToArray();

    public static double ToUnit(DoeVariableDto v, double x)
    {
        if (v.Kind == "choice")
        {
            var c = Sorted(v);
            if (c.Length <= 1) return 0.5;
            var i = Array.IndexOf(c, Snap(c, x));
            return i / (double)(c.Length - 1);
        }
        var lo = v.Min ?? x;
        var hi = v.Max ?? x;
        return hi > lo ? (x - lo) / (hi - lo) : 0.5;
    }

    public static double FromUnit(DoeVariableDto v, double u)
    {
        u = Math.Clamp(u, 0, 1);
        if (v.Kind == "choice")
        {
            var c = Sorted(v);
            return c.Length == 0 ? v.Current : c[(int)Math.Round(u * (c.Length - 1))];
        }
        var lo = v.Min ?? v.Current;
        var hi = v.Max ?? v.Current;
        // 按小数位取整以后不能跑出范围（比如 0.5–1.5、整数位：取整到 2 要拉回 1.5）
        return Math.Clamp(Math.Round(lo + u * (hi - lo), Math.Clamp(v.Decimals, 0, 6), MidpointRounding.AwayFromZero), Math.Min(lo, hi), Math.Max(lo, hi));
    }

    private static double Snap(double[] c, double x) => c.Length == 0 ? x : c.MinBy(y => Math.Abs(y - x));

    public static bool InRange(DoeVariableDto v, double x) =>
        v.Kind == "choice" ? v.Choices.Any(c => Math.Abs(c - x) < 1e-9) : (v.Min is not { } lo || x >= lo - 1e-9) && (v.Max is not { } hi || x <= hi + 1e-9);

    public static bool Allowed(IReadOnlyList<DoeConstraintDto> cs, IReadOnlyDictionary<string, double> p) =>
        cs.All(c => !(p.TryGetValue(c.IfKey, out var a) && a > c.Above && p.TryGetValue(c.ThenKey, out var b) && b > c.AtMost));

    // ================= 铺点 =================

    /// <summary>拉丁超立方：每个变量的范围切成 n 段，每段正好一个点；违反限制的点重新抽（最多试 200 次）。</summary>
    public static List<Dictionary<string, double>> LatinHypercube(IReadOnlyList<DoeVariableDto> vars, IReadOnlyList<DoeConstraintDto> cs, int n, int seed)
    {
        var rng = new Random(seed);
        var cols = vars.Select(_ => Enumerable.Range(0, n).OrderBy(_ => rng.Next()).ToArray()).ToArray();
        var result = new List<Dictionary<string, double>>();
        for (var i = 0; i < n; i++)
        {
            Dictionary<string, double> p = new();
            for (var tries = 0; tries < 200; tries++)
            {
                p = new Dictionary<string, double>();
                for (var j = 0; j < vars.Count; j++)
                {
                    var u = tries == 0 ? (cols[j][i] + rng.NextDouble()) / n : rng.NextDouble();
                    p[vars[j].Key] = FromUnit(vars[j], u);
                }
                if (Allowed(cs, p)) break;
            }
            result.Add(p);
        }
        return result;
    }

    // ================= 高斯过程 =================

    public sealed class Gp
    {
        private double[][] _x = Array.Empty<double[]>();
        private double[] _alpha = Array.Empty<double>();
        private double[,] _l = new double[0, 0];
        private double _mean, _std = 1, _len = 0.3, _noise = 1e-3;
        public int Count => _x.Length;

        private static double K(double[] a, double[] b, double len)
        {
            var d = 0.0;
            for (var i = 0; i < a.Length; i++) d += (a[i] - b[i]) * (a[i] - b[i]);
            return Math.Exp(-0.5 * d / (len * len));
        }

        public static Gp Fit(IReadOnlyList<double[]> x, IReadOnlyList<double> y)
        {
            var gp = new Gp();
            if (x.Count == 0) return gp;
            gp._mean = y.Average();
            var sd = Math.Sqrt(y.Sum(v => (v - gp._mean) * (v - gp._mean)) / Math.Max(1, y.Count - 1));
            gp._std = sd > 1e-9 ? sd : 1;
            var ys = y.Select(v => (v - gp._mean) / gp._std).ToArray();
            var best = double.NegativeInfinity;
            foreach (var len in new[] { 0.08, 0.12, 0.18, 0.25, 0.35, 0.5, 0.75, 1.1 })
                foreach (var noise in new[] { 1e-4, 1e-3, 1e-2, 0.05, 0.15 })
                {
                    var l = Chol(x, len, noise);
                    if (l == null) continue;
                    var a = Solve(l, ys);
                    var ll = -0.5 * Dot(ys, a);
                    for (var i = 0; i < ys.Length; i++) ll -= Math.Log(l[i, i]);
                    if (ll > best) { best = ll; gp._len = len; gp._noise = noise; gp._l = l; gp._alpha = a; }
                }
            gp._x = x.ToArray();
            return gp;
        }

        private static double[,]? Chol(IReadOnlyList<double[]> x, double len, double noise)
        {
            var n = x.Count;
            var a = new double[n, n];
            for (var i = 0; i < n; i++)
                for (var j = 0; j <= i; j++)
                    a[i, j] = K(x[i], x[j], len) + (i == j ? noise + 1e-9 : 0);
            var l = new double[n, n];
            for (var i = 0; i < n; i++)
                for (var j = 0; j <= i; j++)
                {
                    var s = a[i, j];
                    for (var k = 0; k < j; k++) s -= l[i, k] * l[j, k];
                    if (i == j)
                    {
                        if (s <= 0) return null;
                        l[i, i] = Math.Sqrt(s);
                    }
                    else l[i, j] = s / l[j, j];
                }
            return l;
        }

        private static double[] Forward(double[,] l, double[] b)
        {
            var n = b.Length;
            var z = new double[n];
            for (var i = 0; i < n; i++)
            {
                var s = b[i];
                for (var k = 0; k < i; k++) s -= l[i, k] * z[k];
                z[i] = s / l[i, i];
            }
            return z;
        }

        private static double[] Solve(double[,] l, double[] b)
        {
            var z = Forward(l, b);
            var n = b.Length;
            var x = new double[n];
            for (var i = n - 1; i >= 0; i--)
            {
                var s = z[i];
                for (var k = i + 1; k < n; k++) s -= l[k, i] * x[k];
                x[i] = s / l[i, i];
            }
            return x;
        }

        private static double Dot(double[] a, double[] b) { var s = 0.0; for (var i = 0; i < a.Length; i++) s += a[i] * b[i]; return s; }

        /// <summary>预计值和标准差（原来的单位）。</summary>
        public (double Mean, double Std) Predict(double[] p)
        {
            if (_x.Length == 0) return (_mean, _std);
            var k = _x.Select(xi => K(xi, p, _len)).ToArray();
            var m = Dot(k, _alpha);
            var v = Forward(_l, k);
            var var = Math.Max(1e-12, 1 - Dot(v, v));
            return (_mean + m * _std, Math.Sqrt(var) * _std);
        }
    }

    private static double Phi(double z) => 0.5 * (1 + Erf(z / Math.Sqrt(2)));
    private static double Pdf(double z) => Math.Exp(-0.5 * z * z) / Math.Sqrt(2 * Math.PI);

    private static double Erf(double x)
    {
        // Abramowitz–Stegun 7.1.26
        var t = 1 / (1 + 0.3275911 * Math.Abs(x));
        var y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.Exp(-x * x);
        return x >= 0 ? y : -y;
    }

    /// <summary>期望提升（越大越好方向；原来的单位）。</summary>
    public static double ExpectedImprovement(double mean, double std, double best)
    {
        if (std < 1e-12) return Math.Max(0, mean - best);
        var z = (mean - best) / std;
        return (mean - best) * Phi(z) + std * Pdf(z);
    }

    // ================= 建议 =================

    private static double[] Vec(IReadOnlyList<DoeVariableDto> vars, IReadOnlyDictionary<string, double> p) =>
        vars.Select(v => ToUnit(v, p.TryGetValue(v.Key, out var x) ? x : v.Current)).ToArray();

    /// <summary>算进模型的那几次（做完、算进模型、有结果、参数在现在的范围里）。</summary>
    public static IEnumerable<DoeTrialDto> Counted(DoeDto d) =>
        d.Trials.Where(t => t.Status == "Done" && t.Counted && t.Result is { } r && double.IsFinite(r));

    /// <summary>现在最好的那次。</summary>
    public static DoeTrialDto? Best(DoeDto d)
    {
        var c = Counted(d).Where(t => Feasible(d, t)).ToList();
        if (c.Count == 0) return null;
        return d.Objective.Direction == "min" ? c.MinBy(t => t.Result!.Value) : c.MaxBy(t => t.Result!.Value);
    }

    public static bool Feasible(DoeDto d, DoeTrialDto t) =>
        d.Metrics.All(m => m.AtLeast is not { } lo || (t.Metrics.TryGetValue(m.Name, out var v) && v is { } x && x >= lo));

    public sealed record Fitted(Gp Objective, double Sign, double? BestY, List<(DoeMetricDto Metric, Gp Gp)> Limits);

    /// <summary>按已有结果拟合；pending=true 时在跑 / 等结果 / 排着的按预计值先算进去（挑下一组用，总结不用）。结果不够 2 个返回 null。</summary>
    public static Fitted? Fit(DoeDto d, bool pending = true)
    {
        var vars = d.Variables;
        var done = Counted(d).ToList();
        if (done.Count < 2 || vars.Count == 0) return null;
        var sign = d.Objective.Direction == "min" ? -1.0 : 1.0;
        var xs = done.Select(t => Vec(vars, t.Params)).ToList();
        var ys = done.Select(t => sign * t.Result!.Value).ToList();
        var gp0 = Gp.Fit(xs, ys);
        // 在跑、等结果、排着的：按预计值当成已经知道（免得再建议差不多的一组）
        foreach (var t in d.Trials.Where(t => pending && t.Status is "Planned" or "Starting" or "Running" or "AwaitResult"))
        {
            var v = Vec(vars, t.Params);
            xs.Add(v);
            ys.Add(gp0.Predict(v).Mean);
        }
        var gp = xs.Count == done.Count ? gp0 : Gp.Fit(xs, ys);
        var feasible = done.Where(t => Feasible(d, t)).ToList();
        double? best = feasible.Count > 0 ? feasible.Max(t => sign * t.Result!.Value) : null;
        var limits = new List<(DoeMetricDto, Gp)>();
        foreach (var m in d.Metrics.Where(m => m.AtLeast != null))
        {
            var pts = done.Where(t => t.Metrics.TryGetValue(m.Name, out var v) && v is { } x && double.IsFinite(x)).ToList();
            if (pts.Count >= 2) limits.Add((m, Gp.Fit(pts.Select(t => Vec(vars, t.Params)).ToList(), pts.Select(t => t.Metrics[m.Name]!.Value).ToList())));
        }
        return new Fitted(gp, sign, best, limits);
    }

    /// <summary>
    /// 下一组：排着的先用；铺点还没铺完就铺；否则按模型挑。返回 null = 没有能建议的（没有变量）。
    /// gain：模型预计这一组比现在最好的能多出多少（原来的单位，EI）。
    /// </summary>
    public static (DoeSuggestionDto Suggestion, double? Gain)? Suggest(DoeDto d, int seed)
    {
        var vars = d.Variables;
        if (vars.Count == 0) return null;
        var no = d.Trials.Count == 0 ? 1 : d.Trials.Max(t => t.No) + 1;
        var fit = Fit(d);
        if (fit == null)
        {
            // 结果还不够：再铺一个点（拉丁超立方里挑一个离已有的最远的）
            var pool = LatinHypercube(vars, d.Constraints, Math.Max(8, d.InitialCount * 2), seed);
            // 跳过的也算「有了」：不再建议同一组
            var have = d.Trials.Select(t => Vec(vars, t.Params)).ToList();
            var pick = pool.MaxBy(p => have.Count == 0 ? 1 : have.Min(h => Dist(Vec(vars, p), h)))!;
            if (have.Count > 0 && have.Min(h => Dist(Vec(vars, pick), h)) < 1e-6) return null;   // 能铺的都铺过了
            return (new DoeSuggestionDto(no, "init", pick, null, null, "结果还不够，先均匀铺开"), null);
        }
        var rng = new Random(seed);
        var cands = new List<double[]>();
        for (var i = 0; i < 3000; i++) cands.Add(vars.Select(_ => rng.NextDouble()).ToArray());
        // 在最好的几次附近多撒一些
        foreach (var t in Counted(d).OrderByDescending(t => fit.Sign * t.Result!.Value).Take(3))
        {
            var c = Vec(vars, t.Params);
            for (var i = 0; i < 300; i++) cands.Add(c.Select(x => Math.Clamp(x + (rng.NextDouble() - 0.5) * 0.2, 0, 1)).ToArray());
        }
        var existing = d.Trials.Select(t => Vec(vars, t.Params)).ToList();   // 跳过的也不再建议
        double bestScore = double.NegativeInfinity;
        Dictionary<string, double>? bestP = null;
        double bestMean = 0, bestStd = 0, bestEi = 0;
        foreach (var c in cands)
        {
            var p = new Dictionary<string, double>();
            for (var j = 0; j < vars.Count; j++) p[vars[j].Key] = FromUnit(vars[j], c[j]);
            if (!Allowed(d.Constraints, p)) continue;
            var u = Vec(vars, p);
            if (existing.Any(e => Dist(e, u) < 1e-6)) continue;
            var (m, s) = fit.Objective.Predict(u);
            var ei = fit.BestY is { } b ? ExpectedImprovement(m, s, b) : m;
            var pf = 1.0;
            foreach (var (metric, gp) in fit.Limits)
            {
                var (mm, ss) = gp.Predict(u);
                pf *= Phi((mm - metric.AtLeast!.Value) / Math.Max(ss, 1e-9));
            }
            // 还没有一次达到下限：先找最可能达到的地方（不能用 m * pf，越小越好时 m 是负的）
            var score = fit.BestY != null ? ei * pf : fit.Limits.Count > 0 ? pf : m;
            if (score > bestScore) { bestScore = score; bestP = p; bestMean = m; bestStd = s; bestEi = ei; }
        }
        if (bestP == null) return null;
        return (new DoeSuggestionDto(no, "model", bestP, fit.Sign * bestMean, bestStd, "模型给的"), fit.BestY != null ? bestEi : null);
    }

    private static double Dist(double[] a, double[] b) { var s = 0.0; for (var i = 0; i < a.Length; i++) s += (a[i] - b[i]) * (a[i] - b[i]); return Math.Sqrt(s); }

    /// <summary>模型预计某一组的结果（没有模型返回 null）。</summary>
    public static (double Mean, double Std)? Predict(DoeDto d, IReadOnlyDictionary<string, double> p, bool pending = true)
    {
        var fit = Fit(d, pending);
        if (fit == null) return null;
        var (m, s) = fit.Objective.Predict(Vec(d.Variables, p));
        return (fit.Sign * m, s);
    }

    /// <summary>两个变量的预计结果图（其他变量固定在最好那次的值，没有最好的就用流程里的值）。</summary>
    public static DoeSurfaceDto? Surface(DoeDto d, string xKey, string yKey, int n = 24)
    {
        var fit = Fit(d);
        var xv = d.Variables.FirstOrDefault(v => v.Key == xKey);
        var yv = d.Variables.FirstOrDefault(v => v.Key == yKey);
        if (fit == null || xv == null || yv == null || xKey == yKey) return null;
        var best = Best(d);
        var fixedAt = d.Variables.ToDictionary(v => v.Key, v => best?.Params.GetValueOrDefault(v.Key, v.Current) ?? v.Current);
        var xs = Enumerable.Range(0, n).Select(i => FromUnitRaw(xv, i / (double)(n - 1))).ToList();
        var ys = Enumerable.Range(0, n).Select(i => FromUnitRaw(yv, i / (double)(n - 1))).ToList();
        var mean = new List<IReadOnlyList<double>>();
        foreach (var y in ys)
        {
            var row = new List<double>();
            foreach (var x in xs)
            {
                var p = new Dictionary<string, double>(fixedAt) { [xKey] = x, [yKey] = y };
                row.Add(fit.Sign * fit.Objective.Predict(Vec(d.Variables, p)).Mean);
            }
            mean.Add(row);
        }
        var points = d.Trials.Where(t => t.Params.ContainsKey(xKey) && t.Params.ContainsKey(yKey) && t.Status != "Skipped")
            .Select(t => new DoeSurfacePointDto(t.No, t.Params[xKey], t.Params[yKey], t.Result, t.Source, best?.No == t.No)).ToList();
        return new DoeSurfaceDto(xKey, yKey, xs, ys, mean, fixedAt.Where(kv => kv.Key != xKey && kv.Key != yKey).ToDictionary(kv => kv.Key, kv => kv.Value), points);
    }

    // 画图用：choice 变量按最小–最大连续取（图上是连续的）
    private static double FromUnitRaw(DoeVariableDto v, double u)
    {
        if (v.Kind == "choice")
        {
            var c = Sorted(v);
            return c.Length == 0 ? v.Current : c[0] + u * (c[^1] - c[0]);
        }
        return (v.Min ?? v.Current) + u * ((v.Max ?? v.Current) - (v.Min ?? v.Current));
    }

    // ================= 总结 =================

    /// <summary>模型算的最好点：预计结果最好的一组（有下限的，达到下限的概率要过半）。</summary>
    public static (Dictionary<string, double> Params, double Mean, double Std)? ModelBest(DoeDto d, int seed)
    {
        var fit = Fit(d, pending: false);
        if (fit == null) return null;
        var vars = d.Variables;
        var rng = new Random(seed);
        var cands = new List<double[]>();
        for (var i = 0; i < 3000; i++) cands.Add(vars.Select(_ => rng.NextDouble()).ToArray());
        foreach (var t in Counted(d).OrderByDescending(t => fit.Sign * t.Result!.Value).Take(3))
        {
            var c = Vec(vars, t.Params);
            cands.Add(c);
            for (var i = 0; i < 300; i++) cands.Add(c.Select(x => Math.Clamp(x + (rng.NextDouble() - 0.5) * 0.1, 0, 1)).ToArray());
        }
        (Dictionary<string, double> P, double M, double S)? best = null;
        foreach (var c in cands)
        {
            var p = new Dictionary<string, double>();
            for (var j = 0; j < vars.Count; j++) p[vars[j].Key] = FromUnit(vars[j], c[j]);
            if (!Allowed(d.Constraints, p)) continue;
            var u = Vec(vars, p);
            if (fit.Limits.Any(l => Phi((l.Gp.Predict(u).Mean - l.Metric.AtLeast!.Value) / Math.Max(l.Gp.Predict(u).Std, 1e-9)) < 0.5)) continue;
            var (m, s) = fit.Objective.Predict(u);
            if (best == null || m > best.Value.M) best = (p, m, s);
        }
        return best is { } b ? (b.P, fit.Sign * b.M, b.S) : null;
    }

    /// <summary>只动一个变量（其他放在 at）时预计结果怎么变。</summary>
    public static List<DoeCurveDto> Curves(DoeDto d, IReadOnlyDictionary<string, double> at, int n = 40)
    {
        var fit = Fit(d, pending: false);
        var list = new List<DoeCurveDto>();
        if (fit == null) return list;
        foreach (var v in d.Variables)
        {
            var xs = Enumerable.Range(0, n).Select(i => FromUnitRaw(v, i / (double)(n - 1))).ToList();
            var means = new List<double>();
            var stds = new List<double>();
            foreach (var x in xs)
            {
                var p = new Dictionary<string, double>(at) { [v.Key] = x };
                var (m, s) = fit.Objective.Predict(Vec(d.Variables, p));
                means.Add(fit.Sign * m);
                stds.Add(s);
            }
            list.Add(new DoeCurveDto(v.Key, xs, means, stds));
        }
        return list;
    }

    /// <summary>每个变量影响多大：它那条曲线的起伏占所有变量起伏之和的几成（按模型算，不是方差分解）。</summary>
    public static List<DoeInfluenceDto> Influence(IReadOnlyList<DoeCurveDto> curves)
    {
        var spans = curves.Select(c => (c.Key, Span: c.Mean.Count == 0 ? 0 : c.Mean.Max() - c.Mean.Min())).ToList();
        var sum = spans.Sum(x => x.Span);
        return spans.Select(x => new DoeInfluenceDto(x.Key, sum > 1e-12 ? x.Span / sum : 0, x.Span)).OrderByDescending(x => x.Share).ToList();
    }

    /// <summary>留一法：每次拿掉一个点、用别的点拟合，猜它的结果（最多看最后 40 次；少于 4 次不算）。</summary>
    public static List<DoeLooPointDto> LeaveOneOut(DoeDto d)
    {
        var done = Counted(d).OrderBy(t => t.No).TakeLast(40).ToList();
        var list = new List<DoeLooPointDto>();
        if (done.Count < 4) return list;
        var sign = d.Objective.Direction == "min" ? -1.0 : 1.0;
        foreach (var t in done)
        {
            var rest = done.Where(x => x.No != t.No).ToList();
            var gp = Gp.Fit(rest.Select(x => Vec(d.Variables, x.Params)).ToList(), rest.Select(x => sign * x.Result!.Value).ToList());
            list.Add(new DoeLooPointDto(t.No, t.Result!.Value, sign * gp.Predict(Vec(d.Variables, t.Params)).Mean));
        }
        return list;
    }

    /// <summary>两组参数算不算同一组（按每个变量的小数位）。</summary>
    public static bool Same(IReadOnlyList<DoeVariableDto> vars, IReadOnlyDictionary<string, double> a, IReadOnlyDictionary<string, double> b) =>
        vars.All(v => a.TryGetValue(v.Key, out var x) && b.TryGetValue(v.Key, out var y) && Math.Abs(x - y) <= Math.Pow(10, -Math.Clamp(v.Decimals, 0, 6)) / 2 + 1e-9);

    public static string Fmt(double v, int decimals) => v.ToString("F" + Math.Clamp(decimals, 0, 6), CultureInfo.InvariantCulture);
}
