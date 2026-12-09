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

        /// <summary>当前通信模式的统一连接管理器；Direct 等不需要的模式返回 null。</summary>
        public static IDeviceConnectionManager GetInstance()
        {
            if (_instance == null)
            {
                lock (_lock)
                {
                    if (_instance == null)
                    {
                        _instance = DeviceConnectionConfig.CommunicationMode switch
                        {
                            CommunicationMode.PLC => PLCConnectionManager.Instance,
                            CommunicationMode.ModbusTcp => ModbusTcpConnectionManager.Instance,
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