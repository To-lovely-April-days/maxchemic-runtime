namespace DevicePlugins.Devices
{
    /// <summary>
    /// 拼 Modbus RTU 的请求帧（站号、功能码、地址、数量 / 值，后面带 CRC）。
    /// 原来每个 Modbus RTU 驱动各写一份 BuildReadCmd / BuildWriteCmd，收到这里。
    /// </summary>
    public static class ModbusRtuFrame
    {
        /// <summary>读寄存器：功能码 0x03（保持寄存器）或 0x04（输入寄存器）。</summary>
        public static byte[] Read(byte station, byte functionCode, ushort register, ushort count)
        {
            byte[] frame =
            {
                station, functionCode,
                (byte)(register >> 8), (byte)(register & 0xFF),
                (byte)(count >> 8), (byte)(count & 0xFF),
            };
            return Crc16Modbus.AppendCrc(frame, 0, frame.Length);
        }

        /// <summary>读保持寄存器（0x03）。</summary>
        public static byte[] ReadHolding(byte station, ushort register, ushort count) => Read(station, 0x03, register, count);

        /// <summary>写单个寄存器（0x06）。</summary>
        public static byte[] WriteSingle(byte station, ushort register, ushort value)
        {
            byte[] frame =
            {
                station, 0x06,
                (byte)(register >> 8), (byte)(register & 0xFF),
                (byte)(value >> 8), (byte)(value & 0xFF),
            };
            return Crc16Modbus.AppendCrc(frame, 0, frame.Length);
        }
    }
}
