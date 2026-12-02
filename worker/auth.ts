import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { admin } from "better-auth/plugins";
import type { DB } from "./db/client";
import * as schema from "./db/schema";
import type { GetSession, SessionUser } from "./middleware";
import { hashPassword, verifyPassword } from "./password";

export interface AuthEnv {
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL: string;
}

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
    plugins: [admin()],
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
  u: { email: string; name: string; password: string },
): Promise<void> {
  await auth.api.createUser({ body: { email: u.email, name: u.name, password: u.password, role: "admin" } });
}
