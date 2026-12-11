import { createContext } from "react";

/**
 * 画布现在的视图（平移、缩放、大小变一次 tick 变一次）和是不是正在拖东西。
 * 浮在画布上的小面板（选中设备 / 管道的那张卡片）靠它知道该重新摆位置、拖的时候先藏起来。
 */
export const StageView = createContext<{ tick: string; dragging: boolean }>({ tick: "", dragging: false });
