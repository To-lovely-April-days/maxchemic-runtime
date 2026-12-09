using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Flows;

namespace MaxChemical.Runtime.Tests;

public class ExpressionTests
{
    private sealed class Scope : IExpressionScope
    {
        public Dictionary<string, object?> Vars { get; } = new();
        public List<(string Device, string Command, string Var, object? Value)> Outputs { get; } = new();
        public Dictionary<string, string> Names { get; } = new() { ["泵#1"] = "pump1", ["泵#2"] = "pump2" };

        public bool TryGetVariable(string name, out object? value) => Vars.TryGetValue(name, out value);

        public bool TryGetCommandOutput(IReadOnlyCollection<string>? deviceIds, string command, string variable, out object? value)
        {
            foreach (var o in Enumerable.Reverse(Outputs))
            {
                if (o.Command == command && o.Var == variable && (deviceIds == null || deviceIds.Contains(o.Device)))
                {
                    value = o.Value;
                    return true;
                }
            }
            value = null;
            return false;
        }

        public string? DeviceIdByDisplayName(string displayName) => Names.TryGetValue(displayName, out var id) ? id : displayName == "泵" ? "pump-base" : null;
        public IReadOnlyCollection<string> DeviceIdsByBaseName(string baseName) => Names.Where(p => p.Key.StartsWith(baseName + "#")).Select(p => p.Value).ToList();
    }

    [Fact]
    public void Resolves_variables_constants_and_device_outputs_like_the_old_engine()
    {
        var s = new Scope();
        s.Vars["x"] = 3;
        s.Vars["a.b"] = "raw";
        s.Outputs.Add(("pump1", "Read", "flow", 1.5));
        s.Outputs.Add(("pump2", "Read", "flow", 2.5));

        Assert.Equal(3, ExpressionEvaluator.Resolve("$x", s));
        Assert.Equal(3, ExpressionEvaluator.Resolve("${x}", s));
        Assert.Equal(3, ExpressionEvaluator.Resolve("custom.x", s));
        Assert.Equal(3, ExpressionEvaluator.Resolve("x", s));
        Assert.Equal("abc", ExpressionEvaluator.Resolve("'abc'", s));
        Assert.Equal(12, ExpressionEvaluator.Resolve("12", s));
        Assert.Equal(1.25, ExpressionEvaluator.Resolve("1.25", s));
        Assert.Equal(true, ExpressionEvaluator.Resolve("TRUE", s));
        Assert.Null(ExpressionEvaluator.Resolve("null", s));
        Assert.Equal("hello world", ExpressionEvaluator.Resolve("hello world", s));
        Assert.Equal(2.5, ExpressionEvaluator.Resolve("Read.flow", s));            // 命令.输出：最近一次
        Assert.Equal(1.5, ExpressionEvaluator.Resolve("泵#1.Read.flow", s));       // 设备名.命令.输出
        Assert.Equal(2.5, ExpressionEvaluator.Resolve("泵.Read.flow", s));         // 只写基础名：在 泵#1、泵#2 里找最近的
        Assert.Equal("raw", ExpressionEvaluator.Resolve("${a.b}", s));             // 提取名找不到时用原名
    }

    [Theory]
    [InlineData("10", ConditionOperator.GreaterThan, 9.5, true)]
    [InlineData("abc", ConditionOperator.Equal, "ABC", false)]   // 旧引擎：同类型直接 Equals（字符串区分大小写）
    [InlineData("abc", ConditionOperator.Equal, 5, false)]
    [InlineData("abc", ConditionOperator.Contains, "B", true)]
    [InlineData("3", ConditionOperator.Equal, 3, true)]
    [InlineData("b", ConditionOperator.LessThan, "a", false)]
    public void Compares_numbers_then_text(object left, ConditionOperator op, object right, bool expected)
        => Assert.Equal(expected, ExpressionEvaluator.Compare(left, op, right));

    [Fact]
    public void Null_only_equals_null_and_orders_are_false()
    {
        Assert.True(ExpressionEvaluator.Compare(null, ConditionOperator.Equal, null));
        Assert.False(ExpressionEvaluator.Compare(null, ConditionOperator.Equal, 0));
        Assert.True(ExpressionEvaluator.Compare(null, ConditionOperator.NotEqual, 0));
        Assert.False(ExpressionEvaluator.Compare(null, ConditionOperator.GreaterThan, 0));
        Assert.True(ExpressionEvaluator.Compare(null, ConditionOperator.IsEmpty, null));
        Assert.True(ExpressionEvaluator.Compare("是", ConditionOperator.IsTrue, null));
    }

    [Fact]
    public void Tolerance_applies_to_equality_of_numbers()
    {
        var s = new Scope();
        s.Vars["t"] = 79.6;
        Assert.True(ExpressionEvaluator.Evaluate(new FlowCondition("$t", ConditionOperator.Equal, "80", ToleranceMode.Absolute, 0.5), s));
        Assert.False(ExpressionEvaluator.Evaluate(new FlowCondition("$t", ConditionOperator.Equal, "80", ToleranceMode.Absolute, 0.3), s));
        Assert.True(ExpressionEvaluator.Evaluate(new FlowCondition("$t", ConditionOperator.Equal, "80", ToleranceMode.Relative, 0.01), s));
        Assert.True(ExpressionEvaluator.Evaluate(new FlowCondition("$t", ConditionOperator.NotEqual, "80", ToleranceMode.None), s));
    }

    [Theory]
    [InlineData("${speed}", "speed")]
    [InlineData("$speed", "speed")]
    [InlineData("custom.speed", "speed")]
    [InlineData("泵#1.Start.speed", "speed")]
    [InlineData("a.b", "b")]
    [InlineData("speed", "speed")]
    public void Extracts_variable_names(string input, string expected)
        => Assert.Equal(expected, ExpressionEvaluator.ExtractActualVariableName(input));

    [Theory]
    [InlineData("3.7", "Integer", 0)]
    [InlineData("3", "Integer", 3)]
    [InlineData("2.5", "Number", 2.5)]
    [InlineData("0", "Boolean", false)]
    [InlineData("x", "Boolean", true)]
    public void Converts_like_the_old_engine(string value, string type, object expected)
        => Assert.Equal(expected, ExpressionEvaluator.ConvertTo(value, type));
}
