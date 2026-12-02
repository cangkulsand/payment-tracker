import { Hono } from "hono";
import type { AppDeps } from "./deps";
import type { AppEnv } from "./middleware";
import { adminRoutes } from "./routes/admin";
import { meRoutes } from "./routes/me";
import { paymentRoutes } from "./routes/payments";

export function createApp(deps: AppDeps) {
  const app = new Hono<AppEnv>();
  app.get("/api/health", (c) => c.json({ ok: true }));
  app.on(["GET", "POST"], "/api/auth/*", (c) => deps.authHandler(c.req.raw));
  app.route("/api/me", meRoutes(deps));
  app.route("/api/admin", adminRoutes(deps));
  app.route("/api", paymentRoutes(deps));
  app.onError((err, c) => {
    console.error(err);
    return c.json({ error: "Something went wrong" }, 500);
  });
  return app;
}
