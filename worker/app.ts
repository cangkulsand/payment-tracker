import { Hono } from "hono";
import type { AppDeps } from "./deps";

export function createApp(_deps: AppDeps) {
  const app = new Hono();
  app.get("/api/health", (c) => c.json({ ok: true }));
  return app;
}
