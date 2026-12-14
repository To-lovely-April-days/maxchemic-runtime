// 读回来的状态值显示成字：驱动在读命令的输出上写了每个数的意思，采集成 Tag 时把这份意思带上。
using System.Collections.ObjectModel;
using DevicePlugins.Devices;
using MaxChemical.Contracts;
using MaxChemical.Runtime.Core.Tags;
using Xunit;

namespace MaxChemical.Runtime.Tests;

public class TagMeaningTests
{
    private sealed class Pump : Device
    {
        public Pump()
        {
            Commands.Add(new DeviceCommand
            {
                Name = "获取所有数据",
                OutputParameters = new DeviceParameters
                {
                    Variables = new ObservableCollection<ParameterBase>
                    {
                        new NumberParameter("FLOW", 0, 100, 0, "流量", true, "mL/min"),
                        new NumberParameter("MODE", 0, 3, 0, "运转模式 0传输 1定量", true).WithChoices((0, "传输"), (1, "定量")),
                        new BooleanParameter("RUNNING", false, "是否运行", true).WithLabels("运行中", "已停止"),
                        new BooleanParameter("FULL", false, "是否全速", true),
                    },
                },
                Action = _ => new DeviceParameters(),
            });
        }
        public override IReadOnlyList<CollectableParameter> CollectableParameters => new[]
        {
            new CollectableParameter("FLOW", "流量", "mL/min", "获取所有数据"),
            new CollectableParameter("MODE", "模式", "", "获取所有数据"),
            new CollectableParameter("RUN", "运行状态", "", "获取所有数据", "RUNNING"),
            new CollectableParameter("FULL", "全速", "", "获取所有数据"),
            new CollectableParameter("GONE", "没有的", "", "获取所有数据", "NOPE"),
        };
        protected override Task<bool> OnConnectAsync() => Task.FromResult(true);
        protected override Task<bool> OnDisconnectAsync() => Task.FromResult(true);
        protected override Task<bool> OnCheckConnectionAsync() => Task.FromResult(true);
    }

    private static string Show(IEnumerable<ParameterChoiceDto> c) => string.Join("|", c.Select(x => $"{x.Value}:{x.Label}"));

    [Fact]
    public void Sampled_value_takes_the_meaning_written_on_its_source_output()
    {
        var pump = new Pump();
        var by = pump.CollectableParameters.ToDictionary(c => c.Name);

        Assert.Empty(DeviceTagBridge.SampleMeaning(pump, by["FLOW"]));                       // 真正的数：不带
        Assert.Equal("0:传输|1:定量", Show(DeviceTagBridge.SampleMeaning(pump, by["MODE"])));
        // 开关采集成 1 / 0：驱动写了两边叫什么就用它，没写就是「是 / 否」
        Assert.Equal("1:运行中|0:已停止", Show(DeviceTagBridge.SampleMeaning(pump, by["RUN"])));
        Assert.Equal("1:是|0:否", Show(DeviceTagBridge.SampleMeaning(pump, by["FULL"])));
        Assert.Empty(DeviceTagBridge.SampleMeaning(pump, by["GONE"]));
    }

    [Fact]
    public void Tag_keeps_its_meaning_until_told_otherwise()
    {
        var tags = new TagStore(new Support.TestOptions<TagOptions>(new TagOptions()));
        var now = DateTimeOffset.Now;
        var meaning = new[] { new ParameterChoiceDto("0", "传输"), new ParameterChoiceDto("1", "定量") };

        tags.Write("p1.MODE", 1d, now, TagQuality.Good, new TagMeta("p1", "模式", "", null, meaning));
        Assert.Equal("0:传输|1:定量", Show(tags.Get("p1.MODE")!.Choices!));

        // 后面不带说明的写入不会把意思冲掉
        tags.Write("p1.MODE", 0d, now.AddSeconds(1), TagQuality.Good, new TagMeta("p1"));
        Assert.Equal(2, tags.Get("p1.MODE")!.Choices!.Count);

        tags.Write("p1.FLOW", 1.5, now, TagQuality.Good, new TagMeta("p1", "流量", "mL/min"));
        Assert.Null(tags.Get("p1.FLOW")!.Choices);
    }
}
