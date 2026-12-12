using System.Collections.Generic;
using System.Threading.Tasks;

namespace DevicePlugins.Devices
{
    /// <summary>
    /// 这台设备的驱动里有「测自己、调别的设备」的反馈回路（天平按重量调泵速、微反应器按物料温度调高低温循环器）。
    ///
    /// 这种回路是直接写那台设备在 PLC 上的点位的，那台设备自己的驱动不知道有人在控制它。所以那台设备要进安全态
    /// （联锁触发、急停、Runtime 退出）之前，Runtime 先问一遍所有实现了这个接口的设备，把正在控制它的回路停掉——
    /// 不然设备刚停下来，回路下一个周期又把它打开了。
    ///
    /// 这是过渡的做法（2026-12-12 第 0 批，只堵漏洞、不改结构）。以后回路从驱动里拿出来交给 Runtime 管，
    /// 见 docs/architecture/控制回路设计.md，到那时这个接口就不需要了。
    /// </summary>
    public interface IDrivesOtherDevices
    {
        /// <summary>
        /// 现在正被这台设备的回路控制着的设备，用它们在 PLC 上的编号（那台设备「DeviceId」参数里填的，比如 P0101、TC0101）。
        /// 没有回路在跑就是空的。
        /// </summary>
        IReadOnlyCollection<string> DrivenPlcIds { get; }

        /// <summary>
        /// 停掉对这台设备的控制。只停回路，不往那台设备写任何东西（它马上要自己进安全态）。
        /// </summary>
        Task StopDrivingAsync(string plcId, string why);
    }
}
