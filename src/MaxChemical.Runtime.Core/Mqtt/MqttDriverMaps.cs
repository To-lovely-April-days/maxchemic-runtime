namespace MaxChemical.Runtime.Core.Mqtt;

/// <summary>
/// 驱动自己用的寄存器表：驱动发的 Modbus 帧里的寄存器是哪个读数、怎么换算。
/// 这是驱动代码里写死的那套地址（串口直连时设备认的），和说明文件里 modbus.registerMap 不是一回事：
/// 那张表是网关到设备那一段怎么接的，换了控制器就会变（实机上已经变过：地址全换了、改成浮点），
/// 驱动这头不跟着变。所以有这张表的驱动只拿说明文件里的名字和指令，不看它的寄存器地址。
/// </summary>
public static class MqttDriverMaps
{
    private static MqttRegister R(string id, int address, string type, double scale = 1)
        => new() { Identifier = id, Address = address, Count = type.Contains("32", StringComparison.Ordinal) ? 2 : 1, DataType = type, Scale = scale };

    private static readonly IReadOnlyList<MqttRegister> HighPreactor = Build();

    private static IReadOnlyList<MqttRegister> Build()
    {
        var list = new List<MqttRegister>
        {
            R("bathTempPv", 0, "int32", 0.01),
            R("furnaceTempPv", 4, "int32", 0.01),
            R("bathTempSv", 50, "int32", 0.01),
            R("heaterOn", 54, "uint16"),
            R("ctrlMode", 56, "uint16"),
            R("fitThreshold", 127, "uint16", 0.01),
            R("tempSlope", 129, "uint16", 0.01),
            R("motorStatus", 250, "uint16"),
            R("stirSpeedPv", 251, "uint16"),
            R("stirSpeedSv", 252, "uint16"),
            R("stirRunning", 253, "int16"),
            R("runTime", 260, "int16"),
            R("setrunTime", 261, "int16"),
            R("pressure", 262, "int16", 0.01),
            R("bathTempLimit", 270, "int32", 0.01),
            R("furnaceTempLimit", 272, "int32", 0.01),
            R("pressureLimit", 274, "int16", 0.01),
            R("bathTempalarm", 283, "uint16"),
            R("furnaceTempalarm", 284, "uint16"),
            R("pressurealarm", 285, "uint16"),
            R("motoralarm", 286, "uint16"),
            R("runningSection", 501, "int16"),
            R("sectionRunTime", 502, "int16", 0.1),
            R("sectionRunTotal", 503, "int16", 0.1),
            R("realtimeSv", 504, "int16", 0.01),
        };
        for (var i = 1; i <= 8; i++)
        {
            list.Add(R("sp" + i, 506 + (i - 1) * 2, "int32", 0.01));   // 程序段温度：一段两个寄存器
            list.Add(R("st" + i, 586 + (i - 1), "int16", 0.1));        // 程序段时间：一段一个
        }
        return list;
    }

    /// <summary>这种驱动自己的寄存器表；没有的返回 null（那就照说明文件的寄存器表）。</summary>
    public static IReadOnlyList<MqttRegister>? For(string driver)
        => string.Equals(driver, "HighPreactor_ModbusRTU", StringComparison.Ordinal) ? HighPreactor : null;
}
