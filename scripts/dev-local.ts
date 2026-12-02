// Local API for trying the app without Neon or Cloudflare accounts.
// Same Hono app as production; PGlite on disk instead of Neon, files on disk instead of R2,
// and no AI (receipts show as "Couldn't read"). Run with: npm run dev:local
import { serve } from "@hono/node-server";
import { PGlite } from "@electric-sql/pglite";
import { count } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import ExcelJS from "exceljs";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { createApp } from "../worker/app";
import { createAdminUser, createAuth, sessionGetter } from "../worker/auth";
import type { DB } from "../worker/db/client";
import * as schema from "../worker/db/schema";
import type { Storage } from "../worker/deps";
import { importPastRound, parseFamilyDayWorkbook } from "./excel";

const DIR = ".local-db";
const XLSX = "Bayaran Duit Hari Keluarga.xlsx";
const ADMIN = { email: "admin@family.local", name: "Admin", password: "admin12345" };

await mkdir(DIR, { recursive: true });
const local = drizzle(new PGlite(join(DIR, "pg")), { schema });
await migrate(local, { migrationsFolder: "drizzle" });
const db = local as unknown as DB;
const auth = createAuth(db, { BETTER_AUTH_SECRET: "local-dev-secret-local-dev-secret", BETTER_AUTH_URL: "http://localhost:5173" });

const [{ n }] = await db.select({ n: count() }).from(schema.user);
if (n === 0) {
  await createAdminUser(auth, ADMIN);
  console.log(`Created admin ${ADMIN.email} / ${ADMIN.password}`);
  if (existsSync(XLSX)) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(XLSX);
    const [admin] = await db.select().from(schema.user);
    await importPastRound(db, parseFamilyDayWorkbook(wb), admin.id, new Date());
    console.log("Imported the past round from the spreadsheet");
  }
}

const storage: Storage = {
  async put(key, body) {
    const path = join(DIR, key);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, new Uint8Array(body));
  },
  async get(key) {
    const path = join(DIR, key);
    if (!existsSync(path)) return null;
    const buf = await readFile(path);
    const mime = buf[0] === 0x25 ? "application/pdf" : buf[0] === 0x89 ? "image/png" : "image/jpeg";
    return { body: new Blob([buf]).stream(), mime };
  },
};

const app = createApp({
  db,
  getSession: sessionGetter(auth),
  authHandler: (req) => auth.handler(req),
  now: () => new Date(),
  storage,
  readReceipt: async () => null,
});

serve({ fetch: app.fetch, port: 8787 }, () => console.log("Local API on http://localhost:8787"));
