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
        return string.Join("; ", vars.Select(v => $"{v.Name}={Value(v.Value)}"));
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
