using System.Collections.ObjectModel;
using System.Globalization;
using DevicePlugins.Devices;

namespace MaxChemical.Runtime.Core.Flows;

/// <summary>
/// 命令参数：驱动命令的参数模板 + 节点上的覆盖值 → 这次执行用的参数副本。
/// 规则照搬旧引擎 BuildEffectiveParametersForNode：覆盖值是字符串，按参数类型解析，解析不了用模板默认值。
/// 覆盖值是字面量，不做变量替换（旧引擎也不做）。
/// </summary>
public static class CommandParameters
{
    public static DeviceParameters Build(DeviceCommand command, IReadOnlyDictionary<string, string> overrides)
    {
        var result = new DeviceParameters { Variables = new ObservableCollection<ParameterBase>() };
        var defs = command.InputParameters?.Variables;
        if (defs == null || defs.Count == 0) return result;

        foreach (var def in defs)
        {
            if (def == null) continue;
            overrides.TryGetValue(def.Name, out var ov);
            ParameterBase clone = def switch
            {
                StringParameter sp => new StringParameter(sp.Name, ov ?? sp.Value?.ToString() ?? "", sp.HelpText, unit: sp.Unit)
                {
                    MaxLength = sp.MaxLength,
                    Options = new ObservableCollection<string>(sp.Options ?? new ObservableCollection<string>()),
                },
                NumberParameter np => new NumberParameter(np.Name, np.MinValue, np.MaxValue, Number(np, ov), np.HelpText, unit: np.Unit)
                {
                    DecimalPlaces = np.DecimalPlaces,
                },
                BooleanParameter bp => new BooleanParameter(bp.Name, Bool(bp, ov), bp.HelpText, unit: bp.Unit),
                EnumParameter ep => new EnumParameter(ep.Name, ep.EnumType, EnumValue(ep, ov), ep.HelpText, unit: ep.Unit),
                _ => new StringParameter(def.Name, ov ?? def.Value?.ToString() ?? "", def.HelpText),
            };
            result.Variables.Add(clone);
        }
        return result;
    }

    private static double Number(NumberParameter t, string? ov)
    {
        var fallback = t.Value is double dv ? dv : 0d;
        if (string.IsNullOrWhiteSpace(ov)) return fallback;
        return TryParseNumber(ov, out var v) ? v : fallback;
    }

    private static bool Bool(BooleanParameter t, string? ov)
    {
        var fallback = t.Value is bool bv && bv;
        if (string.IsNullOrWhiteSpace(ov)) return fallback;
        return TryParseBool(ov, out var b) ? b : fallback;
    }

    private static object EnumValue(EnumParameter t, string? ov)
    {
        var fallback = t.Value ?? Enum.GetValues(t.EnumType).GetValue(0)!;
        if (string.IsNullOrWhiteSpace(ov)) return fallback;
        return TryParseEnum(t.EnumType, ov, out var e) ? e : fallback;
    }

    /// <summary>先按不变区域（1.23），再按当前区域（1,23）。</summary>
    public static bool TryParseNumber(string s, out double value)
        => double.TryParse(s, NumberStyles.Float | NumberStyles.AllowThousands, CultureInfo.InvariantCulture, out value)
           || double.TryParse(s, NumberStyles.Float | NumberStyles.AllowThousands, CultureInfo.CurrentCulture, out value);

    public static bool TryParseBool(string s, out bool value)
    {
        if (bool.TryParse(s, out value)) return true;
        switch (s)
        {
            case "1": case "是": value = true; return true;
            case "0": case "否": value = false; return true;
            default: return false;
        }
    }

    /// <summary>旧引擎：整数按 Enum.ToObject（不检查是否定义），否则按名字（不区分大小写）。</summary>
    public static bool TryParseEnum(Type enumType, string s, out object value)
    {
        value = null!;
        try
        {
            if (int.TryParse(s, NumberStyles.Integer, CultureInfo.InvariantCulture, out var i))
            {
                value = Enum.ToObject(enumType, i);
                return true;
            }
            if (Enum.TryParse(enumType, s, ignoreCase: true, out var parsed) && parsed != null)
            {
                value = parsed;
                return true;
            }
            return false;
        }
        catch (ArgumentException)
        {
            return false;
        }
    }

    /// <summary>输出参数 → 名字到值（检查点、推送、表达式求值用）。</summary>
    public static Dictionary<string, object?> ToDictionary(DeviceParameters? p)
    {
        var d = new Dictionary<string, object?>(StringComparer.Ordinal);
        if (p?.Variables == null) return d;
        foreach (var v in p.Variables)
        {
            if (v == null || string.IsNullOrEmpty(v.Name)) continue;
            d[v.Name] = v.Value is Enum e ? e.ToString() : v.Value;
        }
        return d;
    }

    /// <summary>日志用：参数集合转成一行文本。</summary>
    public static string Format(DeviceParameters? p)
    {
        if (p?.Variables == null || p.Variables.Count == 0) return "(none)";
        return string.Join(", ", p.Variables.Where(v => v != null).Select(v => v switch
        {
            NumberParameter np when np.Value is double d => $"{np.Name}={d.ToString($"F{Math.Max(0, np.DecimalPlaces)}", CultureInfo.InvariantCulture)}",
            BooleanParameter bp => $"{bp.Name}={(bp.Value is true ? "true" : "false")}",
            StringParameter sp => $"{sp.Name}=\"{sp.Value}\"",
            _ => $"{v.Name}={v.Value}",
        }));
    }
}
