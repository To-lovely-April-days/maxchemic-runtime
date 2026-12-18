/**
 * 驱动类型 → 设备图（web/public/design 下）。d- 开头的是设备的原图（长边 800 像素，放大、高分屏上不糊）。
 * 同一种设备到处用同一张图。没有图的类型返回 null：界面上画一个带图标的占位，不随便找一张图冒充。
 */
const BY_TYPE: Record<string, string> = {
  TwoLiquidOneGasFeedSystem_ModbusRTU: "feed-2l1g.png",
  JingRuiPump_ModbusRTU: "d-JingRuiPump.png",
  PeristalticPumps_ModbusTCP: "plunger-pump.png",       // 驱动名叫蠕动泵，实际是 HT-CFP100 柱塞泵
  PeristalticPumpSN100CQ_ModbusRTU: "d-PeristalticPumpSN100CQ.png",
  PeristalticPumpLC_ModbusRTU: "d-PeristalticPumpLC.jpg",
  SyringePump_Tricontinent_C3000: "d-SyringePumpC3000.png",
  SiphonInfusionPump_ModbusRTU: "d-SiphoninfusionPump_CY.png",
  SiliconCarbideChip_ModbusRTU: "sic-reactor.png",
  DynamicTubularReactor_ModbusRTU: "dyn-tube-reactor.png",
  HighPreactor_ModbusRTU: "highpreactor.png",
  SimulatedProcessDevice: "highpreactor.png",          // 模拟反应器按高压反应釜画
  HighTempFurnace_ModbusRTU: "tube-furnace.png",
  MagneticStirrer_ModbusRTU: "stirrer.png",
  MagneticStirrer_IKA_RCT: "stirrer.png",
  Scales_ModbusTCP: "d-Scale.png",
  DigitalScale_ModbusTCP: "d-Scale.png",
  ConicalFlask_ModbusTCP: "d-ErlenmeyerFlasks.png",
  ClimateChamber_ModbusRTU: "d-ClimateChamber.png",
  ShakingIncubator_ModbusRTU: "d-ShakingIncubator.png",
  BoxunShaker_ModbusRTU: "d-BoxunShaker.svg",            // 画的，不是照片
  HeatExchanger_ModbusTCP: "d-HeatExchanger.png",
  PhMeter_TouchScreen: "d-PhMeter_TouchScreen.png",
  PenMeter_BLE: "d-PenMeter_BLE.png",
  WaterQualityMeter_UART: "d-WaterQualityMeter_UART.png",
  Chiller_ModbusRTU: "d-ChilLer.png",
  HighLowTemperature_ModbusTCP: "d-highLowtemperature.png",
  TemperatureCirculator_ModbusTCP: "d-TemperatureCirculator.png",
  MicroReactor_ModbusTCP: "d-MicroReactor.png",
  PressureReducingValve_ModbusTCP: "d-PressureReducingValve.png",
  ProportionalReliefValve_ModbusTCP: "d-ProportionalReliefValve.png",
  RoboticArm_ModbusTCP: "d-RoboticArm.png",
  Rotavap_IKA_RV10: "d-RotavapIKA_RV10.png",
  SelectionValve_IDEX_MXII: "d-SelectionValveMXII.png",
  SolenoidValves_ModbusTCP: "d-SolenoidValves_ZBS_1RL.png",
};

/** 按类别给占位图标（Material Symbols）。 */
const ICON_BY_CATEGORY: Record<string, string> = {
  Pumps: "water_pump", Reactors: "science", Valves: "valve", Sensors: "sensors", InlineDetection: "biotech",
  PublicWorks: "build", ElectronicScales: "scale", Flowmeter: "speed", HeatExchanger: "heat", LiquidAccumulator: "water_drop",
};

export function deviceImage(typeName: string): string | null {
  const f = BY_TYPE[typeName];
  return f ? "/design/" + f : null;
}

export function deviceIcon(category: string | null | undefined): string {
  return (category && ICON_BY_CATEGORY[category]) || "precision_manufacturing";
}

/** 设备类别的中文名（设备库分组用）。 */
export const CATEGORY_NAMES: Record<string, string> = {
  Pumps: "泵设备", Reactors: "反应设备", PublicWorks: "公用工具", Valves: "阀门", Sensors: "传感器设备",
  InlineDetection: "在线检测", ElectronicScales: "电子秤", Flowmeter: "流量计", HeatExchanger: "换热器", LiquidAccumulator: "储液",
};

/** 设备类型的图标（设备库每组前面那个）：从旧程序的 Resources/Icon 拿过来的 13 个，放在 public/device-categories。没有的类型不画。 */
const CATEGORY_ICONS = new Set(["Pumps", "Valves", "Sensors", "LevelGauge", "Filter", "Reactors", "HeatExchanger", "LiquidAccumulator", "PressureGauge", "Flowmeter", "ElectronicScales", "PublicWorks", "InlineDetection"]);
export function categoryIcon(category: string | null | undefined): string | null {
  return category && CATEGORY_ICONS.has(category) ? `${import.meta.env.BASE_URL}device-categories/${category}.png` : null;
}
