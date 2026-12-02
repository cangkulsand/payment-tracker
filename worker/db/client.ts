import { neon } from "@neondatabase/serverless";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

/** Works for both Neon (prod) and PGlite (tests). No transactions: neon-http has none. */
export type DB = PgDatabase<PgQueryResultHKT, typeof schema>;

export function createDb(databaseUrl: string): DB {
  return drizzle(neon(databaseUrl), { schema }) as unknown as DB;
}
