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
    #region 设备基类
    public abstract partial class Device : IDevice, IDeviceUIInteraction, IDisposable
    {
        private readonly ILogService _logger;
        private DeviceConnectionStatus _connectionStatus = DeviceConnectionStatus.Disconnected;
        private DateTime? _connectedTime;
        private DateTime? _lastHeartbeatTime;
        private Timer? _heartbeatTimer;
        private int _connectionTimeout = 30;
        private bool _disposed = false;
        protected bool _isSimulationMode = false;

        private readonly List<DeviceActiveState> _activeStates = new List<DeviceActiveState>();
        private readonly List<DeviceActiveState> _pausedStates = new List<DeviceActiveState>();
        private readonly object _statesLock = new object();

        protected IDeviceConnectionManager ConnectionManager { get; set; }
        protected string? ComId { get; set; }

        public bool IsSimulationMode
        {
            get => _isSimulationMode;
            set
            {
                _isSimulationMode = value;
                OnPropertyChanged();
                OnSimulationModeChanged(value);
            }
        }

        public event EventHandler<DeviceControlStateChangedEventArgs> ControlStateChanged;

        protected Device()
        {
            _logger = LogManager.GetLogger(GetType().Name);
            InitializeConnectionManager();
        }

        private void InitializeConnectionManager()
        {
            try
            {
                ConnectionManager = DeviceConnectionManagerFactory.GetInstance();
            }
            catch (Exception ex)
            {
                ErrorLog("初始化连接管理器失败", ex);
            }
        }

        /// <inheritdoc/>
        public virtual bool SupportsZLanGateway => false;

        // ── Properties ──

        public string DeviceId { get; set; } = string.Empty;

        // 每台设备一把锁（按驱动类型 + DeviceId 分开）：同一台设备的收发排队做，不会两条命令的帧搅在一起。
        // 原来 13 个 Modbus RTU 驱动各有一份一样的。
        private static readonly System.Collections.Concurrent.ConcurrentDictionary<(Type Driver, string Device), SemaphoreSlim> InstanceLocks = new();

        /// <summary>连接设置里的「Modbus站号」（1–254）；没填、填错了用 fallback（各设备出厂的站号）。</summary>
        protected byte ModbusStation(byte fallback)
        {
            try
            {
                var addr = (int)Parameters.GetValue<double>("Modbus站号");
                return (byte)(addr is >= 1 and <= 254 ? addr : fallback);
            }
            catch { return fallback; }
        }

        /// <summary>这台设备专用的锁：收发之前 WaitAsync，做完 Release。</summary>
        protected SemaphoreSlim GetInstanceLock()
        {
            var key = Parameters?.GetValue<string>("DeviceId") ?? DeviceId ?? "default";
            return InstanceLocks.GetOrAdd((GetType(), key), _ => new SemaphoreSlim(1, 1));
        }
        public string Name { get; protected set; } = string.Empty;
        public string Manufacturer { get; protected set; } = string.Empty;
        public string ImageLocation { get; protected set; } = string.Empty;
        public string Category { get; protected set; } = string.Empty;
        public DeviceParameters Parameters { get; } = new DeviceParameters();
        public List<DeviceCommand> Commands { get; } = new List<DeviceCommand>();

        private List<RegionType> _allowedRegions = new List<RegionType>();

        public virtual List<RegionType> AllowedRegions
        {
            get => _allowedRegions;
            protected set => _allowedRegions = value ?? new List<RegionType>();
        }

        public virtual RegionType AllowedRegion
        {
            get => _allowedRegions.FirstOrDefault();
            protected set
            {
                if (value == RegionType.None)
                {
                    _allowedRegions.Clear();
                }
                else
                {
                    _allowedRegions.Clear();
                    _allowedRegions.Add(value);
                }
                OnPropertyChanged();
                OnPropertyChanged(nameof(AllowedRegions));
            }
        }

        // ── 连接状态相关属性 ──

        public DeviceConnectionStatus ConnectionStatus
        {
            get => _connectionStatus;
            protected set
            {
                if (_connectionStatus != value)
                {
                    var oldStatus = _connectionStatus;
                    _connectionStatus = value;
                    OnPropertyChanged();
                    OnPropertyChanged(nameof(IsConnected));
                    OnConnectionStatusChanged(oldStatus, value);
                }
            }
        }

        public bool IsConnected => ConnectionStatus == DeviceConnectionStatus.Connected;

        public DateTime? ConnectedTime
        {
            get => _connectedTime;
            protected set
            {
                _connectedTime = value;
                OnPropertyChanged();
            }
        }

        public DateTime? LastHeartbeatTime
        {
            get => _lastHeartbeatTime;
            protected set
            {
                _lastHeartbeatTime = value;
                OnPropertyChanged();
            }
        }

        public int ConnectionTimeout
        {
            get => _connectionTimeout;
            set
            {
                _connectionTimeout = value;
                OnPropertyChanged();
            }
        }

        // ── Events ──

        public event PropertyChangedEventHandler? PropertyChanged;
        public event EventHandler<DeviceConnectionStatusChangedEventArgs>? ConnectionStatusChanged;

        protected virtual void OnConnectionStatusChanged(DeviceConnectionStatus oldStatus, DeviceConnectionStatus newStatus)
        {
            InfoLog($"连接状态变更: {oldStatus} -> {newStatus}");
            ConnectionStatusChanged?.Invoke(this, new DeviceConnectionStatusChangedEventArgs(oldStatus, newStatus));

            switch (newStatus)
            {
                case DeviceConnectionStatus.Connected:
                    ConnectedTime = DateTime.Now;
                    LastHeartbeatTime = DateTime.Now;
                    StartAutoCollect();
                    break;
                case DeviceConnectionStatus.Disconnected:
                case DeviceConnectionStatus.Error:
                    ConnectedTime = null;
                    LastHeartbeatTime = null;
                    if (!_flowCollectHold) StopAutoCollect();
                    break;
            }
        }

        // ── Methods ──

        protected void OnPropertyChanged([CallerMemberName] string? name = null)
        {
            PropertyChanged?.Invoke(this, new PropertyChangedEventArgs(name));
        }

        public virtual void Initialize()
        {
            TraceLog("设备初始化开始");
            try
            {
                OnInitialize();
                TraceLog("设备初始化完成");
            }
            catch (Exception ex)
            {
                ErrorLog("设备初始化失败", ex);
                throw;
            }
        }

        public virtual void Shutdown()
        {
            TraceLog("设备关闭开始");
            try
            {
                WaitBounded(DisconnectAsync(), "关闭时断开");
                OnShutdown();
                TraceLog("设备关闭完成");
            }
            catch (Exception ex)
            {
                ErrorLog("设备关闭失败", ex);
                throw;
            }
        }

        protected virtual void OnInitialize() { }
        protected virtual void OnShutdown() { }

        // ── 子类实现的虚方法 ──

        /// <summary>
        /// 具体的连接实现 (子类重写) — Direct 模式下被调用。
        /// </summary>
        protected virtual Task<bool> OnConnectAsync()
        {
            return Task.FromResult(true);
        }

        /// <summary>
        /// 通过 ZLAN 网关连接 (子类重写) — ZLanGateway 模式下被调用。
        /// 默认实现:复用 OnConnectAsync。子类应 override 以提供协议探测逻辑。
        /// </summary>
        protected virtual Task<bool> OnConnectViaGatewayAsync()
        {
            return OnConnectAsync();
        }

        /// <summary>
        /// 具体的断开连接实现 (子类重写)。
        /// </summary>
        protected virtual Task<bool> OnDisconnectAsync()
        {
            return Task.FromResult(true);
        }

        /// <summary>
        /// 具体的连接检查实现 (子类重写) — Direct 模式下被调用。
        /// </summary>
        protected virtual Task<bool> OnCheckConnectionAsync()
        {
            return Task.FromResult(true);
        }

        /// <summary>
        /// 通过 ZLAN 网关检查连接 (子类重写) — ZLanGateway 模式下被调用。
        /// 默认实现:复用 OnConnectViaGatewayAsync。
        /// </summary>
        protected virtual Task<bool> OnCheckConnectionViaGatewayAsync()
        {
            return OnConnectViaGatewayAsync();
        }

        /// <summary>
        /// 创建该设备的字节流通信通道。
        /// 框架层根据该设备实例的"通信方式"参数和绑定关系,
        /// 自动返回 SerialPortTransport 或 TcpClientTransport。
        /// 调用方负责 Dispose 返回的 Transport (推荐 using)。
        /// </summary>
        /// <param name="serialConfig">Direct 模式时使用的串口配置</param>
        protected async Task<IDeviceTransport> CreateTransportAsync(SerialPortConfig serialConfig)
        {
            var mode = GetDeviceCommunicationMode();

            // 集中化:自建云服务器(RemoteServer)模式 —— 所有字节级驱动统一经此走云透传，
            // 无需各驱动自行处理。设备只需配置"通信方式=RemoteServer"+"DTU序列号"。
            if (mode == CommunicationMode.RemoteServer)
            {
                var serialNo = Parameters?.GetValue<string>("DTU序列号");
                if (string.IsNullOrWhiteSpace(serialNo))
                {
                    throw new InvalidOperationException("RemoteServer 模式下必须配置「DTU序列号」(=DTU 的登录包)");
                }
                return new RemoteGatewayTransport(serialNo);
            }

            // 经网关走 MQTT：驱动照旧收发 Modbus 帧，通道那头照说明文件换成 MQTT 消息
            if (mode == CommunicationMode.Mqtt)
            {
                var gateway = DeviceServices.MqttGateway
                    ?? throw new InvalidOperationException("MQTT 通信还没准备好（Runtime 没有启动 MQTT 这一块）");
                return gateway.CreateTransport(DeviceId);
            }

            var factory = DeviceServices.TransportFactory
                ?? throw new InvalidOperationException(
                    "IDeviceTransportFactory 未注册。请确保 Shell 在启动时设置 DeviceServices.TransportFactory。");

            var deviceInstanceId = Parameters?.GetValue<string>("DeviceId") ?? DeviceId;

            // Runtime 的通道管理器要知道是哪台设备来借的（这台删了 / 断开以后，只有它在用的串口才能放掉）
            if (factory is IDeviceLinkFactory links)
            {
                return await links.CreateTransportAsync(
                    this,
                    this.GetType().Name,
                    deviceInstanceId,
                    serialConfig,
                    mode);
            }

            return await factory.CreateTransportAsync(
                this.GetType().Name,
                deviceInstanceId,
                serialConfig,
                mode);
        }

        // ── 日志 ──

        protected void TraceLog(string message) =>
            _logger.LogTrace("[{DeviceName}]: {Message}", Name, message);

        protected void DebugLog(string message) =>
            _logger.LogDebug("[{DeviceName}]: {Message}", Name, message);

        protected void InfoLog(string message) =>
            _logger.LogInformation("[{DeviceName}]: {Message}", Name, message);

        protected void WarnLog(string message) =>
            _logger.LogWarning("[{DeviceName}]: {Message}", Name, message);

        protected void ErrorLog(string message, Exception? exception = null)
        {
            if (exception != null)
                _logger.LogError(exception, "[{DeviceName}]: {Message}", Name, message);
            else
                _logger.LogError("[{DeviceName}]: {Message}", Name, message);
        }

    }
    #endregion
}
