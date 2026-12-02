import type { ReceiptReading } from "../shared/types";
import type { DB } from "./db/client";
import type { GetSession } from "./middleware";

export interface Storage {
  put(key: string, body: ArrayBuffer, mime: string): Promise<void>;
  get(key: string): Promise<{ body: ReadableStream; mime: string } | null>;
}

// Everything the API needs from the outside world. Real values are built in
// worker/index.ts from Cloudflare bindings; tests pass in-memory fakes.
export interface AppDeps {
  db: DB;
  getSession: GetSession;
  authHandler: (req: Request) => Promise<Response>;
  now: () => Date;
  storage: Storage;
  readReceipt: (bytes: ArrayBuffer, mime: string) => Promise<ReceiptReading | null>;
}
