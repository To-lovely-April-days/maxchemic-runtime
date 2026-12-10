using System.Text;
using MaxChemical.Runtime.Core.Doe;

namespace MaxChemical.Runtime.Tests;

/// <summary>填 DOE 结果时拖进来的分析仪文件：只认名字对得上的数；好几个样品按样品名对上第几次；峰表列出来给人点。</summary>
public class ResultFileReaderTests
{
    private static readonly string[] Targets = { "收率", "选择性", "纯度" };

    [Fact]
    public void Key_value_lines_and_peak_table()
    {
        var csv = "Sample Name,DOE-08\r\nInjection Date,2026-12-09 15:54\r\n\r\nPeak,RT [min],Name,Area,Area%\r\n1,2.31,原料,1200.5,12.4\r\n2,3.87,\"产物, 主峰\",8400.1,86.8\r\n\r\nYield (%),82.3\r\n";
        var bytes = new byte[] { 0xEF, 0xBB, 0xBF }.Concat(Encoding.UTF8.GetBytes(csv)).ToArray();
        var r = ResultFileReader.Read("hplc.csv", bytes, Targets, 8);
        Assert.Equal("UTF-8", r.Encoding);
        Assert.Equal("DOE-08", r.Sample);
        var f = Assert.Single(r.Found);
        Assert.Equal(("收率", 82.3), (f.Target, f.Value));
        Assert.Contains("第 8 行", f.From);
        Assert.Equal(2, r.Peaks.Count);
        Assert.Equal("产物, 主峰", r.Peaks[1].Name);
        Assert.Equal(86.8, r.Peaks[1].AreaPct);
        Assert.Equal(3.87, r.Peaks[1].Rt);
        Assert.Null(r.Warn);
        Assert.Null(r.Why);
    }

    [Fact]
    public void Several_samples_in_gbk_matched_by_name()
    {
        Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);
        var tsv = "样品名\t收率(%)\t选择性 %\t备注\nDOE-07\t70.1\t90\t\nDOE-08\t75.5\t92\t颜色深\nDOE-09\t\t\t没做\n";
        var r = ResultFileReader.Read("结果.txt", Encoding.GetEncoding("GB18030").GetBytes(tsv), Targets, 8);
        Assert.Equal("GB18030", r.Encoding);
        Assert.Equal(2, r.Samples.Count);
        Assert.Equal(1, r.MatchedSample);
        Assert.Equal(75.5, r.Found.Single(x => x.Target == "收率").Value);
        Assert.Equal(92, r.Found.Single(x => x.Target == "选择性").Value);

        // 认不出是哪一个：不填，让人选
        r = ResultFileReader.Read("结果.txt", Encoding.GetEncoding("GB18030").GetBytes(tsv), Targets, 12);
        Assert.Null(r.MatchedSample);
        Assert.Empty(r.Found);
        Assert.Contains("认不出", r.Warn);
    }

    [Fact]
    public void Wrong_sample_and_nothing_found()
    {
        var r = ResultFileReader.Read("a.csv", Encoding.UTF8.GetBytes("Sample Name,DOE-07\nYield,80\n"), Targets, 8);
        Assert.Contains("像第 7 次", r.Warn);
        r = ResultFileReader.Read("a.csv", Encoding.UTF8.GetBytes("Time,Signal\n0.1,3\n0.2,4\n"), Targets, 8);
        Assert.Empty(r.Found);
        Assert.Contains("「收率」", r.Why);
        r = ResultFileReader.Read("a.csv", Encoding.UTF8.GetBytes("Yield,NaN\nPurity,1e999\n"), Targets, 8);
        Assert.Empty(r.Found);
    }

    [Fact]
    public void History_has_no_trial_number()
    {
        var tsv = "样品名\t收率\nA-1\t70\nA-2\t75\n";
        var r = ResultFileReader.Read("x.txt", Encoding.UTF8.GetBytes(tsv), new[] { "收率" }, null);
        Assert.Empty(r.Found);
        Assert.Equal(2, r.Samples.Count);
        Assert.Contains("点一下选", r.Warn);
        r = ResultFileReader.Read("x.csv", Encoding.UTF8.GetBytes("Sample Name,DOE-07\nYield,80\n"), new[] { "收率" }, null);
        Assert.Null(r.Warn);                                    // 历史实验里不比第几次
        Assert.Equal(80, r.Found.Single().Value);
    }

    [Fact]
    public void Review_cases()
    {
        // 峰表里的「含量」不当结果填；没有样品名列的表不按行号对
        var r = ResultFileReader.Read("a.csv", Encoding.UTF8.GetBytes("峰号,保留时间,名称,峰面积,含量\n1,2.1,原料,100,10\n2,3.2,产物,900,90\n"), new[] { "收率", "含量" }, 2);
        Assert.Empty(r.Found);
        Assert.Equal(2, r.Peaks.Count);
        r = ResultFileReader.Read("a.csv", Encoding.UTF8.GetBytes("收率,选择性\n70,90\n75,92\n"), Targets, 2);
        Assert.Empty(r.Found);
        Assert.Contains("没有样品名", r.Warn);
        // 表头不是「样品名, xx」那一行；表里的样品名不对要提醒
        r = ResultFileReader.Read("a.csv", Encoding.UTF8.GetBytes("样品名,收率\nDOE-07,70\n"), Targets, 8);
        Assert.Equal("DOE-07", r.Sample);
        Assert.Contains("像第 7 次", r.Warn);
        // 一模一样的名字优先；进样号那一列不是样品名
        r = ResultFileReader.Read("a.csv", Encoding.UTF8.GetBytes("Injection,Sample Name,产率,收率\n8,DOE-02,60,61\n2,DOE-08,70,71\n"), new[] { "收率", "产率" }, 8);
        Assert.Equal(71, r.Found.Single(x => x.Target == "收率").Value);
        Assert.Equal(70, r.Found.Single(x => x.Target == "产率").Value);
        // 名字后面紧跟的那一格；分号文件的小数逗号；千位逗号
        r = ResultFileReader.Read("a.csv", Encoding.UTF8.GetBytes("Yield;82,3;%;1\nPurity;\"1,234.5\"\n"), Targets, 8);
        Assert.Equal(82.3, r.Found.Single(x => x.Target == "收率").Value);
        r = ResultFileReader.Read("a.csv", Encoding.UTF8.GetBytes("Yield,70.1,75.5\n"), Targets, 8);
        Assert.Empty(r.Found);                                                // 横着好几个数：不知道是哪个
        // 合计行不是峰
        r = ResultFileReader.Read("a.csv", Encoding.UTF8.GetBytes("Name,Area%\nA,40\nB,60\nTotal,100\n"), Targets, 8);
        Assert.Equal(2, r.Peaks.Count);
    }

    [Theory]
    [InlineData("DOE-08", 8)]
    [InlineData("第 8 次", 8)]
    [InlineData("S8_inj2.D", 8)]
    [InlineData("20261209-run12", 12)]
    [InlineData("DOE-08-rep2", 8)]
    [InlineData("DOE-08 2026-12-09 15:54", 8)]
    [InlineData("8", 8)]
    public void Trial_number_from_sample_name(string name, int no) => Assert.Equal(no, ResultFileReader.TrialNumber(name));

    [Fact]
    public void Ambiguous_sample_name_is_not_matched() => Assert.Null(ResultFileReader.TrialNumber("A3B5"));
}
