import type { CanvasDeviceDto, CanvasPipeDto } from "../../api/types";
import { deviceName, type Canvas, type PipeKind, type Raw } from "../../canvas/archive";

/**
 * 画布编辑模型（src/canvas/archive.ts 的 Canvas，存档原样的字段）→ 画面用的设备 / 管道（和 Runtime 的 CanvasLayoutDto 同样的形状，
 * 这样只读时写好的 DeviceNode / Pipe 可以直接用）。
 */
export type Sel = { kind: "device" | "pipe" | "loop"; id: string } | null;

/** 拖进画布时 dataTransfer 里的类型 */
export const DND_DEVICE = "application/x-mc-device";
export const DND_PIPE = "application/x-mc-pipe";

export const PIPE_NAMES: Record<PipeKind, string> = { Straight: "直管", Elbow: "弯管 90°", ZShape: "Z 形", Tee: "三通" };

/** 拖动时对齐的格子（画布坐标） */
export const GRID = 10;

function n(v: unknown, dflt: number): number {
  const x = typeof v === "number" ? v : Number(v);
  return Number.isFinite(x) ? x : dflt;
}

function nn(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const x = typeof v === "number" ? v : Number(v);
  return Number.isFinite(x) ? x : null;
}

export function viewDevice(c: Canvas, d: Raw): CanvasDeviceDto {
  const id = String(d.DeviceId ?? "");
  const w = n(d.Width, 80), h = n(d.Height, 60);
  return {
    id, name: deviceName(c, id), typeName: String(d.DeviceType ?? ""), category: d.Category == null ? null : String(d.Category),
    x: n(d.X, 0), y: n(d.Y, 0), width: w > 0 ? w : 80, height: h > 0 ? h : 60,
  };
}

export function viewPipe(p: Raw): CanvasPipeDto {
  return {
    id: String(p.PipeId ?? ""), type: String(p.PipeType ?? "Straight"), x: n(p.X, 0), y: n(p.Y, 0), width: n(p.PipeWidth, 10), rotation: n(p.RotationAngle, 0),
    length: nn(p.PipeLength), horizontalLength: nn(p.HorizontalLength), verticalLength: nn(p.VerticalLength),
    topHorizontalLength: nn(p.TopHorizontalLength), bottomHorizontalLength: nn(p.BottomHorizontalLength),
  };
}

export function pipeKind(p: CanvasPipeDto): PipeKind {
  return p.type === "Elbow" || p.type === "ZShape" || p.type === "Tee" ? p.type : "Straight";
}

/** 新管子默认多大（archive.addPipe 的默认长度），放的时候让它的中间落在鼠标上 */
export const PIPE_SIZE: Record<PipeKind, { w: number; h: number }> = {
  Straight: { w: 120, h: 10 }, Elbow: { w: 80, h: 80 }, ZShape: { w: 120, h: 60 }, Tee: { w: 120, h: 60 },
};

export function snap(v: number, free: boolean): number {
  return free ? Math.round(v) : Math.round(v / GRID) * GRID;
}
