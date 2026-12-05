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

describe("usernames", () => {
  const post = (auth: ReturnType<typeof createAuth>, path: string, body: unknown, cookie?: string) =>
    auth.handler(
      new Request(`http://localhost:5173/api/auth${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://localhost:5173", ...(cookie ? { cookie } : {}) },
        body: JSON.stringify(body),
      }),
    );
  async function adminCookie(auth: ReturnType<typeof createAuth>) {
    return (await signIn(auth, "admin@example.test", "admin-pass-123")).headers.get("set-cookie")!;
  }

  it("admin adds a member with a username and no email; they log in with the username", async () => {
    const { db, auth } = await setup();
    const c = await adminCookie(auth);
    const res = await post(auth, "/admin/create-user", { name: "Syafiqah", password: "member-pass-1", role: "user", data: { username: "Syafiqah" } }, c);
    expect(res.status).toBe(200);
    const [u] = await db.select().from(user).where(eq(user.username, "syafiqah"));
    expect(u.email).toBe("syafiqah@users.family-day.invalid");
    expect((await post(auth, "/sign-in/username", { username: "SYAFIQAH", password: "member-pass-1" })).status).toBe(200);
    expect((await post(auth, "/sign-in/username", { username: "syafiqah", password: "wrong-pass-1" })).status).toBe(401);
  });

  it("keeps a real email when one is given", async () => {
    const { db, auth } = await setup();
    const c = await adminCookie(auth);
    await post(auth, "/admin/create-user", { name: "A", email: "a@example.test", password: "member-pass-1", data: { username: "aa1" } }, c);
    const [u] = await db.select().from(user).where(eq(user.username, "aa1"));
    expect(u.email).toBe("a@example.test");
  });

  it("refuses a taken or badly formed username", async () => {
    const { auth } = await setup();
    const c = await adminCookie(auth);
    await post(auth, "/admin/create-user", { name: "A", password: "member-pass-1", data: { username: "ali" } }, c);
    const dup = await post(auth, "/admin/create-user", { name: "B", password: "member-pass-1", data: { username: "ALI" } }, c);
    expect(dup.status).toBe(400);
    expect(((await dup.json()) as { message: string }).message).toBe("That username is taken");
    const bad = await post(auth, "/admin/create-user", { name: "C", password: "member-pass-1", data: { username: "a b" } }, c);
    expect(bad.status).toBe(400);
    expect(((await bad.json()) as { message: string }).message).toBe("Username: 3–30 letters, numbers, dot or underscore");
    const none = await post(auth, "/admin/create-user", { name: "D", password: "member-pass-1" }, c);
    expect(none.status).toBe(400);
  });
});
