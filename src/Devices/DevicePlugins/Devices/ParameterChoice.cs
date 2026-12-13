// 参数的「几选一」选项（2026-12-14）。
// 有些指令的参数是个数，但其实是选项：0=本地 / 1=本地+远程 / 2=远程。以前界面上是个数字框，要人记住哪个数是什么意思。
// 现在驱动给参数写上选项，界面画成按钮 / 下拉，上面写的是意思。发给设备的值不变：选了哪个，就是原来填的那个数。
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text.RegularExpressions;

namespace DevicePlugins.Devices
{
    /// <summary>参数的一个选项：Value 是发给设备的值（数写成字符串，布尔写 true / false），Label 是界面上写的意思。</summary>
    public sealed record ParameterChoice(string Value, string Label)
    {
        /// <summary>
        /// 从一句说明里拆出选项。认这几种写法（分隔可以是 / , ; 或者空格）：
        /// 「0=禁用 / 1=使用」「0 关闭 / 1 打开 / 2 翻转」「19200(编码 0) / 9600(编码 1)」「0=PH 1=MV 2=ORP」；
        /// 开头的「0x0003:」和第一个句号后面的话不算。
        /// 至少两项、数不重复、都是 min–max 里的整数才算数；带「5~20」这种范围的、有一项拆不出来的，一律返回空的——不猜。
        /// </summary>
        /// <summary>从指令名里取参数在界面上的名字：「设置起停方式」→「起停方式」。</summary>
        public static string NameOf(string commandName)
        {
            var n = (commandName ?? "").Trim();
            foreach (var prefix in new[] { "设置", "切换" })
                if (n.StartsWith(prefix, StringComparison.Ordinal) && n.Length > prefix.Length) return n[prefix.Length..].Trim();
            return n;
        }

        // 斜杠后面跟着数才算分隔——「0=ppt,1=mg/L」里的斜杠是单位的一部分
        private static bool StartsNextChoice(string t, int from)
        {
            while (from < t.Length && char.IsWhiteSpace(t[from])) from++;
            return from < t.Length && char.IsDigit(t[from]);
        }

        public static IReadOnlyList<ParameterChoice> Parse(string? text, double min, double max)
        {
            var none = Array.Empty<ParameterChoice>();
            if (string.IsNullOrWhiteSpace(text)) return none;
            var t = Regex.Replace(text.Trim(), @"^0x[0-9A-Fa-f]{2,4}\s*[:：]\s*", "");
            var stop = t.IndexOf('。');
            if (stop >= 0) t = t[..stop];
            if (t.Contains('~') || t.Contains('～')) return none;

            // 按 / , ; 分开；括号里的不当分隔
            var pieces = new List<string>();
            int depth = 0, start = 0;
            for (var i = 0; i < t.Length; i++)
            {
                var ch = t[i];
                if (ch == '(' || ch == '（') depth++;
                else if (ch == ')' || ch == '）') depth = Math.Max(0, depth - 1);
                else if (depth == 0 && (ch == ',' || ch == ';' || ch == '，' || ch == '；' || (ch == '/' && StartsNextChoice(t, i + 1))))
                {
                    pieces.Add(t[start..i]);
                    start = i + 1;
                }
            }
            pieces.Add(t[start..]);
            if (pieces.Count == 1)   // 「0=PH 1=MV 2=ORP」：用空格隔开的
                pieces = Regex.Split(t.Trim(), @"\s+(?=\d+\s*=)").ToList();

            var found = new List<ParameterChoice>();
            foreach (var raw in pieces)
            {
                var piece = raw.Trim();
                string number, label;
                var m = Regex.Match(piece, @"^(\d+)\s*(?:=|\s)\s*(\S.*)$");
                if (m.Success)
                {
                    number = m.Groups[1].Value;
                    label = m.Groups[2].Value.Trim();
                }
                else
                {
                    m = Regex.Match(piece, @"^(\S.*?)\s*[（(]编码\s*(\d+)[)）]$");
                    if (!m.Success) return none;
                    number = m.Groups[2].Value;
                    label = m.Groups[1].Value.Trim();
                }
                number = number.TrimStart('0').Length == 0 ? "0" : number.TrimStart('0');
                var value = double.Parse(number, CultureInfo.InvariantCulture);
                if (value < min || value > max || label.Length == 0 || found.Any(c => c.Value == number)) return none;
                found.Add(new ParameterChoice(number, label));
            }
            return found.Count >= 2 ? found : none;
        }
    }

    public static class ParameterChoiceExtensions
    {
        /// <summary>这个数其实是几选一：每个数是什么意思。</summary>
        public static NumberParameter WithChoices(this NumberParameter p, params (double Value, string Label)[] choices)
        {
            p.Choices = choices.Select(c => new ParameterChoice(c.Value.ToString(CultureInfo.InvariantCulture), c.Label)).ToList();
            return p;
        }

        /// <summary>
        /// 这个数其实是几选一，意思已经写在一句说明里了（「0=本地 / 1=本地+远程 / 2=远程」）：照那句话拆出选项。
        /// 拆不出来就什么都不做，还是填数。
        /// 参数自己的说明就是这句话时，界面上的名字用 label（不给就叫「选择」）——不然标题会是一长串「0=… / 1=…」。
        /// </summary>
        public static NumberParameter WithChoices(this NumberParameter p, string? text, string? label = null)
        {
            var parsed = ParameterChoice.Parse(text, p.MinValue, p.MaxValue);
            if (parsed.Count == 0) return p;
            p.Choices = parsed;
            if (label != null) p.Label = label;
            else if (ParameterChoice.Parse(p.HelpText, p.MinValue, p.MaxValue).Count > 0) p.Label = "选择";
            return p;
        }

        /// <summary>开和关各是什么意思（「抬起」/「放下」）：界面上开关旁边写这个，不写「是 / 否」。</summary>
        public static BooleanParameter WithLabels(this BooleanParameter p, string whenTrue, string whenFalse)
        {
            p.Choices = new[] { new ParameterChoice("true", whenTrue), new ParameterChoice("false", whenFalse) };
            return p;
        }
    }
}
