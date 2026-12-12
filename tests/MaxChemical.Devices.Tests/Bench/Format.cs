using System.Collections;
using System.Globalization;
using DevicePlugins.Devices;

namespace MaxChemical.Devices.Tests.Bench;

internal static class Format
{
    public static string Value(object? v) => v switch
    {
        null => "null",
        string s => "\"" + s.Replace("\r", "\\r").Replace("\n", "\\n") + "\"",
        bool b => b ? "true" : "false",
        double d => d.ToString("R", CultureInfo.InvariantCulture),
        float f => f.ToString("R", CultureInfo.InvariantCulture),
        decimal m => m.ToString(CultureInfo.InvariantCulture),
        DateTime or DateTimeOffset => "<时间>",
        TimeSpan t => t.ToString("c", CultureInfo.InvariantCulture),
        Enum e => e.ToString(),
        IFormattable f => f.ToString(null, CultureInfo.InvariantCulture),
        IEnumerable list => "[" + string.Join(", ", list.Cast<object?>().Select(Value)) + "]",
        _ => v.ToString() ?? "",
    };

    public static string Parameters(DeviceParameters? p)
    {
        var vars = p?.Variables;
        if (vars == null || vars.Count == 0) return "（无）";
        // 有的命令（温湿度箱「设置定时启动时间」）年月日的默认值是「今天」，原样写进基线的话过一天就对不上（2026-12-12 就这样红了一次）。
        // Year、Month、Day 三个都在、又正好都是今天时，这三个写成 <今天>；只有一部分碰巧一样的（比如写死的 2026 年 1 月 1 日）照原样写。
        var now = DateTime.Now;
        var today = Is(vars, "Year", now.Year) && Is(vars, "Month", now.Month) && Is(vars, "Day", now.Day);
        return string.Join("; ", vars.Select(v => $"{v.Name}={(today && v.Name is "Year" or "Month" or "Day" ? "<今天>" : Value(v.Value))}"));
    }

    private static bool Is(IEnumerable<ParameterBase> vars, string name, int expected)
    {
        var value = vars.FirstOrDefault(v => v.Name == name)?.Value;
        if (value is not IConvertible c || value is string or bool) return false;
        try { return Math.Abs(c.ToDouble(CultureInfo.InvariantCulture) - expected) < 1e-9; }
        catch (Exception ex) when (ex is FormatException or InvalidCastException or OverflowException) { return false; }
    }

    public static DeviceParameters Clone(DeviceParameters? p)
    {
        var clone = new DeviceParameters();
        if (p?.Variables == null) return clone;
        foreach (var v in p.Variables)
            clone.Variables.Add((ParameterBase)v.Clone());
        return clone;
    }
}
