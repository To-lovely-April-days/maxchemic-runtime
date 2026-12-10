using System.Globalization;
using MaxChemical.Contracts;

namespace MaxChemical.Runtime.Core.Flows;

/// <summary>表达式求值时能看到的东西：变量、设备命令的最近输出、设备显示名。</summary>
public interface IExpressionScope
{
    bool TryGetVariable(string name, out object? value);

    /// <summary>最近一次执行过的命令输出里名叫 variable 的值。deviceIds 为 null 表示任何设备；有多条时取最近的。</summary>
    bool TryGetCommandOutput(IReadOnlyCollection<string>? deviceIds, string command, string variable, out object? value);

    /// <summary>那个输出是什么时候读到的（判断读数旧没旧）。</summary>
    bool TryGetCommandOutputTime(IReadOnlyCollection<string>? deviceIds, string command, string variable, out DateTimeOffset at) { at = default; return false; }

    /// <summary>画布显示名（「泵#1」）→ 设备 ID。</summary>
    string? DeviceIdByDisplayName(string displayName);

    /// <summary>显示名以「基础名#」开头的设备（用户只写了「泵」没写编号时模糊匹配）。</summary>
    IReadOnlyCollection<string> DeviceIdsByBaseName(string baseName);
}

/// <summary>
/// 条件和值的求值（架构 4.4.3），完整沿用旧引擎的写法和规则：
/// ${name} / $name 是变量；带点的先当设备输出（设备名.命令.输出 或 命令.输出），再当 custom.变量；
/// 否则看是不是变量名；都不是就当常量（true/false、null、'字符串'、整数、小数，其它原样当字符串）。
/// </summary>
public static class ExpressionEvaluator
{
    public static object? Resolve(string? operand, IExpressionScope scope)
    {
        if (string.IsNullOrWhiteSpace(operand)) return null;
        operand = operand.Trim();

        if (operand.StartsWith("${", StringComparison.Ordinal) && operand.EndsWith('}'))
            return ResolveVariable(operand[2..^1], scope);
        if (operand.StartsWith('$'))
            return ResolveVariable(operand[1..], scope);

        if (operand.Contains('.'))
        {
            var output = ResolveDeviceOutput(operand, scope);
            if (output != null) return output;

            if (operand.StartsWith("custom.", StringComparison.OrdinalIgnoreCase) && scope.TryGetVariable(operand[7..], out var custom))
                return custom;
        }

        if (scope.TryGetVariable(operand, out var v)) return v;
        return ParseConstant(operand);
    }

    private static object? ResolveVariable(string name, IExpressionScope scope)
    {
        var actual = ExtractActualVariableName(name);
        if (scope.TryGetVariable(actual, out var v)) return v;
        if (actual != name && scope.TryGetVariable(name, out var raw)) return raw;
        return ResolveDeviceOutput(name, scope);
    }

    /// <summary>设备名.命令.输出（输出名里可以再有点）或 命令.输出。找不到返回 null。</summary>
    private static object? ResolveDeviceOutput(string path, IExpressionScope scope)
    {
        var parts = path.Split('.');
        if (parts.Length < 2) return null;

        if (parts.Length == 2)
            return scope.TryGetCommandOutput(null, parts[0], parts[1], out var any) ? any : null;

        var display = parts[0];
        var command = parts[1];
        var variable = string.Join(".", parts.Skip(2));
        var deviceId = scope.DeviceIdByDisplayName(display);
        if (string.IsNullOrEmpty(deviceId)) return null;

        if (scope.TryGetCommandOutput(new[] { deviceId }, command, variable, out var value)) return value;

        // 只写了基础名（「泵」）：在「泵#1」「泵#2」……里找最近执行过的
        if (!display.Contains('#'))
        {
            var ids = scope.DeviceIdsByBaseName(display);
            if (ids.Count > 0 && scope.TryGetCommandOutput(ids, command, variable, out var loose)) return loose;
        }
        return null;
    }

    /// <summary>${x} → x，$x → x，custom.x → x，设备名.命令.输出 → 输出，a.b → b。</summary>
    public static string ExtractActualVariableName(string input)
    {
        if (string.IsNullOrWhiteSpace(input)) return "";
        input = input.Trim();
        if (input.StartsWith("${", StringComparison.Ordinal) && input.EndsWith('}')) return input[2..^1].Trim();
        if (input.StartsWith('$')) return input[1..].Trim();
        if (input.Contains('.'))
        {
            var parts = input.Split('.');
            if (parts[0].Equals("custom", StringComparison.OrdinalIgnoreCase)) return string.Join(".", parts.Skip(1));
            if (parts.Length >= 3) return string.Join(".", parts.Skip(2));
            return parts[^1];
        }
        return input;
    }

