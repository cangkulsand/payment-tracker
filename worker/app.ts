import { Hono } from "hono";
import type { AppDeps } from "./deps";
import type { AppEnv } from "./middleware";

export function createApp(deps: AppDeps) {
  const app = new Hono<AppEnv>();
  app.get("/api/health", (c) => c.json({ ok: true }));
  app.on(["GET", "POST"], "/api/auth/*", (c) => deps.authHandler(c.req.raw));
  app.onError((err, c) => {
    console.error(err);
    return c.json({ error: "Something went wrong" }, 500);
  });
  return app;
}
