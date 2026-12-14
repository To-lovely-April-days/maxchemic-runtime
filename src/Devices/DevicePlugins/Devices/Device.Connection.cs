// Device（设备基类）的一部分：连接、通信方式、模拟模式、心跳。基类的说明在 Device.cs 里。
using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.Linq;
using System.Runtime.CompilerServices;
using System.Threading;
using System.Threading.Tasks;
using DevicePlugins.Devices.Remote;
using MaxChemical.Core;
using MaxChemical.Logging;

namespace DevicePlugins.Devices
{
    public abstract partial class Device
    {
        // ── 通信模式解析 ──

        /// <summary>
        /// 取当前设备的通信方式。
        /// 优先用本设备实例的参数 "通信方式" (每个设备实例可自选)。
        /// 没设这个参数时,fall back 到 DeviceConnectionConfig.CommunicationMode (全局默认)。
        /// </summary>
        protected CommunicationMode GetDeviceCommunicationMode()
        {
            try
            {
                var modeStr = Parameters?.GetValue<string>("通信方式");
                if (!string.IsNullOrEmpty(modeStr) &&
                    Enum.TryParse<CommunicationMode>(modeStr, out var mode))
                {
                    return mode;
                }
            }
            catch { /* 参数里没有或者读不了「通信方式」：用连接配置里的 */ }
            return DeviceConnectionConfig.CommunicationMode;
        }

        private string GetConnectionModeDescription(CommunicationMode mode)
        {
            return mode switch
            {
                CommunicationMode.PLC => "PLC模式",
                CommunicationMode.ModbusTcp => "ModbusTcp模式",
                CommunicationMode.ZLanGateway => "ZLAN网关模式",
                CommunicationMode.Mqtt => IsSimulationMode ? "模拟模式" : "MQTT模式",
                CommunicationMode.Direct => IsSimulationMode ? "模拟模式" : "直连模式",
                _ => "未知模式"
            };
        }

        // ── 连接管理方法 ──

        /// <summary>通信方式 = MQTT 时要填的那一项：网关上这台设备的编号（主题里的 deviceId）。</summary>
        public const string MqttDeviceNoParameter = "MQTT设备编号";

        public virtual async Task<bool> ConnectAsync()
        {
            if (IsConnected)
            {
                InfoLog("设备已连接");
                return true;
            }

            ConnectionStatus = DeviceConnectionStatus.Connecting;
            var mode = GetDeviceCommunicationMode();
            InfoLog($"开始连接设备 ({GetConnectionModeDescription(mode)})");

            // 经网关走 MQTT：连不上的原因（没填设备编号、没有说明文件、服务器连不上）要带出去，设备面板上写的是这句话
            if (mode == CommunicationMode.Mqtt && !IsSimulationMode)
            {
                try
                {
                    var gateway = DeviceServices.MqttGateway
                        ?? throw new InvalidOperationException("MQTT 通信还没准备好（Runtime 没有启动 MQTT 这一块）");
                    var no = (Parameters?.GetValue<string>(MqttDeviceNoParameter) ?? "").Trim();
                    if (no == "")
                        throw new InvalidOperationException($"通信方式选了 MQTT，但还没填「{MqttDeviceNoParameter}」（网关上这台设备的编号）");
                    await gateway.ConnectAsync(GetType().Name, DeviceId, no);
                    ConnectionStatus = DeviceConnectionStatus.Connected;
                    InfoLog($"MQTT 已订阅设备 {no} 的主题");
                    return true;
                }
                catch (Exception ex)
                {
                    ConnectionStatus = DeviceConnectionStatus.Error;
                    ErrorLog("MQTT 连接失败", ex);
                    throw;
                }
            }

            try
            {
                bool result;

                switch (mode)
                {
                    case CommunicationMode.ZLanGateway:
                        result = await OnConnectViaGatewayAsync();
                        break;

                    case CommunicationMode.PLC:
                    case CommunicationMode.ModbusTcp:
                        if (ConnectionManager != null && !string.IsNullOrEmpty(ComId))
                        {
                            result = await ConnectionManager.ConnectAsync(ComId);
                            InfoLog($"通过 {mode} 连接管理器连接: {result}");
                        }
                        else
                        {
                            WarnLog($"通信方式为 {mode} 但 ConnectionManager 或 ComId 未配置,fallback 直连");
                            result = IsSimulationMode
                                ? await OnConnectSimulationAsync()
                                : await OnConnectAsync();
                        }
                        break;

                    case CommunicationMode.Mqtt:   // 走到这里的只有模拟
                        result = await OnConnectSimulationAsync();
                        break;

                    case CommunicationMode.RemoteServer:
                        if (IsSimulationMode)
                        {
                            result = await OnConnectSimulationAsync();
                            break;
                        }
                        // 1) 预热云隧道:把首次建连(SignalR negotiate+握手)开销挪到"连接"动作里,首条数据命令就不再慢
                        var tunnelOk = await RemoteGatewayClient.Instance.ConnectAsync();
                        if (!tunnelOk)
                        {
                            WarnLog("RemoteServer 连接失败:云隧道未连通");
                            result = false;
                            break;
                        }
                        // 2) 校验本设备的 DTU 是否真的在线(否则填错序列号也会"连上")
                        var dtuSerial = Parameters?.GetValue<string>("DTU序列号");
                        if (string.IsNullOrWhiteSpace(dtuSerial))
                        {
                            WarnLog("RemoteServer 连接失败:未配置「DTU序列号」");
                            result = false;
                            break;
                        }
                        result = await RemoteGatewayClient.Instance.IsSerialOnlineAsync(dtuSerial);
                        if (!result)
                            WarnLog($"RemoteServer 连接失败:DTU[{dtuSerial}] 未在线(序列号是否填错?或 DTU 未上线)");
                        else
                            InfoLog($"RemoteServer 连接成功:隧道OK 且 DTU[{dtuSerial}] 在线");
                        break;

                    case CommunicationMode.Direct:
                    default:
                        result = IsSimulationMode
                            ? await OnConnectSimulationAsync()
                            : await OnConnectAsync();
                        break;
                }

                ConnectionStatus = result ? DeviceConnectionStatus.Connected : DeviceConnectionStatus.Error;
                return result;
            }
            catch (Exception ex)
            {
                ConnectionStatus = DeviceConnectionStatus.Error;
                ErrorLog("设备连接异常", ex);
                return false;
            }
        }

