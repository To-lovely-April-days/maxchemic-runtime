// DeviceConnectionManagerFactory.cs
using MaxChemical.Core;
using System.Threading.Tasks;
using System;

namespace DevicePlugins.Devices
{
    public static class DeviceConnectionManagerFactory
    {
        private static IDeviceConnectionManager _instance;
        private static readonly object _lock = new object();

        // 宿主指定的管理器（Runtime 的 Modbus TCP 通道、驱动测试台的假管理器）。设置了就一律用它。
        private static IDeviceConnectionManager? _hostInstance;

        /// <summary>
        /// 由宿主指定统一连接管理器（Runtime 启动时、驱动测试台里调用）。传 null 恢复按通信模式自动选择。
        /// 要在创建设备实例之前调用：驱动在构造函数里取一次就存下来了。
        /// </summary>
        public static void SetInstance(IDeviceConnectionManager? manager)
        {
            lock (_lock)
            {
                _hostInstance = manager;
            }
        }

        /// <summary>当前通信模式的统一连接管理器；Direct 等不需要的模式返回 null。</summary>
        public static IDeviceConnectionManager GetInstance()
        {
            var host = _hostInstance;
            if (host != null) return host;

            if (_instance == null)
            {
                lock (_lock)
                {
                    if (_instance == null)
                    {
                        _instance = DeviceConnectionConfig.CommunicationMode switch
                        {
                            CommunicationMode.PLC => PLCConnectionManager.Instance,
                            // ModbusTcp：由 Runtime 的 Modbus TCP 通道（SetInstance）提供，这里没有内置实现。
                            // 旧的 ModbusTcpConnectionManager（每次读写新建 TCP 连接、地址映射写死）已删除，
                            // 映射搬到了 Runtime 的 config/modbus-tcp-map.json。
                            // Direct / ZLanGateway / RemoteServer 不用统一连接管理器（走字节通道）。
                            // 以前这里没有兜底分支，默认的 Direct 模式下每创建一台设备都抛异常、记一条错误日志。
                            _ => null!
                        };
                    }
                }
            }
            return _instance;
        }

        public static void Reset()
        {
            lock (_lock)
            {
                if (_instance is IDisposable disposable)
                {
                    disposable.Dispose();
                }
                _instance = null;
            }
        }

        /// <summary>
        /// 切换通信模式
        /// </summary>
        public static void SwitchCommunicationMode(CommunicationMode newMode)
        {
            if (DeviceConnectionConfig.CommunicationMode != newMode)
            {
                DeviceConnectionConfig.CommunicationMode = newMode;
                Reset(); // 重置实例，下次获取时会创建新的管理器
            }
        }
    }
}