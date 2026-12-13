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

        ~Device()
        {
            Dispose(false);
        }
    }
}
