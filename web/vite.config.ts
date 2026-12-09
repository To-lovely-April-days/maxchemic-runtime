import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// 开发时把 /api 和 /hubs 转给本机的 Runtime；打包结果放进 Runtime 的 wwwroot。
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": "http://localhost:5080",
      "/hubs": { target: "http://localhost:5080", ws: true },
    },
  },
  build: { outDir: "../src/MaxChemical.Runtime/wwwroot", emptyOutDir: true },
});
