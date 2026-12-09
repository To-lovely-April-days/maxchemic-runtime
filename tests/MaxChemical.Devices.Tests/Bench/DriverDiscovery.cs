using System.ComponentModel.Composition;
using System.Reflection;
using System.Reflection.Metadata;
using System.Reflection.PortableExecutable;
using DevicePlugins.Devices;
using MaxChemical.Core;

namespace MaxChemical.Devices.Tests.Bench;

/// <summary>找出测试输出目录里所有驱动（[Export(typeof(IDevice))] 且有无参构造函数的类）。</summary>
public static class DriverDiscovery
{
    private static readonly Lazy<IReadOnlyDictionary<string, Type>> Drivers = new(Discover);

    /// <summary>
    /// 不能在测试台里跑非模拟模式的驱动及原因：它们会碰真实硬件（自己打开串口、启动外部进程），
    /// 测试机上要是正好接着设备，测试就会真的发命令。
    /// 原因只是说明，不写进基线；但从表里删掉一个驱动（它改成走字节通道了）以后要重新录基线。
    /// </summary>
    public static readonly IReadOnlyDictionary<string, string> Unsafe = new Dictionary<string, string>
    {
        ["PhMeter_TouchScreen"] = "驱动自己开串口（仪器持续推流，用独立线程一直读），不经字节通道",
        ["WaterQualityMeter_UART"] = "驱动自己开串口（要控制 DTR/RTS、自己做帧重同步），不经字节通道",
        ["PeristalticPumps_CY"] = "驱动自己开串口，协议是占位的（往串口写 GBK 文本「开启指令」），待确认是否还要",
        ["SampleReactorDevice"] = "示例驱动：读数是随机数，待确认是否删除",
        ["PenMeter_BLE"] = "蓝牙经外部代理进程 MaxChemical.Ble.Proxy.exe，测试台模拟不了",
    };

    public static IReadOnlyDictionary<string, Type> All => Drivers.Value;

    /// <summary>xUnit 的 MemberData：每个驱动 × 要跑的通信方式。</summary>
    public static IEnumerable<object[]> Cases()
    {
        foreach (var (name, type) in All.OrderBy(kv => kv.Key, StringComparer.Ordinal))
        {
            yield return new object[] { name, nameof(CommunicationMode.Direct) };
            // Modbus TCP 驱动在 ModbusTcp 模式下走统一连接管理器，另录一份
            var assembly = type.Assembly.GetName().Name ?? "";
            if (assembly.Contains("ModbusTCP", StringComparison.OrdinalIgnoreCase) && !assembly.Contains("RTU", StringComparison.OrdinalIgnoreCase))
                yield return new object[] { name, nameof(CommunicationMode.ModbusTcp) };
        }
    }

    private static IReadOnlyDictionary<string, Type> Discover()
    {
        var result = new Dictionary<string, Type>(StringComparer.Ordinal);
        foreach (var dll in Directory.EnumerateFiles(AppContext.BaseDirectory, "*.dll"))
        {
            if (!ReferencesDevicePlugins(dll)) continue;
            Assembly asm;
            try { asm = Assembly.LoadFrom(dll); }
            catch { continue; }

            Type[] types;
            try { types = asm.GetTypes(); }
            catch (ReflectionTypeLoadException ex) { types = ex.Types.Where(t => t != null).ToArray()!; }

            foreach (var t in types)
            {
                if (t.IsAbstract || !typeof(IDevice).IsAssignableFrom(t) || t.GetConstructor(Type.EmptyTypes) == null) continue;
                if (!t.GetCustomAttributes<ExportAttribute>().Any(a => a.ContractType == typeof(IDevice))) continue;
                result[t.Name] = t;
            }
        }
        return result;
    }

    private static bool ReferencesDevicePlugins(string path)
    {
        try
        {
            using var stream = File.OpenRead(path);
            using var pe = new PEReader(stream);
            if (!pe.HasMetadata) return false;
            var md = pe.GetMetadataReader();
            if (!md.IsAssembly) return false;
            foreach (var h in md.AssemblyReferences)
                if (md.GetString(md.GetAssemblyReference(h).Name) == "DevicePlugins") return true;
            return false;
        }
        catch
        {
            return false;
        }
    }
}
