import { useSyncExternalStore } from "react";
import { api } from "../api/rest";
import type { SystemSettingsDto } from "../api/types";

/**
 * Runtime 上所有终端共用的设置（设置页「通用」）：工作站名字、没人动多久自动锁屏、时间 24 / 12 小时。
 * 登录后取一次、改了以后更新；取不到时用默认（10 min 锁屏、24 小时）。
 */
const DEFAULT: SystemSettingsDto = { stationName: "", autoLockMinutes: 10, timeFormat: "24h", updatedAt: null, updatedBy: null, readingsKeepDays: 0, logKeepDays: 30, keepBackups: 30, autoBackup: "off", autoBackupHour: 2, autoBackupCopyTo: null };
let current: SystemSettingsDto = DEFAULT;
const listeners = new Set<() => void>();

export function settingsNow(): SystemSettingsDto {
  return current;
}

export function setSettings(s: SystemSettingsDto) {
  current = s;
  listeners.forEach((l) => l());
}

export async function refreshSettings(): Promise<SystemSettingsDto> {
  try {
    setSettings(await api.settings());
  } catch {
    // 取不到：保持上次的（或默认的）
  }
  return current;
}

export function useSettings(): SystemSettingsDto {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    () => current,
  );
}
