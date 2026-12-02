import type { DB } from "./db/client";
import type { GetSession } from "./middleware";

// Everything the API needs from the outside world. Real values are built in
// worker/index.ts from Cloudflare bindings; tests pass in-memory fakes.
export interface AppDeps {
  db: DB;
  getSession: GetSession;
  authHandler: (req: Request) => Promise<Response>;
  now: () => Date;
}
