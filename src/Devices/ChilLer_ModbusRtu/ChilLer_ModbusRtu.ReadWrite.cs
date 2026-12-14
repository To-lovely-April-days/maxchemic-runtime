// Chiller_ModbusRTU 的一部分：读写和取值。整个驱动的说明在 ChilLer_ModbusRtu.cs 里。
using DevicePlugins.Devices;
using MaxChemical.Core;
using MaxChemical.Logging;
using System.Collections.Concurrent;
using System.Collections.ObjectModel;
using System.ComponentModel.Composition;
using System.Diagnostics;

namespace Chiller_ModbusRTU
{
    public partial class Chiller_ModbusRTU
    {
        // ── 读 ──

        private static ObservableCollection<ParameterBase> BuildAllOutputs() => new()
        {
            // 系统信息 0x0000~0x001E
            new NumberParameter("RUN_STATE", 0, 4, 0, "机组运行状态 0空闲1准备启动2正常运行3延时停机4故障", true) { Label = "机组运行状态" }.WithChoices((0, "空闲"), (1, "准备启动"), (2, "正常运行"), (3, "延时停机"), (4, "故障")),
            new StringParameter("RUN_STATE_TEXT", "", "运行状态文字"),
            new NumberParameter("INPUT_STATUS", 0, 65535, 0, "输入状态位域", true),
            new NumberParameter("ANTI_FREEZE_TEMP", -55.0, 99.9, 0, "防冻温度", true, "℃") { DecimalPlaces = 1 },
            new NumberParameter("RELAY_STATUS", 0, 65535, 0, "继电器状态位域", true),
            //new NumberParameter("FAULT_STATUS1", 0, 65535, 0, "故障状态位 1", true),
            //new NumberParameter("FAULT_STATUS2", 0, 65535, 0, "故障状态位 2", true),
            //new NumberParameter("FAULT_STATUS3", 0, 65535, 0, "故障状态位 3", true),
            new NumberParameter("LIQUID_TEMP", -100, 200, 0, "液体温度", true, "℃") { DecimalPlaces = 1 },
            //new NumberParameter("COMP1_CURRENT", 0, 100, 0, "1#压缩机电流", true, "A") { DecimalPlaces = 1 },
            //new NumberParameter("COMP2_CURRENT", 0, 100, 0, "2#压缩机电流", true, "A") { DecimalPlaces = 1 },
            //new NumberParameter("CHILLED_PUMP_CURRENT", 0, 100, 0, "冷冻泵电流", true, "A") { DecimalPlaces = 1 },
            //new NumberParameter("COOLING_PUMP_CURRENT", 0, 100, 0, "冷却泵电流", true, "A") { DecimalPlaces = 1 },
            //new NumberParameter("COMP1_RUN_HOURS", 0, 65535, 0, "1#压缩机累计运行时间-小时", true, "h"),
            //new NumberParameter("COMP1_RUN_MINUTES", 0, 59, 0, "1#压缩机累计运行时间-分钟", true, "min"),
            //new NumberParameter("COMP2_RUN_HOURS", 0, 65535, 0, "2#压缩机累计运行时间-小时", true, "h"),
            //new NumberParameter("COMP2_RUN_MINUTES", 0, 59, 0, "2#压缩机累计运行时间-分钟", true, "min"),
            //new StringParameter("FAULT_TEXT", "", "故障明细(位域翻译)"),
            //new NumberParameter("DISPLAY_FAULT1", 0, 65535, 0, "显示故障信息1", true),
            //new NumberParameter("DISPLAY_FAULT2", 0, 65535, 0, "显示故障信息2", true),
            //new NumberParameter("DISPLAY_FAULT3", 0, 65535, 0, "显示故障信息3", true),
            //new NumberParameter("DISPLAY_FAULT4", 0, 65535, 0, "显示故障信息4", true),
            //new NumberParameter("DISPLAY_FAULT5", 0, 65535, 0, "显示故障信息5", true),
            //new NumberParameter("DISPLAY_FAULT6", 0, 65535, 0, "显示故障信息6", true),
            //new NumberParameter("DISPLAY_FAULT7", 0, 65535, 0, "显示故障信息7", true),
            //new NumberParameter("DISPLAY_FAULT8", 0, 65535, 0, "显示故障信息8", true),
            //new NumberParameter("DISPLAY_FAULT9", 0, 65535, 0, "显示故障信息9", true),
            //new NumberParameter("DISPLAY_FAULT10", 0, 65535, 0, "显示故障信息10", true),
            //new NumberParameter("DISPLAY_FAULT11", 0, 65535, 0, "显示故障信息11", true),
            //new NumberParameter("DISPLAY_FAULT12", 0, 65535, 0, "显示故障信息12", true),
            //new NumberParameter("DISPLAY_FAULT13", 0, 65535, 0, "显示故障信息13", true),
            //new NumberParameter("DISPLAY_FAULT14", 0, 65535, 0, "显示故障信息14", true),
            //new NumberParameter("DISPLAY_FAULT15", 0, 65535, 0, "显示故障信息15", true),

            // 版本信息 0x0100
            new StringParameter("VERSION", "", "软件版本信息(ASCII)"),

            // 常规参数 0x0400~0x0408
            new NumberParameter("PARAM_0000", 0, 65535, 0, "常规参数 0x0000", true),
            new NumberParameter("SET_TEMP", 0, 350, 0, "设定温度", true, "℃") { DecimalPlaces = 1 },
            new NumberParameter("PARAM_0002", 0, 65535, 0, "常规参数 0x0002(备用)", true),
            new NumberParameter("START_STOP_MODE", 0, 2, 0, "起停方式 0本地1本地+远程2远程", true),
            new NumberParameter("COMPRESSOR_SELECT", 1, 2, 1, "压缩机使用选择 1=1# / 2=2#", true) { Label = "压缩机使用选择" }.WithChoices((1, "1# 压缩机"), (2, "2# 压缩机")),
            new NumberParameter("LANGUAGE", 0, 1, 0, "多语言 0中文1英文", true),
            new NumberParameter("COMM_ADDRESS", 0, 99, 0, "通讯地址", true),
            new NumberParameter("BAUD_RATE", 0, 2, 0, "波特率编码 0=19200 / 1=9600 / 2=4800", true) { Label = "波特率" }.WithChoices((0, "19200"), (1, "9600"), (2, "4800")),
            new NumberParameter("PARITY", 0, 2, 0, "校验位编码 0无1奇2偶", true) { Label = "校验位" }.WithChoices((0, "无校验"), (1, "奇校验"), (2, "偶校验")),

            // 厂家参数（按文档表 2-4 全部列出）
            // 真机没有厂家参数块(0x0500 返回 0x02 非法地址),以下输出全部不可读,仅保留清单备查
            //new NumberParameter("F_ONE_KEY_START", 0, 1, 0, "一键启动", true),
            //new NumberParameter("F_AUTO_START_ON_POWER", 0, 1, 0, "来电自动启动", true),
            //new NumberParameter("F_ALARM_OUTPUT_MODE", 0, 1, 0, "报警输出方式", true),
            //new NumberParameter("F_ALARM_OUTPUT_TYPE", 0, 1, 0, "报警输出类型", true),
            //new NumberParameter("F_DI5_SELECT", 0, 1, 0, "DI5 输入选择", true),
            //new NumberParameter("F_DI9_SELECT", 0, 2, 0, "DI9 输入选择", true),
            //new NumberParameter("F_WATER_LEVEL_LOW_ACTION", 0, 1, 0, "水位低处理", true),
            //new NumberParameter("F_WATER_FLOW_LOW_ACTION", 0, 1, 0, "水流不足处理", true),
            //new NumberParameter("F_THREE_PHASE_DETECT", 0, 2, 0, "三相电检测", true),
            //new NumberParameter("F_DI1_SELECT", 0, 1, 0, "DI1 输入选择", true),
            //new NumberParameter("F_COMPRESSOR_COUNT", 1, 2, 2, "压缩机个数", true),
            //new NumberParameter("F_LOAD_DEVIATION", 0, 10, 1, "加载偏差", true, "") { DecimalPlaces = 1 },
            //new NumberParameter("F_UNLOAD_DEVIATION", 0, 10, 1, "卸载偏差", true, "") { DecimalPlaces = 1 },
            //new NumberParameter("F_SET_TEMP_MAX", -50, 99.9, 30, "设定温度最大值", true, "℃") { DecimalPlaces = 1 },
            //new NumberParameter("F_SET_TEMP_MIN", -50, 99.9, 5, "设定温度最小值", true, "℃") { DecimalPlaces = 1 },
            //new NumberParameter("F_LIQUID_TEMP_COMP", -9.9, 9.9, 0, "液体探头温度补偿", true, "℃") { DecimalPlaces = 1 },
            //new NumberParameter("F_LOW_TEMP_PROTECT", -55, 99.9, 4, "低温保护", true, "℃") { DecimalPlaces = 1 },
            //new NumberParameter("F_OVER_TEMP_WARN", 0, 99.9, 50, "超温预警", true, "℃") { DecimalPlaces = 1 },
            //new NumberParameter("F_OVER_TEMP_ALARM", 0, 99.9, 60, "超温报警", true, "℃") { DecimalPlaces = 1 },
            //new NumberParameter("F_OVER_TEMP_HYSTERESIS", 0, 99.9, 5, "超温回差", true, "℃") { DecimalPlaces = 1 },
            //new NumberParameter("F_ANTI_FREEZE_TEMP_COMP", -9.9, 9.9, 0, "防冻探头温度补偿", true, "℃") { DecimalPlaces = 1 },
            //new NumberParameter("F_CHILLED_START_DELAY", 1, 255, 10, "冷冻启动延时", true),
            //new NumberParameter("F_COOLING_START_DELAY", 1, 255, 10, "冷却启动延时", true),
            //new NumberParameter("F_ENERGY_CYCLE", 0, 255, 5, "能量调节周期", true),
            //new NumberParameter("F_COMPRESSOR_PROTECT", 0, 255, 60, "压缩机保护", true),
            //new NumberParameter("F_GENERAL_FAULT_CLEAR", 0, 255, 2, "一般故障消", true),
            //new NumberParameter("F_WATER_FLOW_DELAY", 0, 255, 10, "水流不足延时", true),
            //new NumberParameter("F_LOW_PRESSURE_DELAY", 0, 255, 60, "低压检测延时", true),
            //new NumberParameter("F_LOW_PRESSURE_CLEAR", 0, 255, 5, "低压消", true),
            //new NumberParameter("F_CURRENT_DETECT", 0, 1, 0, "电流检测", true),
            //new NumberParameter("F_COMP1_RATED_CURRENT", 0, 35, 0.3, "1#压缩机额定电流", true, "A") { DecimalPlaces = 1 },
            //new NumberParameter("F_COMP2_RATED_CURRENT", 0, 35, 0.3, "2#压缩机额定电流", true, "A") { DecimalPlaces = 1 },
            //new NumberParameter("F_CHILLED_PUMP_RATED", 0, 35, 0.3, "冷冻泵额定电流", true, "A") { DecimalPlaces = 1 },
            //new NumberParameter("F_COOLING_PUMP_RATED", 0, 35, 0.3, "冷却泵额定电流", true, "A") { DecimalPlaces = 1 },
            //new NumberParameter("F_CHILLED_OVERLOAD", 0, 1, 0, "冷冻过载 常开~常闭", true),
            //new NumberParameter("F_CHILLED_FLOW_SWITCH", 0, 1, 0, "冷冻水流开关 常开~常闭", true),
            //new NumberParameter("F_WATER_LEVEL_SWITCH", 0, 1, 0, "水位开关 常开~常闭", true),
            //new NumberParameter("F_COMPRESSOR_OVERLOAD", 0, 1, 0, "压缩机过载 常开~常闭", true),
            //new NumberParameter("F_COMPRESSOR_LOW_PRESS", 0, 1, 0, "压缩机低压 常开~常闭", true),
            //new NumberParameter("F_COMPRESSOR_HIGH_PRESS", 0, 1, 0, "压缩机高压 常开~常闭", true),
            //new NumberParameter("F_THREE_PHASE_FAULT", 0, 1, 0, "三相电源故障 常开~常闭", true),
            //new NumberParameter("F_COOLING_OVERLOAD", 0, 1, 0, "冷却过载 常开~常闭", true),

            new BooleanParameter("Success", false, "是否取到有效数据", true),
        };

