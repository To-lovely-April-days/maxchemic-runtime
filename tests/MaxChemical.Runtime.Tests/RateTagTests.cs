using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Loops;
using MaxChemical.Runtime.Core.Tags;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Time.Testing;
using Xunit;

namespace MaxChemical.Runtime.Tests;

/// <summary>回路测「一个读数的变化速度」：电子秤只有重量，进料流速 = 重量每分钟少多少。</summary>
public class RateTagTests
{
    [Fact]
    public void 重量匀速往下掉_算出来的就是那个速度_带噪声也差不多()
    {
        var e = new RateEstimator(30);
        var t = DateTimeOffset.Parse("2026-12-12T10:00:00+08:00");
        var random = new Random(5);
        Assert.Null(e.PerMinute());
        for (var i = 0; i <= 40; i++)
        {
            // 每分钟少 20 g，秤一格 0.1 g 的跳动
            e.Add(t.AddSeconds(i), 5000 - 20.0 / 60 * i + (random.NextDouble() - 0.5) * 0.2);
            if (i < 10) Assert.Null(e.PerMinute());      // 不到半个窗口：先不说
        }
        Assert.InRange(e.PerMinute()!.Value, -20.6, -19.4);
    }

    private static ControlLoopDefinition Loop(double? window, bool invert = true) =>
        new("feed", "进料流速", RateTagService.RateTagOf("scale1.CurrentWeight"), "pump1", "SetSpeed", "speed", "pid", 1, 0, 0, false, 1, 0, 100, null, 0, "hold")
        {
            MeasureSourceTag = window == null ? null : "scale1.CurrentWeight", RateWindowSeconds = window, RateInvert = invert,
        };

    [Fact]
    public void 把变化速度当读数发出去_减少算正_数据不够和设备掉线时标成不能用()
    {
        var time = new FakeTimeProvider(DateTimeOffset.Parse("2026-12-12T10:00:00+08:00"));
        var tags = new TagStore(new Support.TestOptions<TagOptions>(new TagOptions()));
        var loops = new List<ControlLoopDefinition> { Loop(20) };
        var service = new RateTagService(tags, () => loops, NullLogger<RateTagService>.Instance, time);
        void Weigh(double grams, TagQuality q = TagQuality.Good) => tags.Write("scale1.CurrentWeight", grams, time.GetLocalNow(), q, new TagMeta("scale1", "当前重量", "g"));

        Weigh(5000);
        service.Tick();
        var rate = tags.Get("scale1.CurrentWeight.rate")!;
        Assert.Equal(TagQuality.Bad, rate.Quality);      // 才一个点
        Assert.Equal("g/min", rate.Unit);
        Assert.Equal("当前重量 变化速度", rate.DisplayName);

        for (var i = 1; i <= 25; i++)
        {
            time.Advance(TimeSpan.FromSeconds(1));
            Weigh(5000 - 0.5 * i);                       // 每秒少 0.5 g = 每分钟 30 g
            service.Tick();
        }
        rate = tags.Get("scale1.CurrentWeight.rate")!;
        Assert.Equal(TagQuality.Good, rate.Quality);
        Assert.InRange(Convert.ToDouble(rate.Value), 29.9, 30.1);   // 减少算正

        time.Advance(TimeSpan.FromSeconds(1));
        Weigh(0, TagQuality.Bad);                        // 秤掉线
        service.Tick();
        Assert.Equal(TagQuality.Bad, tags.Get("scale1.CurrentWeight.rate")!.Quality);

        // 项目里不再有这个回路：不再算（原来发出去的那个读数留着，不再更新）
        loops.Clear();
        service.Tick();
    }

    [Fact]
    public async Task 项目存档里写了平均多久_回路测的就是变化速度那个读数()
    {
        await using var h = new Support.Harness();
        h.Devices.Add("pump1").Command("SetSpeed", null, "speed");
        var node = System.Text.Json.Nodes.JsonNode.Parse(Support.Mcp.Project(new[] { "pump1" }, Support.Mcp.Logic("s", "RegulateStart", new() { ["LoopId"] = "feed", ["Target"] = "20" })))!;
        node["ControlLoops"] = System.Text.Json.JsonSerializer.SerializeToNode(new[] { new Dictionary<string, object?>
        {
            ["Id"] = "feed", ["Name"] = "进料流速", ["MeasureTag"] = "scale1.CurrentWeight", ["MeasureRateWindowSeconds"] = 30.0, ["MeasureRateInvert"] = true,
            ["OutputDeviceId"] = "pump1", ["OutputCommand"] = "SetSpeed", ["OutputParameter"] = "speed", ["Algorithm"] = "pid", ["Kp"] = 1.0,
            ["PeriodSeconds"] = 1.0, ["OutputMin"] = 0.0, ["OutputMax"] = 100.0, ["SafeOutput"] = 0.0, ["OnPause"] = "hold",
        } });
        var d = await h.DeployAsync(node.ToJsonString());
        Assert.True(d.CanRun, string.Join("；", d.Diagnostics.Select(x => x.Message)));
        var loop = Assert.Single(h.Runtime.GetDeployedArchive()!.ControlLoops);
        Assert.Equal("scale1.CurrentWeight.rate", loop.MeasureTag);
        Assert.Equal("scale1.CurrentWeight", loop.MeasureSourceTag);
        Assert.True(loop.RateInvert);
    }
}
