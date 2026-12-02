import { createApp } from "./app";
import { createAuth, sessionGetter } from "./auth";
import { createDb } from "./db/client";
import type { AppDeps } from "./deps";

type WorkerEnv = Env & { DATABASE_URL: string; BETTER_AUTH_SECRET: string };

function buildDeps(env: WorkerEnv): AppDeps {
  const db = createDb(env.DATABASE_URL);
  const auth = createAuth(db, env);
  return {
    db,
    getSession: sessionGetter(auth),
    authHandler: (req) => auth.handler(req),
    now: () => new Date(),
  };
}

export default {
  fetch(request, env, ctx) {
    return createApp(buildDeps(env as WorkerEnv)).fetch(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