        private async Task<DeviceParameters> ReadAllAsync()
        {
            var o = new DeviceParameters { Variables = BuildAllOutputs() };
            if (IsSimulationMode) { FillSimulated(o); return o; }

            // 系统信息:真机实测一次最多干净回 16 个寄存器(0x0000~0x000F)。
            // 一次读 31 个的应答前 16 个是真实数据、尾部是脏缓冲(混着上一帧碎片)且 CRC 错误,
            // 会导致整条命令失败。屏幕与命令输出用到的寄存器全部在前 16 个之内。
            ushort[] sys = await ReadRegistersAsync(Regs.SystemBlockStart, Regs.SystemBlockReadCount, CancellationToken.None);
            if (sys.Length < Regs.SystemBlockReadCount) { o.SetValue("Success", false); return o; }
            ushort S(ushort addr) => sys[addr - Regs.SystemBlockStart];

            o.SetValue("RUN_STATE", (double)S(Regs.RunState));
            o.SetValue("RUN_STATE_TEXT", RunStateText.Describe(S(Regs.RunState)));
            o.SetValue("INPUT_STATUS", (double)S(Regs.InputStatus));
            o.SetValue("ANTI_FREEZE_TEMP", Tenths(S(Regs.AntiFreezeTemp)));
            o.SetValue("RELAY_STATUS", (double)S(Regs.RelayStatus));
            o.SetValue("FAULT_STATUS1", (double)S(Regs.FaultStatus1));
            o.SetValue("FAULT_STATUS2", (double)S(Regs.FaultStatus2));
            o.SetValue("FAULT_STATUS3", (double)S(Regs.FaultStatus3));
            o.SetValue("LIQUID_TEMP", Tenths(S(Regs.LiquidTemp)));
            o.SetValue("COMP1_CURRENT", Tenths(S(Regs.Comp1Current)));
            o.SetValue("COMP2_CURRENT", Tenths(S(Regs.Comp2Current)));
            o.SetValue("CHILLED_PUMP_CURRENT", Tenths(S(Regs.ChilledPumpCurrent)));
            o.SetValue("COOLING_PUMP_CURRENT", Tenths(S(Regs.CoolingPumpCurrent)));
            o.SetValue("COMP1_RUN_HOURS", (double)S(Regs.Comp1RunHours));
            o.SetValue("COMP1_RUN_MINUTES", (double)S(Regs.Comp1RunMinutes));
            o.SetValue("COMP2_RUN_HOURS", (double)S(Regs.Comp2RunHours));
            o.SetValue("COMP2_RUN_MINUTES", (double)S(Regs.Comp2RunMinutes));
            o.SetValue("FAULT_TEXT", DescribeAlarms(S(Regs.FaultStatus1), S(Regs.FaultStatus2)));
            //o.SetValue("DISPLAY_FAULT1", (double)S(Regs.DisplayFault1));
            //o.SetValue("DISPLAY_FAULT2", (double)S(Regs.DisplayFault2));
            //o.SetValue("DISPLAY_FAULT3", (double)S(Regs.DisplayFault3));
            //o.SetValue("DISPLAY_FAULT4", (double)S(Regs.DisplayFault4));
            //o.SetValue("DISPLAY_FAULT5", (double)S(Regs.DisplayFault5));
            //o.SetValue("DISPLAY_FAULT6", (double)S(Regs.DisplayFault6));
            //o.SetValue("DISPLAY_FAULT7", (double)S(Regs.DisplayFault7));
            //o.SetValue("DISPLAY_FAULT8", (double)S(Regs.DisplayFault8));
            //o.SetValue("DISPLAY_FAULT9", (double)S(Regs.DisplayFault9));
            //o.SetValue("DISPLAY_FAULT10", (double)S(Regs.DisplayFault10));
            //o.SetValue("DISPLAY_FAULT11", (double)S(Regs.DisplayFault11));
            //o.SetValue("DISPLAY_FAULT12", (double)S(Regs.DisplayFault12));
            //o.SetValue("DISPLAY_FAULT13", (double)S(Regs.DisplayFault13));
            //o.SetValue("DISPLAY_FAULT14", (double)S(Regs.DisplayFault14));
            //o.SetValue("DISPLAY_FAULT15", (double)S(Regs.DisplayFault15));

            // 版本信息 0x0100:真机不支持(0x02 非法地址),输出留空
            o.SetValue("VERSION", "");

            // 常规参数 0x0400~0x0408:真机对 0x04xx 区忽略读取数量、每次只回 1 个寄存器,
            // 所以逐寄存器读;个别地址真机上不存在(0x02)时跳过,不影响整体成功。
            await ReadParamAsync(o, Regs.Param0000, "PARAM_0000", raw => (double)raw);
            await ReadParamAsync(o, Regs.SetTemp, "SET_TEMP", Tenths);
            await ReadParamAsync(o, Regs.Param0002, "PARAM_0002", raw => (double)raw);
            await ReadParamAsync(o, Regs.StartStopMode, "START_STOP_MODE", raw => (double)raw);
            await ReadParamAsync(o, Regs.CompressorSelect, "COMPRESSOR_SELECT", raw => (double)raw);
            await ReadParamAsync(o, Regs.Language, "LANGUAGE", raw => (double)raw);
            await ReadParamAsync(o, Regs.CommAddress, "COMM_ADDRESS", raw => (double)raw);
            await ReadParamAsync(o, Regs.BaudRate, "BAUD_RATE", raw => (double)raw);
            await ReadParamAsync(o, Regs.Parity, "PARITY", raw => (double)raw);

            // 厂家参数 0x0500~0x054F:真机不支持(0x02 非法地址),整段跳过不再读取

            o.SetValue("Success", true);
            return o;
        }

