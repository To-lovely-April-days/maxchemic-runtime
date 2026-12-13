using DevicePlugins.Devices;
using Xunit;

namespace MaxChemical.Runtime.Tests;

/// <summary>
/// 串口驱动共用的通信小工具（Device.SerialModbus.cs）：超时重试、取数据段、倒字节。
/// 这几样以前每个驱动各抄一份，这里看住收到一处以后做的事没有变。
/// </summary>
public class SerialHelperTests
{
    private sealed class Probe : Device
    {
        protected override Task<bool> OnConnectAsync() => Task.FromResult(true);
        protected override Task<bool> OnDisconnectAsync() => Task.FromResult(true);
        protected override Task<bool> OnCheckConnectionAsync() => Task.FromResult(true);
        public Task<T> Retry<T>(string what, bool logOther, Func<Task<T>> once) => RetryOnTimeoutAsync(null, what, 3, 1, logOther, CancellationToken.None, once);
        public static byte[] Payload(byte[] f) => ExtractPayload(f);
        public static void Reverse(byte[] b) => ReverseArray(b);
    }

    [Fact]
    public async Task 超时两次第三次成功()
    {
        var n = 0;
        var r = await new Probe().Retry("读取", true, () => ++n < 3 ? throw new TimeoutException() : Task.FromResult(42));
        Assert.Equal(42, r);
        Assert.Equal(3, n);
    }

    [Fact]
    public async Task 三次都超时就报超时()
    {
        var n = 0;
        var ex = await Assert.ThrowsAsync<TimeoutException>(() => new Probe().Retry<int>("写入", false, () => { n++; throw new TimeoutException("慢"); }));
        Assert.Equal(3, n);
        Assert.Equal("Modbus 写入失败,3 次尝试后仍超时", ex.Message);
        Assert.IsType<TimeoutException>(ex.InnerException);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task 不是超时的错不重试(bool logOther)
    {
        var n = 0;
        await Assert.ThrowsAsync<InvalidOperationException>(() => new Probe().Retry<int>("读取", logOther, () => { n++; throw new InvalidOperationException("校验不对"); }));
        Assert.Equal(1, n);
    }

    [Fact]
    public void 取数据段()
    {
        Assert.Equal(new byte[] { 0x12, 0x34 }, Probe.Payload(new byte[] { 1, 3, 2, 0x12, 0x34, 0xAA, 0xBB }));
        Assert.Contains("异常码：02", Assert.Throws<ArgumentException>(() => Probe.Payload(new byte[] { 1, 0x83, 2, 0xAA, 0xBB })).Message);
        Assert.Contains("长度不匹配", Assert.Throws<ArgumentException>(() => Probe.Payload(new byte[] { 1, 3, 4, 0x12, 0x34, 0xAA, 0xBB })).Message);
        Assert.Contains("长度无效", Assert.Throws<ArgumentException>(() => Probe.Payload(new byte[] { 1, 3, 0 })).Message);
    }

    [Fact]
    public void 倒字节()
    {
        var b = new byte[] { 1, 2, 3, 4, 5 };
        Probe.Reverse(b);
        Assert.Equal(new byte[] { 5, 4, 3, 2, 1 }, b);
        Assert.Throws<ArgumentException>(() => Probe.Reverse(Array.Empty<byte>()));
    }
}
