import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { DB } from "../../worker/db/client";
import * as schema from "../../worker/db/schema";

export async function createTestDb(): Promise<DB> {
  const db = drizzle(new PGlite(), { schema });
  await migrate(db, { migrationsFolder: "drizzle" });
  return db as unknown as DB;
}

/** Paid totals per person from the past round's spreadsheet (RM). */
export const PAST_ROUND_PAID_RM: Record<string, number> = {
  Sharhan: 310, Rabiatul: 100, Ila: 310, Nabilah: 230, Abah: 310, Mama: 310, Aiman: 310,
  Syafiqah: 120, Along: 120, "Abang long": 120, Amir: 190, Nabihah: 120, Syazwan: 120,
  "Mamu Am": 90, Ikram: 170, "Khala Lina": 170, "Khalu Sham": 170, Faiz: 170, Muiz: 140,
};

export async function createUser(
  db: DB,
  u: { id: string; name: string; role?: "admin" | "user" },
): Promise<void> {
  await db.insert(schema.user).values({
    id: u.id,
    name: u.name,
    email: `${u.id}@example.test`,
    role: u.role ?? "user",
  });
}

/** Past round: Jul 2023 – Jan 2026, RM10/month, opening RM300, one approved payment per person. */
export async function seedPastRound(db: DB): Promise<{
  collectionId: string;
  participantIds: Record<string, string>;
}> {
  await createUser(db, { id: "seed-admin", name: "Seed Admin", role: "admin" });
  const [c] = await db
    .insert(schema.collection)
    .values({
      name: "Family Day 2023–2026",
      startMonth: "2023-07",
      endMonth: "2026-01",
      monthlyAmountSen: 1000,
      openingBalanceSen: 30000,
    })
    .returning();
  const participantIds: Record<string, string> = {};
  for (const [name, rm] of Object.entries(PAST_ROUND_PAID_RM)) {
    const [p] = await db
      .insert(schema.participant)
      .values({
        collectionId: c.id,
        displayName: name,
        startMonth: name === "Rabiatul" ? "2025-01" : null,
      })
      .returning();
    participantIds[name] = p.id;
    await db.insert(schema.payment).values({
      participantId: p.id,
      amountSen: rm * 100,
      paidOn: "2026-01-15",
      status: "approved",
      submittedBy: "seed-admin",
    });
  }
  return { collectionId: c.id, participantIds };
}
