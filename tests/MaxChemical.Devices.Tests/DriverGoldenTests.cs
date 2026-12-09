using System.Runtime.CompilerServices;
using MaxChemical.Core;
using MaxChemical.Devices.Tests.Bench;
using Xunit;

namespace MaxChemical.Devices.Tests;

/// <summary>
/// 每个驱动的行为录像和基线（Golden/*.txt）比对。基线怎么录、对不上怎么办见 Golden/README.md。
/// </summary>
public class DriverGoldenTests
{
    public static IEnumerable<object[]> Cases() => DriverDiscovery.Cases();

    [Fact]
    public void 找到了驱动()
    {
        Assert.True(DriverDiscovery.All.Count >= 30, $"只找到 {DriverDiscovery.All.Count} 个驱动，测试输出目录里的驱动 dll 可能没拷全");
    }

    [Theory]
    [MemberData(nameof(Cases))]
    public async Task 驱动行为和基线一致(string driver, string mode)
    {
        var golden = Path.Combine(GoldenDir(), $"{driver}.{mode}.txt");
        var actualPath = Path.ChangeExtension(golden, ".actual.txt");

        string actual;
        if (DriverDiscovery.Unsafe.ContainsKey(driver))
        {
            // 原因不写进基线：改原因的措辞不该让比对失败
            actual = "## 跳过（会碰真实硬件，不在测试台里跑，原因见 DriverDiscovery.Unsafe）\n";
        }
        else
        {
            var type = DriverDiscovery.All[driver];
            actual = $"# {type.FullName}（{type.Assembly.GetName().Name}） 通信方式 {mode}\n\n"
                     + await DriverRunner.RunAsync(type, Enum.Parse<CommunicationMode>(mode));
        }
        actual = actual.Replace("\r\n", "\n");

        if (Environment.GetEnvironmentVariable("UPDATE_GOLDEN") == "1")
        {
            File.WriteAllText(golden, actual);
            if (File.Exists(actualPath)) File.Delete(actualPath);
            return;
        }

        if (!File.Exists(golden))
        {
            File.WriteAllText(actualPath, actual);
            Assert.Fail($"没有基线 {Path.GetFileName(golden)}。这次的结果写在 {actualPath}；确认没问题后用 UPDATE_GOLDEN=1 重新跑一遍来录基线。");
        }

        var expected = File.ReadAllText(golden).Replace("\r\n", "\n");
        var problem = Compare(expected, actual);
        if (problem == null)
        {
            if (File.Exists(actualPath)) File.Delete(actualPath);
            return;
        }

        File.WriteAllText(actualPath, actual);
        Assert.Fail($"{driver}（{mode}）{problem}\n完整结果：{actualPath}");
    }

    /// <summary>
    /// 按段比对。基线里标成不稳定的段落跳过；这次标成不稳定、基线里却是确定内容的段落，单独报「不稳定」，
    /// 和「行为变了」分开（前者多半是时机问题，换台机器或重跑可能就好；后者才是重构改坏了）。
    /// </summary>
    private static string? Compare(string expected, string actual)
    {
        var e = Sections(expected);
        var a = Sections(actual);
        if (!e.Select(s => s.Title).SequenceEqual(a.Select(s => s.Title)))
            return "的段落和基线不一样（命令多了 / 少了 / 顺序变了）：\n" + FirstDifference(expected, actual);

        for (int i = 0; i < e.Count; i++)
        {
            if (e[i].Body == a[i].Body) continue;
            if (e[i].Body.Trim() == DriverRunner.UnstableMarker) continue;
            if (a[i].Body.Trim() == DriverRunner.UnstableMarker)
                return $"的「{e[i].Title}」这次几遍运行结果不一样（不稳定），基线里是确定的。多半是时机问题，不一定是改坏了：重跑一次看看。";
            return $"的行为和基线不一样（{e[i].Title}）：\n{FirstDifference(e[i].Body, a[i].Body)}";
        }
        return null;
    }

    private static List<(string Title, string Body)> Sections(string text)
    {
        var result = new List<(string, string)>();
        string? title = null;
        var body = new System.Text.StringBuilder();
        foreach (var line in text.Split('\n'))
        {
            if (line.StartsWith("## "))
            {
                if (title != null) result.Add((title, body.ToString()));
                title = line[3..];
                body.Clear();
            }
            else if (title != null)
            {
                body.Append(line).Append('\n');
            }
            else
            {
                // 第一段之前的标题行（驱动类名、通信方式）也要比
                title = "（文件头）";
                body.Append(line).Append('\n');
            }
        }
        if (title != null) result.Add((title, body.ToString()));
        return result;
    }

    private static string FirstDifference(string expected, string actual)
    {
        var e = expected.Split('\n');
        var a = actual.Split('\n');
        for (int i = 0; i < Math.Max(e.Length, a.Length); i++)
        {
            var el = i < e.Length ? e[i] : "（没有这一行）";
            var al = i < a.Length ? a[i] : "（没有这一行）";
            if (el != al) return $"第 {i + 1} 行\n  基线：{el}\n  现在：{al}";
        }
        return "（只有行尾不同）";
    }

    private static string GoldenDir([CallerFilePath] string thisFile = "")
    {
        var dir = Path.Combine(Path.GetDirectoryName(thisFile)!, "Golden");
        Directory.CreateDirectory(dir);
        return dir;
    }
}
