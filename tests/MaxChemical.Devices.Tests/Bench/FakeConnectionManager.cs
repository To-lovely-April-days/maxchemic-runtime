using DevicePlugins.Devices;

namespace MaxChemical.Devices.Tests.Bench;

/// <summary>
/// 假的统一连接管理器（Modbus TCP / PLC 模式的驱动通过它读写）。
/// 读一律返回该类型的默认值（数值 0、false、字符串空），写一律成功；每次调用都记下来。
/// </summary>
public sealed class FakeConnectionManager : IDeviceConnectionManager
{
    public Task<bool> ConnectAsync(string deviceId)
    {
        TraceRecorder.Current?.Event($"[管理器] 连接 {deviceId}");
        return Task.FromResult(true);
    }

    public Task<bool> DisconnectAsync(string deviceId)
    {
        TraceRecorder.Current?.Event($"[管理器] 断开 {deviceId}");
        return Task.FromResult(true);
    }

    public Task<bool> CheckConnectionAsync(string deviceId)
    {
        TraceRecorder.Current?.Event($"[管理器] 检查连接 {deviceId}");
        return Task.FromResult(true);
    }

    public bool IsConnected(string deviceId) => true;

    public Task<T> ReadAsync<T>(string deviceId, string address)
    {
        T value = typeof(T) == typeof(string) ? (T)(object)string.Empty : default!;
        TraceRecorder.Current?.Event($"[管理器] 读 {deviceId}.{address} <{typeof(T).Name}> → {Format.Value(value)}");
        return Task.FromResult(value);
    }

    public Task<bool> WriteAsync<T>(string deviceId, string address, T value)
    {
        TraceRecorder.Current?.Event($"[管理器] 写 {deviceId}.{address} <{typeof(T).Name}> = {Format.Value(value)}");
        return Task.FromResult(true);
    }
}
