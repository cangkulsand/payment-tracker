import { describe, expect, it } from "vitest";
import { createApp } from "../worker/app";
import type { AppDeps } from "../worker/deps";

describe("health", () => {
  it("GET /api/health returns ok", async () => {
    const res = await createApp({} as AppDeps).request("/api/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });
});
