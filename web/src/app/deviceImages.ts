/**
 * 驱动类型 → 设备图（web/public/design 下，和设计稿 Helm-Brand 画板里用的同一批图）。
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