        public virtual async Task<bool> DisconnectAsync()
        {
            if (!IsConnected)
            {
                InfoLog("设备未连接");
                return true;
            }

            ConnectionStatus = DeviceConnectionStatus.Disconnecting;
            var mode = GetDeviceCommunicationMode();
            InfoLog($"开始断开设备连接 ({GetConnectionModeDescription(mode)})");

            try
            {
                bool result;

                switch (mode)
                {
                    case CommunicationMode.PLC:
                    case CommunicationMode.ModbusTcp:
                        if (ConnectionManager != null && !string.IsNullOrEmpty(ComId))
                        {
                            result = await ConnectionManager.DisconnectAsync(ComId);
                        }
                        else
                        {
                            result = IsSimulationMode
                                ? await OnDisconnectSimulationAsync()
                                : await OnDisconnectAsync();
                        }
                        break;

                    case CommunicationMode.ZLanGateway:
                        result = await OnDisconnectAsync();
                        break;

                    case CommunicationMode.Mqtt:
                        if (IsSimulationMode) result = await OnDisconnectSimulationAsync();
                        else { DeviceServices.MqttGateway?.Disconnect(DeviceId); result = true; }
                        break;

                    case CommunicationMode.Direct:
                    default:
                        result = IsSimulationMode
                            ? await OnDisconnectSimulationAsync()
                            : await OnDisconnectAsync();
                        break;
                }

                ConnectionStatus = DeviceConnectionStatus.Disconnected;
                InfoLog("设备连接已断开");
                return result;
            }
            catch (Exception ex)
            {
                ConnectionStatus = DeviceConnectionStatus.Error;
                ErrorLog("设备断开连接异常", ex);
                return false;
            }
        }