    public static object? ParseConstant(string value)
    {
        value = value.Trim();
        if (value.Equals("true", StringComparison.OrdinalIgnoreCase)) return true;
        if (value.Equals("false", StringComparison.OrdinalIgnoreCase)) return false;
        if (value.Equals("null", StringComparison.OrdinalIgnoreCase)) return null;
        if (value.Length >= 2 && ((value[0] == '\'' && value[^1] == '\'') || (value[0] == '"' && value[^1] == '"')))
            return value[1..^1];
        if (int.TryParse(value, NumberStyles.Integer, CultureInfo.InvariantCulture, out var i)) return i;
        if (double.TryParse(value, NumberStyles.Float | NumberStyles.AllowThousands, CultureInfo.InvariantCulture, out var d)) return d;
        return value;
    }

    // ---- 条件 ----

    /// <summary>
    /// 这个操作数求值时读的是哪个设备输出（和 Resolve 走同一条路：$x / ${x} 先当变量，带点的先当设备输出，
    /// 「设备名.命令.读回名」找不到就按基础名「泵」→「泵#1」…，两段「命令.读回名」是任何设备）。不是设备输出返回 null。
    /// 返回几组候选的设备（按 Resolve 先试的先后），找第一组有输出的。
    /// </summary>
    internal static (List<IReadOnlyCollection<string>?> DeviceSets, string Command, string Variable, string Label)? OutputSource(string? operand, IExpressionScope scope)
    {
        if (string.IsNullOrWhiteSpace(operand)) return null;
        var t = operand.Trim();
        if (t.StartsWith("${", StringComparison.Ordinal) && t.EndsWith('}')) t = t[2..^1];
        else if (t.StartsWith('$')) t = t[1..];
        else if (!t.Contains('.')) return null;                       // 普通的变量名 / 常数
        if (operand.Trim().StartsWith('$'))
        {
            // $x / ${x}：先当变量（有这个变量就不是设备读数）
            var actual = ExtractActualVariableName(t);
            if (scope.TryGetVariable(actual, out _) || (actual != t && scope.TryGetVariable(t, out _))) return null;
        }
        var parts = t.Split('.');
        if (parts.Length < 2) return null;
        if (parts.Length == 2) return (new List<IReadOnlyCollection<string>?> { null }, parts[0], parts[1], $"{parts[1]}（{parts[0]}）");
        var display = parts[0];
        var variable = string.Join(".", parts.Skip(2));
        var sets = new List<IReadOnlyCollection<string>?>();
        if (scope.DeviceIdByDisplayName(display) is { } id) sets.Add(new[] { id });
        if (!display.Contains('#') && scope.DeviceIdsByBaseName(display) is { Count: > 0 } ids) sets.Add(ids);
        if (sets.Count == 0) return null;                              // 不是设备（Resolve 也会当成别的）
        return (sets, parts[1], variable, $"{variable}（{display}）");
    }

    /// <summary>一条条件（不算再加的）里旧了的读数：「T1（碳化硅#1）18 s 前读的」「…这次还没读过」。</summary>
    private static List<string> StaleIn(FlowCondition c, StaleRule rule, IExpressionScope scope, DateTimeOffset now)
    {
        var list = new List<string>();
        foreach (var operand in new[] { c.Left, c.Right })
        {
            if (OutputSource(operand, scope) is not { } src) continue;
            DateTimeOffset? at = null;
            foreach (var set in src.DeviceSets)
                if (scope.TryGetCommandOutputTime(set, src.Command, src.Variable, out var t)) { at = t; break; }
            if (at == null) list.Add($"{src.Label}这次还没读过");
            else if ((now - at.Value).TotalSeconds > rule.Seconds) list.Add($"{src.Label}{Math.Round((now - at.Value).TotalSeconds):0} s 前读的");
        }
        return list;
    }

    /// <summary>条件里旧了的读数（每一条都算上）。没设「读数旧了怎么办」返回空。</summary>
    public static List<string> StaleOperands(FlowCondition c, IExpressionScope scope, DateTimeOffset now)
    {
        if (c.Stale is not { } rule) return new List<string>();
        return new[] { c }.Concat(c.More ?? Array.Empty<FlowCondition>()).SelectMany(x => StaleIn(x, rule, scope, now)).Distinct().ToList();
    }