        /// <summary>
        /// 逐寄存器读常规参数:真机对 0x04xx 区忽略读取数量、只回 1 个寄存器。
        /// 读失败(该地址真机上不存在/超时)只记日志不抛,不影响整条「获取所有数据」的成功。
        /// </summary>
        private async Task ReadParamAsync(DeviceParameters o, ushort addr, string key, Func<ushort, double> convert)
        {
            try
            {
                ushort[] r = await ReadRegistersAsync(addr, 1, CancellationToken.None, quiet: true);
                if (r.Length == 1) o.SetValue(key, convert(r[0]));
            }
            catch (Exception ex)
            {
                _logger.LogWarning($"[冷水机] 读参数 0x{addr:X4} 失败:{ex.Message}");
            }
        }

        private async Task<DeviceParameters> ReadAlarmsAsync()
        {
            var o = new DeviceParameters
            {
                Variables = new ObservableCollection<ParameterBase>
                {
                    new BooleanParameter("HasAlarm", false, "是否有报警", true),
                    new NumberParameter("Count", 0, 64, 0, "报警条数", true),
                    new StringParameter("Alarms", "", "报警明细"),
                    new BooleanParameter("Success", false, "是否读到"),
                }
            };

            if (IsSimulationMode) { o.SetValue("Success", true); return o; }

            ushort[] r = await ReadRegistersAsync(Regs.FaultStatus1, 3, CancellationToken.None);
            if (r.Length < 3) return o;

            var list = CollectAlarms(r[0], r[1]);
            o.SetValue("HasAlarm", list.Count > 0);
            o.SetValue("Count", (double)list.Count);
            o.SetValue("Alarms", string.Join("、", list));
            o.SetValue("Success", true);
            return o;
        }