        public virtual async Task<bool> CheckConnectionAsync()
        {
            try
            {
                if (!IsConnected)
                    return false;

                var mode = GetDeviceCommunicationMode();
                bool isAlive;

                switch (mode)
                {
                    case CommunicationMode.PLC:
                    case CommunicationMode.ModbusTcp:
                        if (ConnectionManager != null && !string.IsNullOrEmpty(ComId))
                        {
                            isAlive = await ConnectionManager.CheckConnectionAsync(ComId);
                            InfoLog($"通过 {mode} 连接管理器检查: {isAlive}");
                        }
                        else
                        {
                            WarnLog($"通信方式为 {mode} 但 ConnectionManager 或 ComId 未配置,fallback 直连检查");
                            isAlive = IsSimulationMode
                                ? await OnCheckConnectionSimulationAsync()
                                : await OnCheckConnectionAsync();
                        }
                        break;

                    case CommunicationMode.ZLanGateway:
                        isAlive = await OnCheckConnectionViaGatewayAsync();
                        break;

                    case CommunicationMode.Mqtt:
                        if (IsSimulationMode)
                        {
                            isAlive = await OnCheckConnectionSimulationAsync();
                        }
                        else
                        {
                            var why = "MQTT 通信还没准备好";
                            isAlive = DeviceServices.MqttGateway?.IsAlive(DeviceId, out why) ?? false;
                            if (!isAlive) WarnLog("MQTT 设备掉线：" + why);
                        }
                        break;

                    case CommunicationMode.RemoteServer:
                        // 心跳:隧道断 → 必然够不到设备;隧道通 → 再确认本设备 DTU 仍在线
                        // (DTU 掉线时设备应转为未连接,以触发安全 HOLD/告警)
                        if (!RemoteGatewayClient.Instance.IsConnected)
                        {
                            isAlive = false;
                        }
                        else
                        {
                            var hbSerial = Parameters?.GetValue<string>("DTU序列号");
                            isAlive = !string.IsNullOrWhiteSpace(hbSerial)
                                && await RemoteGatewayClient.Instance.IsSerialOnlineAsync(hbSerial);
                        }
                        break;

                    case CommunicationMode.Direct:
                    default:
                        isAlive = IsSimulationMode
                            ? await OnCheckConnectionSimulationAsync()
                            : await OnCheckConnectionAsync();
                        break;
                }

                if (isAlive)
                {
                    LastHeartbeatTime = DateTime.Now;
                }
                else
                {
                    ConnectionStatus = DeviceConnectionStatus.Error;
                }

                return isAlive;
            }
            catch (Exception ex)
            {
                ErrorLog("检查连接状态异常", ex);
                ConnectionStatus = DeviceConnectionStatus.Error;
                return false;
            }
        }

        // ── 模拟模式相关方法 ──

        protected virtual void OnSimulationModeChanged(bool isSimulationMode)
        {
            InfoLog($"设备模拟模式切换: {(isSimulationMode ? "模拟模式" : "实际模式")}");

            if (IsConnected)
            {
                InfoLog("检测到设备已连接,将重新连接以应用新模式");
                _ = Task.Run(async () =>
                {
                    try
                    {
                        await DisconnectAsync();
                        await Task.Delay(500);
                        await ConnectAsync();
                    }
                    catch (Exception ex)
                    {
                        ErrorLog("切换模拟模式时重连设备失败", ex);
                    }
                });
            }
        }

        protected virtual async Task<bool> OnConnectSimulationAsync()
        {
            await Task.Delay(100 + new Random().Next(0, 200));
            InfoLog("模拟连接成功");
            return true;
        }

        protected virtual async Task<bool> OnDisconnectSimulationAsync()
        {
            await Task.Delay(50 + new Random().Next(0, 100));
            InfoLog("模拟断开连接成功");
            return true;
        }

        protected virtual async Task<bool> OnCheckConnectionSimulationAsync()
        {
            await Task.Delay(10);
            return new Random().NextDouble() > 0.05;
        }

        // ── 心跳机制 ──

        private void StartHeartbeat()
        {
            StopHeartbeat();
            if (ConnectionTimeout > 0)
            {
                _heartbeatTimer = new Timer(async _ => await HeartbeatCallback(),
                    null, TimeSpan.FromSeconds(ConnectionTimeout / 2), TimeSpan.FromSeconds(ConnectionTimeout / 2));
            }
        }

        private void StopHeartbeat()
        {
            _heartbeatTimer?.Dispose();
            _heartbeatTimer = null;
        }

        private async Task HeartbeatCallback()
        {
            if (!IsConnected) return;

            if (LastHeartbeatTime.HasValue)
            {
                var timeSinceLastHeartbeat = DateTime.Now - LastHeartbeatTime.Value;
                if (timeSinceLastHeartbeat.TotalSeconds > ConnectionTimeout)
                {
                    WarnLog($"心跳超时: {timeSinceLastHeartbeat.TotalSeconds:F1}秒");
                    ConnectionStatus = DeviceConnectionStatus.Timeout;
                    return;
                }
            }

            await CheckConnectionAsync();
        }
    }
}