    /// <summary>
    /// 读数旧了按「不成立」算的求值：每一条单独看——用到旧读数的那条算不成立，别的照常算，再按且 / 或合起来
    /// （「或」里一条读数旧了、另一条成立，整个照样成立）。
    /// </summary>
    public static bool EvaluateStaleAsFalse(FlowCondition c, IExpressionScope scope, DateTimeOffset now)
    {
        var rule = c.Stale!;
        bool Clause(FlowCondition x) => StaleIn(x, rule, scope, now).Count == 0 && One(x, scope, out _, out _);
        var first = Clause(c);
        if (c.More is not { Count: > 0 } more) return first;
        var all = new List<bool> { first };
        all.AddRange(more.Select(Clause));
        return c.AnyOf ? all.Any(x => x) : all.All(x => x);
    }

    /// <summary>编译时看：这个操作数写的像不像设备读数（只看写法，不知道运行时有没有同名变量）。</summary>
    public static bool LooksLikeDeviceReading(string? operand)
    {
        if (string.IsNullOrWhiteSpace(operand)) return false;
        var t = operand.Trim();
        if (t.StartsWith("${", StringComparison.Ordinal) && t.EndsWith('}')) t = t[2..^1];
        else if (t.StartsWith('$')) return false;
        return t.Contains('.') && !t.StartsWith("custom.", StringComparison.OrdinalIgnoreCase);
    }

    public static bool Evaluate(FlowCondition condition, IExpressionScope scope)
        => Evaluate(condition, scope, out _, out _);

    public static bool Evaluate(FlowCondition condition, IExpressionScope scope, out object? left, out object? right)
    {
        var first = One(condition, scope, out left, out right);
        if (condition.More is not { Count: > 0 } more) return first;
        // 且 / 或：都算一遍（日志里的 left / right 是第一条的）
        var all = new List<bool> { first };
        foreach (var c in more) all.Add(One(c, scope, out _, out _));
        return condition.AnyOf ? all.Any(x => x) : all.All(x => x);
    }

    private static bool One(FlowCondition condition, IExpressionScope scope, out object? left, out object? right)
    {
        left = Resolve(condition.Left, scope);
        right = Resolve(condition.Right, scope);

        if (condition.Tolerance != ToleranceMode.None && condition.Operator is ConditionOperator.Equal or ConditionOperator.NotEqual)
            return EqualWithTolerance(left, right, condition.Operator == ConditionOperator.Equal, condition.Tolerance, condition.ToleranceValue);

        return Compare(left, condition.Operator, right);
    }

    public static bool Compare(object? left, ConditionOperator op, object? right)
    {
        switch (op)
        {
            case ConditionOperator.IsTrue: return Values.ToBool(left, false);
            case ConditionOperator.IsFalse: return !Values.ToBool(left, false);
            case ConditionOperator.IsEmpty: return left == null || string.IsNullOrWhiteSpace(Values.Format(left));
            case ConditionOperator.IsNotEmpty: return left != null && !string.IsNullOrWhiteSpace(Values.Format(left));
        }

        if (left == null || right == null)
        {
            return op switch
            {
                ConditionOperator.Equal => left == null && right == null,
                ConditionOperator.NotEqual => !(left == null && right == null),
                _ => false,
            };
        }

        return op switch
        {
            ConditionOperator.Equal => AreEqual(left, right),
            ConditionOperator.NotEqual => !AreEqual(left, right),
            ConditionOperator.GreaterThan => CompareValues(left, right) > 0,
            ConditionOperator.GreaterThanOrEqual => CompareValues(left, right) >= 0,
            ConditionOperator.LessThan => CompareValues(left, right) < 0,
            ConditionOperator.LessThanOrEqual => CompareValues(left, right) <= 0,
            ConditionOperator.Contains => Text(left).Contains(Text(right), StringComparison.OrdinalIgnoreCase),
            ConditionOperator.NotContains => !Text(left).Contains(Text(right), StringComparison.OrdinalIgnoreCase),
            ConditionOperator.StartsWith => Text(left).StartsWith(Text(right), StringComparison.OrdinalIgnoreCase),
            ConditionOperator.EndsWith => Text(left).EndsWith(Text(right), StringComparison.OrdinalIgnoreCase),
            _ => false,
        };
    }

    private static string Text(object? v) => v == null ? "" : Values.Format(v);