        // ── 取值与文字 ──

        /// <summary>寄存器值 → 一位小数的实际值。s16 负数按补码。</summary>
        private static double Tenths(ushort raw) => (short)raw / 10.0;

        private static List<string> CollectAlarms(ushort fault1, ushort fault2)
        {
            var list = new List<string>();
            for (int i = 0; i < Fault1Bits.Names.Length; i++)
                if ((fault1 >> i & 1) != 0) list.Add(Fault1Bits.Names[i]);
            for (int i = 0; i < Fault2Bits.Names.Length; i++)
                if ((fault2 >> i & 1) != 0) list.Add(Fault2Bits.Names[i]);
            return list;
        }

        private static string DescribeAlarms(ushort fault1, ushort fault2)
        {
            var list = CollectAlarms(fault1, fault2);
            return list.Count == 0 ? "" : string.Join("、", list);
        }

        /// <summary>模拟模式下造一份看起来合理的读数,方便无仪器时调流程和屏幕。</summary>
        private static void FillSimulated(DeviceParameters o)
        {
            double t = Environment.TickCount64 / 1000.0;

            //o.SetValue("RUN_STATE", 2d);
            //o.SetValue("RUN_STATE_TEXT", RunStateText.Describe(2));
            //o.SetValue("INPUT_STATUS", 0d);
            o.SetValue("ANTI_FREEZE_TEMP", 4.0);
            //o.SetValue("RELAY_STATUS", 0x0101);
            //o.SetValue("FAULT_STATUS1", 0d);
            //o.SetValue("FAULT_STATUS2", 0d);
            //o.SetValue("FAULT_STATUS3", 0d);
                o.SetValue("LIQUID_TEMP", Math.Round(7.0 + 0.5 * Math.Sin(t / 9.0), 1));
            //o.SetValue("COMP1_CURRENT", Math.Round(12.0 + 0.5 * Math.Sin(t / 5.0), 1));
            //o.SetValue("COMP2_CURRENT", Math.Round(11.5 + 0.5 * Math.Cos(t / 5.0), 1));
            //o.SetValue("CHILLED_PUMP_CURRENT", 3.5);
            //o.SetValue("COOLING_PUMP_CURRENT", 3.2);
            //o.SetValue("COMP1_RUN_HOURS", 1234d);
            //o.SetValue("COMP1_RUN_MINUTES", 25d);
            //o.SetValue("COMP2_RUN_HOURS", 987d);
            //o.SetValue("COMP2_RUN_MINUTES", 12d);
            //o.SetValue("FAULT_TEXT", "");
            for (int i = 1; i <= 15; i++) o.SetValue($"DISPLAY_FAULT{i}", 0d);

            //o.SetValue("VERSION", "A1.59360A.TY.B30M.V00A400");
            //o.SetValue("PARAM_0000", 0d);
                 o.SetValue("SET_TEMP", 8.0);
            //o.SetValue("PARAM_0002", 0d);
            //o.SetValue("START_STOP_MODE", 1d);
            //o.SetValue("COMPRESSOR_SELECT", 2d);
            //o.SetValue("LANGUAGE", 0d);
            //o.SetValue("COMM_ADDRESS", 1d);
            //o.SetValue("BAUD_RATE", 1d);
            //o.SetValue("PARITY", 0d);

            //o.SetValue("F_ONE_KEY_START", 0d);
            //o.SetValue("F_AUTO_START_ON_POWER", 0d);
            //o.SetValue("F_ALARM_OUTPUT_MODE", 0d);
            //o.SetValue("F_ALARM_OUTPUT_TYPE", 0d);
            //o.SetValue("F_DI5_SELECT", 0d);
            //o.SetValue("F_DI9_SELECT", 0d);
            //o.SetValue("F_WATER_LEVEL_LOW_ACTION", 0d);
            //o.SetValue("F_WATER_FLOW_LOW_ACTION", 0d);
            //o.SetValue("F_THREE_PHASE_DETECT", 0d);
            //o.SetValue("F_DI1_SELECT", 0d);
            //o.SetValue("F_COMPRESSOR_COUNT", 2d);
            //o.SetValue("F_LOAD_DEVIATION", 1.0);
            //o.SetValue("F_UNLOAD_DEVIATION", 1.0);
            //o.SetValue("F_SET_TEMP_MAX", 30.0);
            //o.SetValue("F_SET_TEMP_MIN", 5.0);
            //o.SetValue("F_LIQUID_TEMP_COMP", 0.0);
            //o.SetValue("F_LOW_TEMP_PROTECT", 4.0);
            //o.SetValue("F_OVER_TEMP_WARN", 50.0);
            //o.SetValue("F_OVER_TEMP_ALARM", 60.0);
            //o.SetValue("F_OVER_TEMP_HYSTERESIS", 5.0);
                 o.SetValue("F_ANTI_FREEZE_TEMP_COMP", 0.0);
            //o.SetValue("F_CHILLED_START_DELAY", 10d);
            //o.SetValue("F_COOLING_START_DELAY", 10d);
            //o.SetValue("F_ENERGY_CYCLE", 5d);
            //o.SetValue("F_COMPRESSOR_PROTECT", 60d);
            //o.SetValue("F_GENERAL_FAULT_CLEAR", 2d);
            //o.SetValue("F_WATER_FLOW_DELAY", 10d);
            //o.SetValue("F_LOW_PRESSURE_DELAY", 60d);
            //o.SetValue("F_LOW_PRESSURE_CLEAR", 5d);
            //o.SetValue("F_CURRENT_DETECT", 0d);
            //o.SetValue("F_COMP1_RATED_CURRENT", 30.0);
            //o.SetValue("F_COMP2_RATED_CURRENT", 30.0);
            //o.SetValue("F_CHILLED_PUMP_RATED", 3.0);
            //o.SetValue("F_COOLING_PUMP_RATED", 3.0);
            //o.SetValue("F_CHILLED_OVERLOAD", 0d);
            //o.SetValue("F_CHILLED_FLOW_SWITCH", 0d);
            //o.SetValue("F_WATER_LEVEL_SWITCH", 0d);
            //o.SetValue("F_COMPRESSOR_OVERLOAD", 0d);
            //o.SetValue("F_COMPRESSOR_LOW_PRESS", 0d);
            //o.SetValue("F_COMPRESSOR_HIGH_PRESS", 0d);
            //o.SetValue("F_THREE_PHASE_FAULT", 0d);
            //o.SetValue("F_COOLING_OVERLOAD", 0d);

            o.SetValue("Success", true);
        }
        // ── 参数校验 ──

        private static double RequiredNumber(DeviceParameters? p, string name, double min, double max)
        {
            double? v = p?.GetNullableValue<double>(name);
            if (!v.HasValue || !double.IsFinite(v.Value) || v.Value < min || v.Value > max)
                throw new ArgumentException($"参数 {name} 必须提供且位于 {min}~{max} 范围内");
            return v.Value;
        }

        private static ushort RequiredInteger(DeviceParameters? p, string name, int min, int max)
        {
            double v = RequiredNumber(p, name, min, max);
            if (v != Math.Truncate(v)) throw new ArgumentException($"参数 {name} 必须是整数");
            return checked((ushort)v);
        }
    }
}
