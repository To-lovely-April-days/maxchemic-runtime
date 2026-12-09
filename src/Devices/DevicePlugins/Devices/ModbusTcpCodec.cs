using System;
using System.Collections.Generic;
using NModbus;

namespace DevicePlugins.Devices
{
    /// <summary>
    /// Modbus TCP 统一连接模式下的地址解析和数值编解码。从旧的 ModbusTcpConnectionManager 原样搬出来
    /// （方法体一字未改），供 Runtime 的 Modbus TCP 通道使用，保证换了连接方式以后写进设备的寄存器值和以前一样。
    /// </summary>
    public static class ModbusTcpCodec
    {
        public static ushort GetRegisterCount<T>()
        {
            return typeof(T) switch
            {
                Type t when t == typeof(bool) => 1,
                Type t when t == typeof(short) || t == typeof(ushort) => 1,
                Type t when t == typeof(int) || t == typeof(uint) || t == typeof(float) => 2,
                Type t when t == typeof(double) => 2,
                Type t when t == typeof(long) || t == typeof(ulong) => 4,
                _ => 1
            };
        }

        public static T ConvertRegistersToValue<T>(ushort[] registers)
        {
            if (typeof(T) == typeof(bool))
            {
                return (T)(object)(registers[0] != 0);
            }
            else if (typeof(T) == typeof(short))
            {
                return (T)(object)(short)registers[0];
            }
            else if (typeof(T) == typeof(ushort))
            {
                return (T)(object)registers[0];
            }
            else if (typeof(T) == typeof(int))
            {
                var result = (registers[0] << 16) | registers[1];
                return (T)(object)result;
            }
            else if (typeof(T) == typeof(uint))
            {
                var result = (uint)((registers[0] << 16) | registers[1]);
                return (T)(object)result;
            }
            else if (typeof(T) == typeof(float))
            {
                var bytes = new byte[4];
                bytes[0] = (byte)(registers[1] & 0xFF);
                bytes[1] = (byte)(registers[1] >> 8);
                bytes[2] = (byte)(registers[0] & 0xFF);
                bytes[3] = (byte)(registers[0] >> 8);
                var result = BitConverter.ToSingle(bytes, 0);
                return (T)(object)result;
            }
            else if (typeof(T) == typeof(double))
            {
                if (registers.Length < 2)
                {
                    throw new ArgumentException($"double转换需要至少2个寄存器，实际{registers.Length}个");
                }

                var bytes = new byte[4];
                bytes[0] = (byte)(registers[1] & 0xFF);
                bytes[1] = (byte)(registers[1] >> 8);
                bytes[2] = (byte)(registers[0] & 0xFF);
                bytes[3] = (byte)(registers[0] >> 8);
                var floatResult = BitConverter.ToSingle(bytes, 0);
                var result = (double)floatResult;
                return (T)(object)result;
            }

            throw new NotSupportedException($"不支持的数据类型转换: {typeof(T)}");
        }

        public static ushort[] ConvertValueToRegisters<T>(T value)
        {
            if (value is bool boolValue)
            {
                return new ushort[] { (ushort)(boolValue ? 1 : 0) };
            }
            else if (value is short shortValue)
            {
                return new ushort[] { (ushort)shortValue };
            }
            else if (value is ushort ushortValue)
            {
                return new ushort[] { ushortValue };
            }
            else if (value is int intValue)
            {
                return new ushort[] { (ushort)(intValue >> 16), (ushort)(intValue & 0xFFFF) };
            }
            else if (value is uint uintValue)
            {
                return new ushort[] { (ushort)(uintValue >> 16), (ushort)(uintValue & 0xFFFF) };
            }
            else if (value is float floatValue)
            {
                var bytes = BitConverter.GetBytes(floatValue);
                return new ushort[]
                {
                    (ushort)((bytes[3] << 8) | bytes[2]),
                    (ushort)((bytes[1] << 8) | bytes[0])
                };
            }
            else if (value is double doubleValue)
            {
                var floatVal = (float)doubleValue;
                var bytes = BitConverter.GetBytes(floatVal);
                return new ushort[]
                {
                    (ushort)((bytes[3] << 8) | bytes[2]),
                    (ushort)((bytes[1] << 8) | bytes[0])
                };
            }

            throw new NotSupportedException($"不支持的数据类型转换: {typeof(T)}，值: {value}");
        }

