import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import svgr from "vite-plugin-svgr";

// `vite --mode offline` (npm run dev:local) sends /api to scripts/dev-local.ts on Node instead of the Worker.
export default defineConfig(({ mode }) => ({
  resolve: { alias: { "@": "/src" } },
  plugins: [
    react(),
    svgr({ svgrOptions: { icon: true, exportType: "named", namedExport: "ReactComponent" } }),
    // Workers AI only runs remotely; set CF_REMOTE=1 (after `wrangler login`) to use it in dev.
    ...(mode === "offline" ? [] : [cloudflare({ remoteBindings: process.env.CF_REMOTE === "1" })]),
  ],
  server: mode === "offline" ? { proxy: { "/api": "http://localhost:8787" } } : undefined,
}));
