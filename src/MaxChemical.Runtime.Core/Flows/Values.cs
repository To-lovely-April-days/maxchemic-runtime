using System.Globalization;

namespace MaxChemical.Runtime.Core.Flows;

/// <summary>
/// 存档属性值的宽松转换，沿用旧引擎的规则（SafeToBool、SafeToInt、ReadLoopType 等）：
/// 同一个属性在不同版本的存档里可能是字符串、数字或布尔。
/// </summary>
internal static class Values
{
    public static string? Str(IReadOnlyDictionary<string, object?> props, string key, string? fallback = null)
        => props.TryGetValue(key, out var v) && v != null ? Convert.ToString(v, CultureInfo.InvariantCulture) : fallback;

    public static bool Has(IReadOnlyDictionary<string, object?> props, string key) => props.ContainsKey(key);

    public static bool ToBool(object? val, bool fallback)
    {
        switch (val)
        {
            case bool b: return b;
            case int i: return i != 0;
            case long l: return l != 0;
            case double d: return d != 0.0;
            case float f: return f != 0.0f;
            case string s:
                s = s.Trim();
                if (bool.TryParse(s, out var r)) return r;
                if (s == "1" || s.Equals("是", StringComparison.OrdinalIgnoreCase) || s.Equals("yes", StringComparison.OrdinalIgnoreCase)) return true;
                if (s == "0" || s.Equals("否", StringComparison.OrdinalIgnoreCase) || s.Equals("no", StringComparison.OrdinalIgnoreCase)) return false;
                return fallback;
            default: return fallback;
        }
    }

    public static int ToInt(object? val, int fallback)
    {
        try
        {
            switch (val)
            {
                case null: return fallback;
                case int i: return i;
                case long l: return (int)l;
                case double d: return (int)d;
                case float f: return (int)f;
                case decimal m: return (int)m;
                case string s when int.TryParse(s.Trim(), NumberStyles.Integer, CultureInfo.InvariantCulture, out var p): return p;
                case string: return fallback;   // 旧引擎 SafeToInt：「10.5」这种字符串按默认值处理
                default: return Convert.ToInt32(val, CultureInfo.InvariantCulture);
            }
        }
        catch (Exception ex) when (ex is FormatException or InvalidCastException or OverflowException)
        {
            return fallback;
        }
    }

    public static double ToDouble(object? val, double fallback)
        => TryToDouble(val, out var d) ? d : fallback;

    /// <summary>旧引擎 TryConvertToDouble：数字类型、bool（1/0）、能按不变区域解析的字符串（允许千分位）。</summary>
    public static bool TryToDouble(object? val, out double result)
    {
        result = 0;
        switch (val)
        {
            case null: return false;
            case double d: result = d; return true;
            case float f: result = f; return true;
            case int i: result = i; return true;
            case long l: result = l; return true;
            case short sh: result = sh; return true;
            case byte by: result = by; return true;
            case uint ui: result = ui; return true;
            case ulong ul: result = ul; return true;
            case decimal m: result = (double)m; return true;
            case bool b: result = b ? 1 : 0; return true;
            default:
                return double.TryParse(Convert.ToString(val, CultureInfo.InvariantCulture), NumberStyles.Float | NumberStyles.AllowThousands, CultureInfo.InvariantCulture, out result);
        }
    }

    /// <summary>
    /// 读枚举：认名字（不区分大小写）、数字（按枚举顺序）、以及 aliases 里的别名。
    /// 旧程序存档时枚举属性没加字符串转换器，所以同一个属性有的存成名字，有的存成数字。
    /// </summary>
    public static bool TryEnum<T>(object? val, out T result, IReadOnlyDictionary<string, T>? aliases = null) where T : struct, Enum
    {
        result = default;
        if (val == null) return false;
        if (val is T t) { result = t; return true; }

        if (val is int or long or double)
        {
            var n = Convert.ToInt32(val, CultureInfo.InvariantCulture);
            if (Enum.IsDefined(typeof(T), n)) { result = (T)Enum.ToObject(typeof(T), n); return true; }
            return false;
        }

        var s = Convert.ToString(val, CultureInfo.InvariantCulture)?.Trim();
        if (string.IsNullOrEmpty(s)) return false;
        if (aliases != null && aliases.TryGetValue(s, out var a)) { result = a; return true; }
        if (int.TryParse(s, NumberStyles.Integer, CultureInfo.InvariantCulture, out var idx))
        {
            if (Enum.IsDefined(typeof(T), idx)) { result = (T)Enum.ToObject(typeof(T), idx); return true; }
            return false;
        }
        return Enum.TryParse(s, ignoreCase: true, out result) && Enum.IsDefined(typeof(T), result);
    }

    public static IReadOnlyList<string> ToStringList(object? val)
    {
        return val switch
        {
            null => Array.Empty<string>(),
            string s => s.Split(',').Select(x => x.Trim()).Where(x => x.Length > 0).ToList(),
            IEnumerable<object?> list => list.Select(o => Convert.ToString(o, CultureInfo.InvariantCulture))
                .Where(x => !string.IsNullOrWhiteSpace(x)).Select(x => x!.Trim()).ToList(),
            _ => Array.Empty<string>(),
        };
    }

    public static string Format(object? v) => v switch
    {
        null => "null",
        double d => d.ToString("G", CultureInfo.InvariantCulture),
        float f => f.ToString("G", CultureInfo.InvariantCulture),
        bool b => b ? "true" : "false",
        _ => Convert.ToString(v, CultureInfo.InvariantCulture) ?? "",
    };
}
