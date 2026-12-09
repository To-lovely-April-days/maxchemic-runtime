using System.Threading;
using System.Threading.Tasks;

namespace DevicePlugins.Devices
{
    /// <summary>
    /// 可选接口：驱动知道自己怎样算「安全」（停泵、关加热、关阀……）时实现它。
    ///
    /// Runtime 在这些情况下调用：流程被中止、急停、Runtime 正常关闭、通讯中断策略要求、
    /// 恢复模式下有人选择安全停止。没实现这个接口的设备，Runtime 退回调用 StopAllActiveStatesAsync。
    ///
    /// 注意：这只是监控层尽力而为。真正的安全保障要靠设备自身或 PLC 的断线保护（架构 1.3、4.2.5）。
    /// 实现要尽快返回、可以重复调用、不要弹任何界面；ct 到期时放弃并抛 OperationCanceledException。
    /// </summary>
    public interface ISafeStateCapable
    {
        Task EnterSafeStateAsync(SafeStateReason reason, CancellationToken ct);
    }

    public enum SafeStateReason
    {
        /// <summary>有人按了急停或手动要求安全停止。</summary>
        Manual,
        /// <summary>流程被中止或出错按 Abort 策略处理。</summary>
        FlowAborted,
        /// <summary>Runtime 正常关闭（服务停止）。</summary>
        RuntimeShutdown,
        /// <summary>按配置的通讯中断策略触发。</summary>
        CommunicationLost,
        /// <summary>崩溃恢复后，有人选择了安全停止。</summary>
        Recovery,
    }
}
