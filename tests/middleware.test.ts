import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { requireAdmin, requireUser, type AppEnv } from "../worker/middleware";
import { fakeSession } from "./helpers/fakes";

function app(user: Parameters<typeof fakeSession>[0]) {
  const a = new Hono<AppEnv>();
  const getSession = fakeSession(user);
  a.get("/u", requireUser(getSession), (c) => c.json({ id: c.var.user.id }));
  a.get("/a", requireUser(getSession), requireAdmin, (c) => c.json({ ok: true }));
  return a;
}

describe("auth middleware", () => {
  it("401 without a session", async () => {
    const res = await app(null).request("/u");
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "Please log in" });
  });
  it("200 with a session and exposes the user", async () => {
    const res = await app({ id: "u1", name: "A", role: "user" }).request("/u");
    expect(await res.json()).toEqual({ id: "u1" });
  });
  it("403 for a member on an admin route", async () => {
    const res = await app({ id: "u1", name: "A", role: "user" }).request("/a");
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "Admins only" });
  });
  it("200 for an admin on an admin route", async () => {
    const res = await app({ id: "a1", name: "Admin", role: "admin" }).request("/a");
    expect(res.status).toBe(200);
  });
});
