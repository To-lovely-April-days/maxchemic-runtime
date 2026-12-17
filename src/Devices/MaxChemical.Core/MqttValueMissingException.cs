using System;

namespace MaxChemical.Core
{
    /// <summary>
    /// 走 MQTT 时：设备在线、读数也在来，但驱动要的这一个值网关从来没报过。
    /// 驱动一次读好几个值的命令可以接住它，只把这一个值空着，别的照常给。
    /// </summary>
    public sealed class MqttValueMissingException : InvalidOperationException
    {
        public string Identifier { get; }
        public MqttValueMissingException(string identifier, string message) : base(message) => Identifier = identifier;
    }
}
