import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ command, mode }) => {
  const { VITE_API_TARGET: target } = loadEnv(mode, process.cwd(), "VITE_");
  return {
    base: "/",
    build: { modulePreload: { polyfill: false } },
    server: {
      proxy: target ? {
        "/api": { target, changeOrigin: true, ws: true, rewriteWsOrigin: true },
        "/admin": { target, changeOrigin: true },
      } : undefined,
    },
  };
});
