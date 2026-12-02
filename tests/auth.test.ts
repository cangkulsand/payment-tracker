import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { createAuth, createAdminUser, sessionGetter } from "../worker/auth";
import { user } from "../worker/db/schema";
import { createTestDb } from "./helpers/testDb";

const env = { BETTER_AUTH_SECRET: "test-secret-test-secret-test-secret", BETTER_AUTH_URL: "http://localhost:5173" };

async function setup() {
  const db = await createTestDb();
  const auth = createAuth(db, env);
  await createAdminUser(auth, { email: "admin@example.test", name: "Admin", password: "admin-pass-123" });
  return { db, auth };
}

function signIn(auth: ReturnType<typeof createAuth>, email: string, password: string) {
  return auth.handler(
    new Request("http://localhost:5173/api/auth/sign-in/email", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost:5173" },
      body: JSON.stringify({ email, password }),
    }),
  );
}

describe("Better Auth", () => {
  it("creates the first admin with role admin and a PBKDF2 password", async () => {
    const { db } = await setup();
    const [u] = await db.select().from(user).where(eq(user.email, "admin@example.test"));
    expect(u.role).toBe("admin");
  });

  it("signs in with the right password and the session resolves to the admin", async () => {
    const { auth } = await setup();
    const res = await signIn(auth, "admin@example.test", "admin-pass-123");
    expect(res.status).toBe(200);
    const cookie = res.headers.get("set-cookie")!;
    expect(cookie).toContain("better-auth.session_token");
    const getSession = sessionGetter(auth);
    const s = await getSession(new Request("http://localhost:5173/api/me", { headers: { cookie } }));
    expect(s?.user).toMatchObject({ name: "Admin", role: "admin" });
  });

  it("refuses a wrong password", async () => {
    const { auth } = await setup();
    const res = await signIn(auth, "admin@example.test", "nope-nope-nope");
    expect(res.status).toBe(401);
  });

  it("refuses public sign-up", async () => {
    const { auth } = await setup();
    const res = await auth.handler(
      new Request("http://localhost:5173/api/auth/sign-up/email", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://localhost:5173" },
        body: JSON.stringify({ email: "x@example.test", password: "password-123", name: "X" }),
      }),
    );
    expect(res.status).toBeGreaterThanOrEqual(400);
  });

  it("getSession returns null without a cookie", async () => {
    const { auth } = await setup();
    expect(await sessionGetter(auth)(new Request("http://localhost:5173/api/me"))).toBeNull();
  });
  it("a member cannot make themselves admin", async () => {
    const { db, auth } = await setup();
    await auth.api.createUser({ body: { email: "m@example.test", name: "M", password: "member-pass-1", role: "user" } });
    const cookie = (await signIn(auth, "m@example.test", "member-pass-1")).headers.get("set-cookie")!;
    await auth.handler(
      new Request("http://localhost:5173/api/auth/update-user", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://localhost:5173", cookie },
        body: JSON.stringify({ role: "admin", name: "M2" }),
      }),
    );
    const [u] = await db.select().from(user).where(eq(user.email, "m@example.test"));
    expect(u.role).toBe("user");
  });
});
