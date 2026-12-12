/**
 * 设备指令的图标（驱动没有给图标，按指令名里的字挑）。2026-12-12 和用户一起重新设计的规则：
 *
 *   图标说的是「对象」：同一个物理量、同一种部件永远是同一个图标，读它和设它图标一样（温度 = 温度计，压力 = 表盘，泵 = 泵…）。
 *   外面的样子说的是「干什么」（commandForm），三档轻重，颜色都是主色：
 *     read 读（获取、读取、查询）      白底 + 浅色细圈 + 线条图标
 *     set  设（设置一个数）            很浅的主色底 + 实心图标
 *     act  动作（启动、停止、吸液…）    白底 + 主色的圈 + 实心图标（它会让设备真的动起来，最显眼）
 *
 * 原来的规则只看几个字，302 条指令里 116 条都是同一个「闪电」、26 条「获取…」都是同一个「信号」。
 * 设计器（pages/designer）和运行页（pages/run）用的是这同一份，别各写各的。
 */
export type CommandForm = "read" | "set" | "act";

export function commandForm(name: string): CommandForm {
  const s = name.trim();
  if (/^(获取|读取|查询|读)/.test(s) || /(数据|状态)$/.test(s)) return "read";
  if (/^(设置|设定|写|智能设置)/.test(s)) return "set";
  return "act";
}

// 动作：先看动词
const VERBS: [RegExp, string][] = [
  [/停|关机/, "stop"],
  [/开机/, "power_settings_new"],
  [/启动|开启|开始|运行|允许|启用/, "play_arrow"],
  [/禁止|禁用/, "block"],
  [/消音|蜂鸣/, "notifications_off"],
  [/复位|清零|清除|消除|初始化/, "restart_alt"],
  [/吸液|排液/, "syringe"],
  [/冲洗/, "shower"],
  [/初始位|回零|回原/, "home"],
  [/移动|升降|搬运/, "open_with"],
  [/同步/, "sync"],
  [/校零|零点/, "exposure_zero"],
  [/自整定/, "tune"],
  [/切换|翻转/, "swap_horiz"],
];

// 对象：从具体到笼统，先对上的算数
const OBJECTS: [RegExp, string][] = [
  [/温/, "thermostat"],
  [/湿/, "humidity_percentage"],
  [/背压|阀/, "valve"],
  [/压缩机|制冷|冷冻|冷却/, "ac_unit"],
  [/压/, "speed"],
  [/MFC|氢|气|CO2/i, "air"],
  [/泵/, "water_pump"],
  [/流量|流速|水流/, "waves"],
  [/搅拌|转速|旋转|电机|速度|全速/, "cyclone"],
  [/天平|称重|重量|密度/, "scale"],
  [/液量|定量|体积|灌装|水位|液位|水浴/, "water_drop"],
  [/时间|定时|预约|延时|周期/, "timer"],
  [/程式|程序|运行段|当前段/, "format_list_numbered"],
  [/报警|故障/, "notifications"],
  [/地址|波特率|校验|485|通讯/, "settings_ethernet"],
  [/LED|照明|光|灭菌/i, "light_mode"],
  [/加热/, "heat"],
  [/色谱|信号/, "monitoring"],
  [/PID|量程|上限|下限|偏差|补偿|校准|阈值|分辨率|参数|模式|方向|检测|处理/i, "tune"],
  [/密码/, "lock"],
  [/ON\/OFF|开关|使能|DI ?\d|IO/i, "toggle_on"],
  [/状态/, "monitor_heart"],
  [/数据|可视化/, "dataset"],
  [/设定值|S[PTV] ?\d*|PV/, "adjust"],
  [/启动|起停/, "play_arrow"],
  [/角度/, "rotate_right"],
  [/序列号|版本/, "tag"],
  [/输出/, "output"],
];

/** 认不出对象时的图标（按读 / 设 / 动作各一个） */
const FALLBACK: Record<CommandForm, string> = { read: "sensors", set: "edit", act: "bolt" };

export function commandIcon(name: string): string {
  const form = commandForm(name);
  if (form === "act") for (const [re, icon] of VERBS) if (re.test(name)) return icon;
  for (const [re, icon] of OBJECTS) if (re.test(name)) return icon;
  return FALLBACK[form];
}

/** 这条指令是不是只能用通用的图标（给统计、测试用） */
export function isGenericIcon(name: string): boolean {
  return Object.values(FALLBACK).includes(commandIcon(name));
}
