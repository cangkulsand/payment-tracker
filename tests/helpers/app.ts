import { createApp } from "../../worker/app";
import type { DB } from "../../worker/db/client";
import type { AppDeps } from "../../worker/deps";
import type { SessionUser } from "../../worker/middleware";
import { fakeAi, memoryStorage } from "./fakes";

export const TEST_NOW = new Date("2026-12-02T04:00:00Z");

/** Build the app as a given user (null = logged out) on a test DB. */
export function appAs(db: DB, user: SessionUser | null, over: Partial<AppDeps> = {}) {
  return createApp({
    db,
    getSession: async () => (user ? { user } : null),
    authHandler: async () => new Response("auth", { status: 418 }),
    now: () => TEST_NOW,
    storage: memoryStorage(),
    readReceipt: fakeAi(null),
    ...over,
  });
}

export async function json<T = unknown>(res: Response): Promise<T> {
  return (await res.json()) as T;
}
