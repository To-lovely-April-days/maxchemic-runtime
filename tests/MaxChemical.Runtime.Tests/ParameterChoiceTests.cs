// 参数的「几选一」选项：从说明里拆选项的规矩，和它怎么出现在接口里。
using System.Linq;
using DevicePlugins.Devices;
using Xunit;

namespace MaxChemical.Runtime.Tests;

public class ParameterChoiceTests
{
    private static string Show(string text, double min = 0, double max = 20)
        => string.Join("|", ParameterChoice.Parse(text, min, max).Select(c => $"{c.Value}:{c.Label}"));

    [Theory]
    [InlineData("0=本地 / 1=本地+远程 / 2=远程", "0:本地|1:本地+远程|2:远程")]
    [InlineData("0x0003:0=常开 / 1=常闭", "0:常开|1:常闭")]
    [InlineData("0 关闭 / 1 打开 / 2 翻转", "0:关闭|1:打开|2:翻转")]
    [InlineData("0 关闭 / 1 开启 / 2 翻转。写后仪器会自行保存", "0:关闭|1:开启|2:翻转")]
    [InlineData("0=PH,1=ORP,2=Cond,3=TDS,4=Sal,5=Res", "0:PH|1:ORP|2:Cond|3:TDS|4:Sal|5:Res")]
    [InlineData("0=1,1=0.1,2=0.01", "0:1|1:0.1|2:0.01")]
    [InlineData("0=自动温度补偿(ATC),1=手动温度补偿(MTC)", "0:自动温度补偿(ATC)|1:手动温度补偿(MTC)")]
    [InlineData("0=PH 1=MV 2=ORP 3=COND。只能切到仪器已启用的模式", "0:PH|1:MV|2:ORP|3:COND")]
    [InlineData("19200(编码 0) / 9600(编码 1) / 4800(编码 2)", "0:19200|1:9600|2:4800")]
    [InlineData("0 YZ1515x / 8 DG(6) / 15 DG(10)", "0:YZ1515x|8:DG(6)|15:DG(10)")]
    [InlineData("0=ppt,1=mg/L", "0:ppt|1:mg/L")]
    public void Parses_the_ways_drivers_write_options(string text, string expected)
        => Assert.Equal(expected, Show(text));

    [Theory]
    [InlineData("目标值")]                                   // 不是选项
    [InlineData("0=不锁定;5~20=锁定开启并设定秒数")]            // 带范围：是数，不是选项
    [InlineData("0x0010:0.0~10.0")]
    [InlineData("0x000A:1 或 2")]                            // 没写各是什么意思
    [InlineData("低精度酸度计:1=0.1 pH,2=0.01 pH;高精度酸度计:2=0.01 pH,3=0.001 pH")]  // 有一项拆不出来 → 整句不要
    [InlineData("0=关 / 0=开")]                              // 同一个数写了两遍
    [InlineData("0=关")]                                     // 只有一项
    [InlineData("")]
    public void Refuses_what_it_cannot_read_for_sure(string text)
        => Assert.Equal("", Show(text));

    [Fact]
    public void Refuses_a_value_outside_the_allowed_range()
        => Assert.Equal("", Show("0=关 / 1=开 / 2=翻转", 0, 1));

    [Fact]
    public void Number_with_choices_keeps_its_value_and_takes_a_short_name()
    {
        var p = new NumberParameter("TargetValue", 0, 1, 0, "0x0003:0=常开 / 1=常闭").WithChoices("0x0003:0=常开 / 1=常闭", ParameterChoice.NameOf("设置报警输出类型"));
        Assert.Equal("报警输出类型", p.Label);
        Assert.Equal(new[] { "0", "1" }, p.Choices.Select(c => c.Value));
        Assert.Equal(0d, p.Value);

        var clone = (NumberParameter)p.Clone();
        Assert.Equal(2, clone.Choices.Count);
        Assert.Equal("报警输出类型", clone.Label);
    }

    [Fact]
    public void Text_that_is_not_options_leaves_the_parameter_alone()
    {
        var p = new NumberParameter("TargetValue", 0, 10, 0, "0x0010:0.0~10.0").WithChoices("0x0010:0.0~10.0", "加载偏差");
        Assert.Empty(p.Choices);
        Assert.Null(p.Label);
    }

    [Fact]
    public void Switch_labels_say_what_on_and_off_mean()
    {
        var p = new BooleanParameter("LiftUp", true, "升降").WithLabels("抬起", "放下");
        Assert.Equal("true:抬起|false:放下", string.Join("|", p.Choices.Select(c => $"{c.Value}:{c.Label}")));
        Assert.Equal(2, ((BooleanParameter)p.Clone()).Choices.Count);
    }
}
