import type { GetSession, SessionUser } from "../../worker/middleware";

export function fakeSession(user: SessionUser | null): GetSession {
  return async () => (user ? { user } : null);
}
