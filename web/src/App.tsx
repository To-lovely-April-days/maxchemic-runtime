import { useEffect, useState } from "react";

type RuntimeStatus = { version: string; station: string; simulation: boolean; startedAt: string };

// 第一屏只验证前后端连通。页面按 docs/design 的画板一张张做进来。
export default function App() {
  const [status, setStatus] = useState<RuntimeStatus | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    fetch("/api/v1/status")
      .then((r) => r.json())
      .then(setStatus)
      .catch(() => setError(true));
  }, []);

  return (
    <main style={{ padding: 32 }}>
      <h1 style={{ fontSize: 22, fontWeight: 600, margin: 0 }}>智能流程控制系统</h1>
      <p style={{ color: "var(--muted)" }}>
        {error ? "连不上 Runtime，先启动 src/MaxChemical.Runtime" : status ? `${status.station} · 版本 ${status.version}${status.simulation ? " · 模拟模式" : ""}` : "正在连 Runtime…"}
      </p>
    </main>
  );
}
