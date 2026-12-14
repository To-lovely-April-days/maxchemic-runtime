// 每个驱动里写了选项的参数：选项的值都得是这个参数本来就能填的值，默认值得在选项里。
// 这样界面换成选项以后，发给设备的数和以前填数时一模一样，不会多出也不会少掉一种。
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using DevicePlugins.Devices;
using MaxChemical.Devices.Tests.Bench;
using Xunit;

namespace MaxChemical.Devices.Tests;

public class ParameterChoicesTests
{
    private static IEnumerable<(string Device, string Command, ParameterBase P)> All()
    {
        foreach (var (_, type) in DriverDiscovery.All.OrderBy(k => k.Key, StringComparer.Ordinal))
        {
            var d = (IDevice)Activator.CreateInstance(type)!;
            foreach (var c in d.Commands)
                foreach (var p in c.InputParameters?.Variables ?? new())
                    if (p.Choices.Count > 0) yield return (d.Name, c.Name, p);
        }
    }

    [Fact]
    public void Choices_only_offer_values_the_parameter_already_accepted()
    {
        var problems = new List<string>();
        var count = 0;
        foreach (var (device, command, p) in All())
        {
            count++;
            var where = $"{device} / {command} / {p.Name}";
            var values = p.Choices.Select(c => c.Value).ToList();
            if (values.Distinct().Count() != values.Count) problems.Add($"{where}：同一个值写了两遍");
            if (p.Choices.Select(c => c.Label).Distinct().Count() != values.Count) problems.Add($"{where}：两个选项写的是同一句话");
            if (p.Choices.Any(c => string.IsNullOrWhiteSpace(c.Label))) problems.Add($"{where}：有选项没写意思");

            switch (p)
            {
                case NumberParameter n:
                    foreach (var v in values)
                    {
                        var x = double.Parse(v, CultureInfo.InvariantCulture);
                        if (x < n.MinValue || x > n.MaxValue || x != Math.Floor(x)) problems.Add($"{where}：{v} 不在 {n.MinValue}–{n.MaxValue} 里");
                    }
                    var def = Convert.ToDouble(n.Value, CultureInfo.InvariantCulture).ToString(CultureInfo.InvariantCulture);
                    if (!values.Contains(def)) problems.Add($"{where}：默认值 {def} 不在选项里");
                    break;
                case BooleanParameter:
                    if (!values.OrderBy(v => v).SequenceEqual(new[] { "false", "true" })) problems.Add($"{where}：开关的选项只能是 true / false");
                    break;
                default:
                    problems.Add($"{where}：这种参数不该带选项");
                    break;
            }
        }
        Assert.True(problems.Count == 0, string.Join("\n", problems));
        Assert.True(count > 50, $"只找到 {count} 个带选项的参数，少得不对");
    }

    // 读回来的值写了意思的（状态码 → 字）：每个数都得是设备真能回的数，同一个数不能有两种说法。
    // 和上面不一样的是：读回来的可以只写一部分（没写的数界面照旧显示数）。
    [Fact]
    public void Read_back_meanings_only_name_values_the_device_can_return()
    {
        var problems = new List<string>();
        var count = 0;
        foreach (var (_, type) in DriverDiscovery.All.OrderBy(k => k.Key, StringComparer.Ordinal))
        {
            var d = (IDevice)Activator.CreateInstance(type)!;
            foreach (var c in d.Commands)
                foreach (var p in c.OutputParameters?.Variables ?? new())
                {
                    if (p.Choices.Count == 0) continue;
                    count++;
                    var where = $"{d.Name} / {c.Name} / {p.Name}";
                    var values = p.Choices.Select(x => x.Value).ToList();
                    if (values.Distinct().Count() != values.Count) problems.Add($"{where}：同一个值写了两遍");
                    if (p.Choices.Any(x => string.IsNullOrWhiteSpace(x.Label))) problems.Add($"{where}：有值没写意思");
                    switch (p)
                    {
                        case NumberParameter n:
                            foreach (var v in values)
                            {
                                var x = double.Parse(v, CultureInfo.InvariantCulture);
                                if (x < n.MinValue || x > n.MaxValue || x != Math.Floor(x)) problems.Add($"{where}：{v} 不在 {n.MinValue}–{n.MaxValue} 里");
                            }
                            break;
                        case BooleanParameter:
                            if (!values.OrderBy(v => v).SequenceEqual(new[] { "false", "true" })) problems.Add($"{where}：开关只能写 true / false 两边");
                            break;
                        default:
                            problems.Add($"{where}：这种值不该带意思");
                            break;
                    }
                }

        }
        Assert.True(problems.Count == 0, string.Join("\n", problems));
        Assert.True(count > 40, $"只找到 {count} 个写了意思的读回值，少得不对");
    }
}
