import { count, eq, sum } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { participant, payment } from "../worker/db/schema";
import { createTestDb, seedPastRound } from "./helpers/testDb";

describe("database", () => {
  it("seeds the past round: 19 participants, RM3,580 approved", async () => {
    const db = await createTestDb();
    await seedPastRound(db);
    const [p] = await db.select({ n: count() }).from(participant);
    expect(p.n).toBe(19);
    const [s] = await db
      .select({ s: sum(payment.amountSen).mapWith(Number) })
      .from(payment)
      .where(eq(payment.status, "approved"));
    expect(s.s).toBe(358000);
  });
});
