// Load the past Family Day round (Jul 2023 – Jan 2026) from the spreadsheet.
// Dry run (no database needed):
//   npx tsx scripts/import-excel.ts "path/to/Bayaran Duit Hari Keluarga.xlsx" --dry-run
// Real run (needs DATABASE_URL and an existing admin):
//   npx tsx --env-file=.dev.vars scripts/import-excel.ts "path/to.xlsx" --admin-email you@example.com
import { Pool, neonConfig } from "@neondatabase/serverless";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-serverless";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import ExcelJS from "exceljs";
import { parseArgs } from "node:util";
import type { DB } from "../worker/db/client";
import * as schema from "../worker/db/schema";
import { importPastRound, parseFamilyDayWorkbook } from "./excel";

const EXPECTED = { collectedSen: 388000, expectedSen: 601000, remainingSen: 213000 };
const rm = (sen: number) => `RM ${(sen / 100).toLocaleString("en-MY", { minimumFractionDigits: 2 })}`;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { "dry-run": { type: "boolean" }, "admin-email": { type: "string" } },
});
const file = positionals[0];
if (!file) {
  console.error("Give the path to the .xlsx file");
  process.exit(1);
}

const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(file);
const data = parseFamilyDayWorkbook(wb);

let db: DB;
let adminId: string;
let pool: Pool | undefined;
if (values["dry-run"]) {
  const local = drizzlePglite(new PGlite(), { schema });
  await migrate(local, { migrationsFolder: "drizzle" });
  db = local as unknown as DB;
  await db.insert(schema.user).values({ id: "dry-run", name: "Dry run", email: "dry@run", role: "admin" });
  adminId = "dry-run";
} else {
  if (!process.env.DATABASE_URL || !values["admin-email"]) {
    console.error("Need DATABASE_URL and --admin-email (or use --dry-run)");
    process.exit(1);
  }
  neonConfig.webSocketConstructor = WebSocket;
  pool = new Pool({ connectionString: process.env.DATABASE_URL });
  db = drizzleNeon(pool, { schema }) as unknown as DB;
  const [admin] = await db.select().from(schema.user).where(eq(schema.user.email, values["admin-email"].toLowerCase()));
  if (!admin) {
    console.error(`No user with email ${values["admin-email"]}. Run scripts/create-admin.ts first.`);
    process.exit(1);
  }
  adminId = admin.id;
}

try {
  const r = await importPastRound(db, data, adminId, new Date(), EXPECTED);
  const late = Object.entries(r.startMonths).filter(([, m]) => m);
  console.log(`${data.participants.length} participants, ${r.payments} payments`);
  console.log(`Late joiners: ${late.map(([n, m]) => `${n} from ${m}`).join(", ") || "none"}`);
  console.log(`Collected ${rm(r.summary.collectedSen)}, expected ${rm(r.summary.expectedSen)}, remaining ${rm(r.summary.remainingSen)}`);
  console.log(values["dry-run"] ? "Dry run: nothing saved." : "Saved.");
} finally {
  await pool?.end();
}