    private static bool AreEqual(object left, object right)
    {
        if (left.GetType() == right.GetType()) return left.Equals(right);
        if (Values.TryToDouble(left, out var l) && Values.TryToDouble(right, out var r)) return Math.Abs(l - r) < 0.0000001;
        return Text(left).Equals(Text(right), StringComparison.OrdinalIgnoreCase);
    }

    private static int CompareValues(object left, object right)
    {
        if (Values.TryToDouble(left, out var l) && Values.TryToDouble(right, out var r)) return l.CompareTo(r);
        return string.Compare(Text(left), Text(right), StringComparison.OrdinalIgnoreCase);
    }

    /// <summary>数值容差比较（只用于 == / !=）。任一边不是数字时退回字符串比较（区分大小写），不看容差。</summary>
    private static bool EqualWithTolerance(object? left, object? right, bool isEqual, ToleranceMode mode, double tolerance)
    {
        if (Values.TryToDouble(left, out var l) && Values.TryToDouble(right, out var r))
        {
            var effective = mode switch
            {
                ToleranceMode.Absolute => Math.Max(0, tolerance),
                ToleranceMode.Relative => Math.Max(0, tolerance) * Math.Abs(r),
                _ => 0.0,
            };
            var equal = Math.Abs(l - r) <= effective;
            return isEqual ? equal : !equal;
        }
        var strEqual = string.Equals(left == null ? "" : Values.Format(left), right == null ? "" : Values.Format(right), StringComparison.Ordinal);
        return isEqual ? strEqual : !strEqual;
    }

    /// <summary>显示用：「温度 >= 80」。</summary>
    public static string Describe(FlowCondition c)
    {
        var first = DescribeOne(c);
        if (c.More is not { Count: > 0 } more) return first;
        return string.Join(c.AnyOf ? " 或 " : " 且 ", new[] { first }.Concat(more.Select(DescribeOne)));
    }

    private static string DescribeOne(FlowCondition c)
    {
        var op = c.Operator switch
        {
            ConditionOperator.Equal => "==",
            ConditionOperator.NotEqual => "!=",
            ConditionOperator.GreaterThan => ">",
            ConditionOperator.GreaterThanOrEqual => ">=",
            ConditionOperator.LessThan => "<",
            ConditionOperator.LessThanOrEqual => "<=",
            ConditionOperator.Contains => "包含",
            ConditionOperator.NotContains => "不包含",
            ConditionOperator.StartsWith => "开头是",
            ConditionOperator.EndsWith => "结尾是",
            ConditionOperator.IsTrue => "为真",
            ConditionOperator.IsFalse => "为假",
            ConditionOperator.IsEmpty => "为空",
            ConditionOperator.IsNotEmpty => "不为空",
            _ => c.Operator.ToString(),
        };
        return c.Operator is ConditionOperator.IsTrue or ConditionOperator.IsFalse or ConditionOperator.IsEmpty or ConditionOperator.IsNotEmpty
            ? $"{c.Left} {op}"
            : $"{c.Left} {op} {c.Right}";
    }

    // ---- 设置变量的类型转换（旧引擎 ConvertToType） ----

    public static object? ConvertTo(object? value, string typeName)
    {
        if (value == null) return null;
        var text = Values.Format(value);
        switch (typeName.Trim())
        {
            case "String": case "System.String":
                return text;
            case "Number": case "Double": case "System.Double":
                return double.TryParse(text, NumberStyles.Float | NumberStyles.AllowThousands, CultureInfo.InvariantCulture, out var d) ? d : 0.0;
            case "Integer": case "Int": case "Int32": case "System.Int32":
                return int.TryParse(text, NumberStyles.Integer, CultureInfo.InvariantCulture, out var i) ? i : 0;
            case "Boolean": case "Bool": case "System.Boolean":
                if (value is bool b) return b;
                if (bool.TryParse(text, out var pb)) return pb;
                if (double.TryParse(text, NumberStyles.Float, CultureInfo.InvariantCulture, out var num)) return num != 0;
                return !string.IsNullOrWhiteSpace(text);
            case "DateTime": case "System.DateTime":
                if (value is DateTime dt) return dt;
                if (value is DateTimeOffset dto) return dto.LocalDateTime;
                return DateTime.TryParse(text, CultureInfo.CurrentCulture, DateTimeStyles.None, out var pd) ? pd : DateTime.Now;
            default:
                return value;
        }
    }
}
