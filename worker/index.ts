import { createApp } from "./app";
import { createAuth, sessionGetter } from "./auth";
import { createDb } from "./db/client";
import { makeReadReceipt, type AiRunner } from "./lib/receiptRead";
import { s3Storage } from "./lib/s3Storage";

type WorkerEnv = Env & {
  BETTER_AUTH_SECRET: string;
  AWS_ACCESS_KEY_ID: string;
  AWS_SECRET_ACCESS_KEY: string;
};

export default {
  async fetch(request, env, ctx) {
    const e = env as WorkerEnv;
    // Health check needs no database.
    if (new URL(request.url).pathname === "/api/health") return Response.json({ ok: true });

    const { db, close } = createDb(e.HYPERDRIVE.connectionString);
    const auth = createAuth(db, e);
    const app = createApp({
      db,
      getSession: sessionGetter(auth),
      authHandler: (req) => auth.handler(req),
      now: () => new Date(),
      storage: s3Storage({
        accessKeyId: e.AWS_ACCESS_KEY_ID,
        secretAccessKey: e.AWS_SECRET_ACCESS_KEY,
        endpoint: e.AWS_ENDPOINT_URL_S3,
        region: e.AWS_REGION,
        bucket: e.S3_BUCKET,
      }),
      readReceipt: makeReadReceipt(e.AI as unknown as AiRunner, e.AI_MODEL),
    });
    try {
      return await app.fetch(request, env, ctx);
    } finally {
      // Close only after the request is done (Hyperdrive keeps the real pool).
      ctx.waitUntil(close().catch(() => {}));
    }
  },
} satisfies ExportedHandler<Env>;