        public static ModbusAddressInfo ParseModbusAddress(string address)
        {
            if (int.TryParse(address, out var fullAddress))
            {
                var registerType = fullAddress switch
                {
                    >= 1 and <= 9999 => ModbusRegisterType.Coil,
                    >= 10001 and <= 19999 => ModbusRegisterType.DiscreteInput,
                    >= 30001 and <= 39999 => ModbusRegisterType.InputRegister,
                    >= 40001 and <= 49999 => ModbusRegisterType.HoldingRegister,
                    _ => ModbusRegisterType.HoldingRegister
                };

                var actualAddress = registerType switch
                {
                    ModbusRegisterType.Coil => fullAddress - 1,
                    ModbusRegisterType.DiscreteInput => fullAddress - 10001,
                    ModbusRegisterType.InputRegister => fullAddress - 30001,
                    ModbusRegisterType.HoldingRegister => fullAddress - 40001,
                    _ => fullAddress
                };

                return new ModbusAddressInfo
                {
                    Address = actualAddress,
                    RegisterType = registerType,
                    SlaveId = 1
                };
            }

            throw new ArgumentException($"无效的Modbus地址格式: {address}");
        }

        /// <summary>按地址类型读一个值（原 ReadModbusDataAsync 的分支逻辑，同步版本，由调用方控制线程和超时）。</summary>
        public static T Read<T>(IModbusMaster modbusMaster, ModbusAddressInfo addressInfo)
        {
            object result;
            switch (addressInfo.RegisterType)
            {
                case ModbusRegisterType.Coil:
                    result = modbusMaster.ReadCoils(addressInfo.SlaveId, (ushort)addressInfo.Address, 1)[0];
                    break;
                case ModbusRegisterType.DiscreteInput:
                    result = modbusMaster.ReadInputs(addressInfo.SlaveId, (ushort)addressInfo.Address, 1)[0];
                    break;
                case ModbusRegisterType.InputRegister:
                    result = ConvertRegistersToValue<T>(modbusMaster.ReadInputRegisters(addressInfo.SlaveId, (ushort)addressInfo.Address, GetRegisterCount<T>()));
                    break;
                case ModbusRegisterType.HoldingRegister:
                    result = ConvertRegistersToValue<T>(modbusMaster.ReadHoldingRegisters(addressInfo.SlaveId, (ushort)addressInfo.Address, GetRegisterCount<T>()));
                    break;
                default:
                    throw new NotSupportedException($"不支持的寄存器类型: {addressInfo.RegisterType}");
            }
            return (T)Convert.ChangeType(result, typeof(T))!;
        }

        /// <summary>按地址类型写一个值（原 WriteModbusDataAsync 的分支逻辑，同步版本）。</summary>
        public static void Write<T>(IModbusMaster modbusMaster, ModbusAddressInfo addressInfo, T value)
        {
            switch (addressInfo.RegisterType)
            {
                case ModbusRegisterType.Coil:
                    modbusMaster.WriteSingleCoil(addressInfo.SlaveId, (ushort)addressInfo.Address, Convert.ToBoolean(value));
                    break;
                case ModbusRegisterType.HoldingRegister:
                    var registers = ConvertValueToRegisters(value);
                    if (registers.Length == 1)
                        modbusMaster.WriteSingleRegister(addressInfo.SlaveId, (ushort)addressInfo.Address, registers[0]);
                    else
                        modbusMaster.WriteMultipleRegisters(addressInfo.SlaveId, (ushort)addressInfo.Address, registers);
                    break;
                default:
                    throw new NotSupportedException($"不支持写入的寄存器类型: {addressInfo.RegisterType}");
            }
        }
    }

    public class ModbusAddressInfo
    {
        public int Address { get; set; }
        public ModbusRegisterType RegisterType { get; set; }
        public byte SlaveId { get; set; } = 1;
    }

    public enum ModbusRegisterType
    {
        Coil = 1,
        DiscreteInput = 2,
        InputRegister = 3,
        HoldingRegister = 4
    }

    public class ModbusDeviceMapping
    {
        public string ComId { get; set; }
        public byte SlaveId { get; set; } = 1;
        public Dictionary<string, string> CommandAddresses { get; set; } = new Dictionary<string, string>();
    }
}
