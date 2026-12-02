import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import svgr from "vite-plugin-svgr";
import path from "path";

// 独立构建配置：不依赖秒哒平台插件，可直接部署到任意静态托管。
// GitHub Pages 项目站点通过 VITE_BASE=/<repo>/ 注入子路径。
export default defineConfig(({ command }) => ({
  // 构建产物默认按 GitHub Pages 项目站点路径 /versecolor/ 输出；
  // 本地 dev 仍使用根路径，避免 http://127.0.0.1:5173/ 打不开。
  base: process.env.VITE_BASE || (command === "build" ? "/versecolor/" : "/"),
  plugins: [
    react(),
    svgr({
      svgrOptions: {
        icon: true,
        exportType: "named",
        namedExport: "ReactComponent",
      },
    }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    outDir: "dist",
    sourcemap: false,
    chunkSizeWarningLimit: 2000,
  },
  preview: {
    allowedHosts: true,
  },
  server: {
    allowedHosts: true,
  },
}));
