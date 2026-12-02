import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { MyCollectionDto, PaymentDto } from "../shared/types";
import type { DB } from "../worker/db/client";
import { participant, payment } from "../worker/db/schema";
import { appAs, json } from "./helpers/app";
import { createTestDb, createUser, seedPastRound } from "./helpers/testDb";

const syafiqah = { id: "u-syafiqah", name: "Syafiqah", role: "user" as const };
const sharhan = { id: "u-sharhan", name: "Sharhan", role: "user" as const };

let db: DB;
let seed: Awaited<ReturnType<typeof seedPastRound>>;

beforeEach(async () => {
  db = await createTestDb();
  seed = await seedPastRound(db);
  await createUser(db, syafiqah);
  await createUser(db, sharhan);
  await db.update(participant).set({ userId: syafiqah.id }).where(eq(participant.id, seed.participantIds.Syafiqah));
  await db.update(participant).set({ userId: sharhan.id }).where(eq(participant.id, seed.participantIds.Sharhan));
});

type Me = { user: { id: string; name: string; role: string }; collections: MyCollectionDto[] };

describe("GET /api/me", () => {
  it("shows Syafiqah's balance and the fund summary", async () => {
    const me = await json<Me>(await appAs(db, syafiqah).request("/api/me"));
    expect(me.user).toEqual({ id: syafiqah.id, name: "Syafiqah", role: "user" });
    expect(me.collections).toHaveLength(1);
    const c = me.collections[0];
    expect(c.collection.name).toBe("Family Day 2023–2026");
    expect(c.participantId).toBe(seed.participantIds.Syafiqah);
    expect(c.balance.paidSen).toBe(12000);
    expect(c.balance.remainingSen).toBe(19000);
    expect(c.grid).toHaveLength(31);
    expect(c.summary).toEqual({ collectedSen: 388000, expectedSen: 601000, remainingSen: 213000 });
  });

  it("pending and rejected payments do not count", async () => {
    for (const status of ["pending", "rejected"] as const) {
      await db.insert(payment).values({
        participantId: seed.participantIds.Syafiqah,
        amountSen: 5000,
        paidOn: "2026-11-01",
        status,
        submittedBy: syafiqah.id,
      });
    }
    const me = await json<Me>(await appAs(db, syafiqah).request("/api/me"));
    expect(me.collections[0].balance.paidSen).toBe(12000);
    expect(me.collections[0].summary.collectedSen).toBe(388000);
  });

  it("a user with no participant rows gets an empty list", async () => {
    await createUser(db, { id: "u-new", name: "New" });
    const me = await json<Me>(await appAs(db, { id: "u-new", name: "New", role: "user" }).request("/api/me"));
    expect(me.collections).toEqual([]);
  });

  it("401 when logged out", async () => {
    expect((await appAs(db, null).request("/api/me")).status).toBe(401);
  });
});

describe("GET /api/me/payments", () => {
  it("returns only the caller's own payments", async () => {
    const res = await appAs(db, syafiqah).request(`/api/me/payments?collectionId=${seed.collectionId}`);
    const list = await json<PaymentDto[]>(res);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      participantId: seed.participantIds.Syafiqah,
      participantName: "Syafiqah",
      amountSen: 12000,
      status: "approved",
      hasReceipt: false,
    });
  });

  it("400 without collectionId", async () => {
    expect((await appAs(db, syafiqah).request("/api/me/payments")).status).toBe(400);
  });
});
