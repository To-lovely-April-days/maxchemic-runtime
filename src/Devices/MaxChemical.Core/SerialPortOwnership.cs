namespace MaxChemical.Core
{
    /// <summary>
    /// 进程内串口占用登记。Runtime 的串口通道和少数自己开串口的驱动（持续推流的触摸屏酸度计、
    /// 要控制 DTR/RTS 的水质仪）打开串口前先登记，关掉时注销。
    ///
    /// 作用：两边配到同一个 COM 口时，后来的一方得到明确的「COMx 已被 XX 占用」，
    /// 而不是 Windows 的「拒绝访问」，也不会出现一边关口把另一边的通讯打断的情况。
    /// </summary>
    public static class SerialPortOwnership
    {
        private static readonly object Gate = new object();
        private static readonly Dictionary<string, string> Owners = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);

        /// <summary>登记占用。同一个 owner 重复登记算成功。被别人占着返回 false，currentOwner 是占用者。</summary>
        public static bool TryAcquire(string portName, string owner, out string? currentOwner)
        {
            var key = Normalize(portName);
            lock (Gate)
            {
                if (Owners.TryGetValue(key, out var existing) && existing != owner)
                {
                    currentOwner = existing;
                    return false;
                }
                Owners[key] = owner;
                currentOwner = null;
                return true;
            }
        }

        /// <summary>注销占用。只有占用者本人注销才生效。</summary>
        public static void Release(string portName, string owner)
        {
            var key = Normalize(portName);
            lock (Gate)
            {
                if (Owners.TryGetValue(key, out var existing) && existing == owner)
                    Owners.Remove(key);
            }
        }

        public static string? OwnerOf(string portName)
        {
            lock (Gate)
            {
                return Owners.TryGetValue(Normalize(portName), out var o) ? o : null;
            }
        }

        private static string Normalize(string portName) => (portName ?? string.Empty).Trim();
    }
}
