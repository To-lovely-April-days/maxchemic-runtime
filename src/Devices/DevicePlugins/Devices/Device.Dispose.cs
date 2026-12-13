// Device（设备基类）的一部分：关掉和释放。基类的说明在 Device.cs 里。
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
        // ── IDisposable Implementation ──

        public void Dispose()
        {
            Dispose(true);
            GC.SuppressFinalize(this);
        }

        protected virtual void Dispose(bool disposing)
        {
            if (!_disposed)
            {
                if (disposing)
                {
                    StopAutoCollect();
                    StopHeartbeat();
                    WaitBounded(DisconnectAsync(), "释放时断开");
                }
                _disposed = true;
            }
        }

        /// <summary>同步方法（Shutdown / Dispose）里等一个异步操作：最多等 SyncWaitTimeout，超时记警告后放弃，不让调用方永远卡住。</summary>
        protected static readonly TimeSpan SyncWaitTimeout = TimeSpan.FromSeconds(10);

        protected void WaitBounded(Task task, string what)
        {
            try
            {
                if (!task.Wait(SyncWaitTimeout))
                {
                    WarnLog($"{what}超过 {SyncWaitTimeout.TotalSeconds} 秒没有完成，不再等");
                    _ = task.ContinueWith(t => _ = t.Exception, TaskContinuationOptions.OnlyOnFaulted);
                }
            }
            catch (AggregateException ex)
            {
                ErrorLog($"{what}出错", ex.InnerException ?? ex);
            }
        }

        /// <summary>
        /// 给一条命令包一层：记开始 / 完成 / 出错（带用了多久），出错统一包成 DeviceCommandExecutionException。
        /// 以前每个驱动各抄一份（AsyncWrapAction / WrapAction），只有日志开头那几个字不一样；现在驱动里只留一行调这里。
        /// </summary>
        /// <param name="log">驱动自己的日志（日志的类别不变）</param>
        /// <param name="head">日志开头到「-开始]」之前的字，比如 "[磁力搅拌器命令"</param>
        /// <param name="logStart">记不记「开始」那一条（有的驱动原来就不记）</param>
        /// <param name="requireSuccess">读回里有 Success 且是 false 的当成出错（不让「执行成功」盖住「设置失败」）</param>
        /// <param name="before">开始之前先做的事（比如两条命令之间隔够时间）</param>
        /// <summary>合并出来的指令里，「做哪一个」那个参数的名字。</summary>
        public const string MergedChoiceParameter = "Action";
    }
}
