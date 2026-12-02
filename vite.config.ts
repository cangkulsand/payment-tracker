import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import svgr from "vite-plugin-svgr";

export default defineConfig({
  resolve: { alias: { "@": "/src" } },
  plugins: [
    react(),
    svgr({ svgrOptions: { icon: true, exportType: "named", namedExport: "ReactComponent" } }),
    // Workers AI only runs remotely; set CF_REMOTE=1 (after `wrangler login`) to use it in dev.
    cloudflare({ remoteBindings: process.env.CF_REMOTE === "1" }),
  ],
});
