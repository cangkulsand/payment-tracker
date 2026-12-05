import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { admin, username } from "better-auth/plugins";
import { eq } from "drizzle-orm";
import type { DB } from "./db/client";
import * as schema from "./db/schema";
import type { GetSession, SessionUser } from "./middleware";
import { hashPassword, verifyPassword } from "./password";

export interface AuthEnv {
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL: string;
}

const USERNAME = /^[a-z0-9_.]{3,30}$/;
/** Members without an email get a placeholder that can never receive mail. */
export const placeholderEmail = (u: string) => `${u}@users.family-day.invalid`;

export function createAuth(db: DB, env: AuthEnv) {
  return betterAuth({
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    basePath: "/api/auth",
    trustedOrigins: [env.BETTER_AUTH_URL],
    // Kept off so PGlite tests and Hyperdrive behave the same; Better Auth works without.
    database: drizzleAdapter(db, { provider: "pg", schema, transaction: false }),
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: 8,
      password: { hash: hashPassword, verify: verifyPassword },
    },
    plugins: [admin(), username({ minUsernameLength: 3, maxUsernameLength: 30 })],
    hooks: {
      // Admin adds users by username; email is optional.
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/admin/create-user") return;
        const body = (ctx.body ?? {}) as { email?: string; data?: Record<string, unknown> };
        const raw = body.data?.username;
        const name = typeof raw === "string" ? raw.trim().toLowerCase() : "";
        const hasEmail = typeof body.email === "string" && body.email.trim() !== "";
        if (!name && hasEmail) return; // email-only account (e.g. the first admin)
        if (!USERNAME.test(name)) {
          throw new APIError("BAD_REQUEST", { message: "Username: 3–30 letters, numbers, dot or underscore" });
        }
        const [taken] = await db.select({ id: schema.user.id }).from(schema.user).where(eq(schema.user.username, name));
        if (taken) throw new APIError("BAD_REQUEST", { message: "That username is taken" });
        const email = hasEmail ? body.email!.trim() : placeholderEmail(name);
        return { context: { body: { ...body, email, data: { ...body.data, username: name, displayUsername: name } } } };
      }),
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;

export function sessionGetter(auth: Auth): GetSession {
  return async (req) => {
    const s = await auth.api.getSession({ headers: req.headers });
    if (!s) return null;
    const user: SessionUser = {
      id: s.user.id,
      name: s.user.name,
      role: s.user.role === "admin" ? "admin" : "user",
    };
    return { user };
  };
}

/** Server-side only (no session needed): used by scripts/create-admin.ts. */
export async function createAdminUser(
  auth: Auth,
  u: { email: string; name: string; password: string; username?: string },
): Promise<void> {
  const data = u.username ? { username: u.username.toLowerCase(), displayUsername: u.username.toLowerCase() } : undefined;
  await auth.api.createUser({ body: { email: u.email, name: u.name, password: u.password, role: "admin", data } });
}
