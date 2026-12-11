using System;

namespace DevicePlugins.Devices
{
    /// <summary>
    /// CRC16-Modbus 校验（多项式 0xA001，初始值 0xFFFF，低字节在前）。
    /// 原来 13 个 Modbus RTU 驱动各带一份一样的，收到这里一份。
    /// </summary>
    public static class Crc16Modbus
    {
        public static ushort Compute(byte[] data, int offset, int length)
        {
            ushort crc = 0xFFFF;
            for (int i = offset; i < offset + length; i++)
            {
                crc ^= data[i];
                for (int j = 0; j < 8; j++)
                {
                    bool lsb = (crc & 1) != 0;
                    crc >>= 1;
                    if (lsb) crc ^= 0xA001;
                }
            }
            return crc;
        }

        /// <summary>取 data[offset..offset+length) 加上两个字节的校验，返回新的一帧。</summary>
        public static byte[] AppendCrc(byte[] data, int offset, int length)
        {
            ushort crc = Compute(data, offset, length);
            byte[] result = new byte[length + 2];
            Buffer.BlockCopy(data, offset, result, 0, length);
            result[length] = (byte)(crc & 0xFF);
            result[length + 1] = (byte)(crc >> 8);
            return result;
        }

        /// <summary>整个数组是一帧：最后两个字节是不是前面的校验。</summary>
        public static bool Verify(byte[] data)
        {
            if (data == null || data.Length < 2) return false;
            return VerifyTail(data, data.Length);
        }

        /// <summary>缓冲区前 frameLen 个字节是一帧（后面可能还有别的）：校验对不对。</summary>
        public static bool VerifyPrefix(byte[] buffer, int frameLen)
        {
            if (buffer == null || frameLen < 4 || buffer.Length < frameLen) return false;
            return VerifyTail(buffer, frameLen);
        }

        private static bool VerifyTail(byte[] buffer, int frameLen)
        {
            ushort crc = Compute(buffer, 0, frameLen - 2);
            return buffer[frameLen - 2] == (byte)(crc & 0xFF) && buffer[frameLen - 1] == (byte)(crc >> 8);
        }
    }
}
