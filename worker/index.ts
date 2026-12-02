import { createApp } from "./app";
import { createAuth, sessionGetter } from "./auth";
import { createDb } from "./db/client";
import type { AppDeps, Storage } from "./deps";
import { makeReadReceipt, type AiRunner } from "./lib/receiptRead";

type WorkerEnv = Env & { DATABASE_URL: string; BETTER_AUTH_SECRET: string };

function r2Storage(bucket: R2Bucket): Storage {
  return {
    async put(key, body, mime) {
      await bucket.put(key, body, { httpMetadata: { contentType: mime } });
    },
    async get(key) {
      const obj = await bucket.get(key);
      if (!obj) return null;
      return { body: obj.body, mime: obj.httpMetadata?.contentType ?? "application/octet-stream" };
    },
  };
}

function buildDeps(env: WorkerEnv): AppDeps {
  const db = createDb(env.DATABASE_URL);
  const auth = createAuth(db, env);
  return {
    db,
    getSession: sessionGetter(auth),
    authHandler: (req) => auth.handler(req),
    now: () => new Date(),
    storage: r2Storage(env.RECEIPTS),
    readReceipt: makeReadReceipt(env.AI as unknown as AiRunner, env.AI_MODEL),
  };
}

export default {
  fetch(request, env, ctx) {
    return createApp(buildDeps(env as WorkerEnv)).fetch(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
