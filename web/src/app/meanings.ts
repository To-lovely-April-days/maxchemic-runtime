import { useEffect, useMemo, useState } from "react";
import { meaningOf, type DeviceCommandDto } from "../api/types";
import { api } from "../api/rest";
import { useLive } from "../api/live";

/**
 * 步骤读回来的值是状态码时写成字（「2」→「正常运行」）：按这几台设备的型号取指令表（有缓存），
 * 返回一个查法。驱动没写意思的、设备已经不在的、指令表还没取到的，都返回 undefined，照旧显示数。
 */
export function useMeanings(deviceIds: (string | null | undefined)[]): (deviceId: string | null | undefined, command: string | null | undefined, output: string, value: unknown) => string | undefined {
  const devices = useLive((s) => s.devices);
  const types = useMemo(() => {
    const m: Record<string, string> = {};
    for (const id of deviceIds) {
      const t = id ? devices.find((d) => d.id === id)?.typeName : undefined;
      if (id && t) m[id] = t;
    }
    return m;
  }, [devices, deviceIds.join("|")]); // eslint-disable-line react-hooks/exhaustive-deps
  const [cmds, setCmds] = useState<Record<string, DeviceCommandDto[]>>({});
  const wanted = [...new Set(Object.values(types))].sort().join("|");
  useEffect(() => {
    let alive = true;
    for (const t of wanted ? wanted.split("|") : []) {
      api.commands(t).then((list) => { if (alive) setCmds((c) => (c[t] ? c : { ...c, [t]: list })); }, () => undefined);
    }
    return () => { alive = false; };
  }, [wanted]);
  return (deviceId, command, output, value) => {
    const t = deviceId ? types[deviceId] : undefined;
    const out = t && command ? cmds[t]?.find((c) => c.name === command)?.outputs.find((o) => o.name === output) : undefined;
    return meaningOf(out?.choices, value);
  };
}
