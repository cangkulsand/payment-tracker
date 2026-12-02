import { drizzle } from "drizzle-orm/node-postgres";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { Pool } from "pg";
import * as schema from "./schema";

/** Works for Neon via node-postgres (prod, scripts) and PGlite (tests). */
export type DB = PgDatabase<PgQueryResultHKT, typeof schema>;

/**
 * In the Worker, pass Hyperdrive's connectionString (Neon's advice for Cloudflare);
 * in scripts, pass DATABASE_URL. Call close() once the request is done.
 */
export function createDb(connectionString: string): { db: DB; close: () => Promise<void> } {
  const pool = new Pool({ connectionString, max: 5 });
  return { db: drizzle(pool, { schema }) as unknown as DB, close: () => pool.end() };
}
