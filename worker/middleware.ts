import type { MiddlewareHandler } from "hono";

export interface SessionUser {
  id: string;
  name: string;
  role: "admin" | "user";
}
export type GetSession = (req: Request) => Promise<{ user: SessionUser } | null>;
export type AppEnv = { Variables: { user: SessionUser } };

export function requireUser(getSession: GetSession): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const s = await getSession(c.req.raw);
    if (!s) return c.json({ error: "Please log in" }, 401);
    c.set("user", s.user);
    await next();
  };
}

export const requireAdmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (c.var.user?.role !== "admin") return c.json({ error: "Admins only" }, 403);
  await next();
};
