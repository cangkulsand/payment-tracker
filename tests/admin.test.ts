import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { CollectionDto, MyCollectionDto, ParticipantRowDto, PaymentDto, Summary } from "../shared/types";
import type { DB } from "../worker/db/client";
import { auditLog, participant, payment } from "../worker/db/schema";
import { appAs, json } from "./helpers/app";
import { createTestDb, createUser, seedPastRound } from "./helpers/testDb";

const admin = { id: "seed-admin", name: "Seed Admin", role: "admin" as const };
const syafiqah = { id: "u-syafiqah", name: "Syafiqah", role: "user" as const };

let db: DB;
let seed: Awaited<ReturnType<typeof seedPastRound>>;

beforeEach(async () => {
  db = await createTestDb();
  seed = await seedPastRound(db);
  await createUser(db, syafiqah);
  await db.update(participant).set({ userId: syafiqah.id }).where(eq(participant.id, seed.participantIds.Syafiqah));
});

const asAdmin = () => appAs(db, admin);
const send = (method: string, path: string, body?: unknown, user: typeof admin | typeof syafiqah = admin) =>
  appAs(db, user).request(path, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

async function pendingPayment(amountSen = 5000) {
  const [p] = await db
    .insert(payment)
    .values({
      participantId: seed.participantIds.Syafiqah,
      amountSen,
      paidOn: "2026-11-30",
      status: "pending",
      submittedBy: syafiqah.id,
    })
    .returning();
  return p;
}

async function syafiqahPaid() {
  const me = await json<{ collections: MyCollectionDto[] }>(await appAs(db, syafiqah).request("/api/me"));
  return me.collections[0].balance.paidSen;
}

describe("admin access", () => {
  it("members get 403 on admin routes", async () => {
    for (const path of ["/api/admin/collections", "/api/admin/payments", "/api/admin/settings"]) {
      expect((await appAs(db, syafiqah).request(path)).status).toBe(403);
    }
  });
});

describe("summary", () => {
  it("past round: RM3,880 of RM6,010, 2,130 left", async () => {
    await pendingPayment();
    const res = await asAdmin().request(`/api/admin/collections/${seed.collectionId}/summary`);
    const body = await json<{ summary: Summary; pendingCount: number; collectedByMonth: { month: string; sen: number }[] }>(res);
    expect(body.summary).toEqual({ collectedSen: 388000, expectedSen: 601000, remainingSen: 213000 });
    expect(body.pendingCount).toBe(1);
    expect(body.collectedByMonth).toEqual([{ month: "2026-01", sen: 358000 }]);
  });
});

describe("review payments", () => {
  it("approve raises the member's paid total and logs it", async () => {
    const p = await pendingPayment();
    const res = await send("POST", `/api/admin/payments/${p.id}/approve`, {});
    expect(res.status).toBe(200);
    expect((await json<PaymentDto>(res)).status).toBe("approved");
    expect(await syafiqahPaid()).toBe(17000);
    const logs = await db.select().from(auditLog).where(eq(auditLog.entityId, p.id));
    expect(logs.map((l) => l.action)).toEqual(["approve"]);
  });
  it("approve with an amount fix stores the fix", async () => {
    const p = await pendingPayment(5000);
    await send("POST", `/api/admin/payments/${p.id}/approve`, { amountSen: 2000 });
    expect(await syafiqahPaid()).toBe(14000);
  });
  it("cannot approve twice", async () => {
    const p = await pendingPayment();
    await send("POST", `/api/admin/payments/${p.id}/approve`, {});
    expect((await send("POST", `/api/admin/payments/${p.id}/approve`, {})).status).toBe(409);
  });
  it("reject needs a reason", async () => {
    const p = await pendingPayment();
    expect((await send("POST", `/api/admin/payments/${p.id}/reject`, {})).status).toBe(400);
    const res = await send("POST", `/api/admin/payments/${p.id}/reject`, { reason: "Wrong account" });
    expect(await json<PaymentDto>(res)).toMatchObject({ status: "rejected", rejectReason: "Wrong account" });
    expect(await syafiqahPaid()).toBe(12000);
  });
  it("record a cash payment: approved, no receipt", async () => {
    const res = await send("POST", "/api/admin/payments", {
      participantId: seed.participantIds.Syafiqah,
      amountSen: 3000,
      paidOn: "2026-12-01",
      note: "Cash",
    });
    expect(res.status).toBe(201);
    expect(await json<PaymentDto>(res)).toMatchObject({ status: "approved", hasReceipt: false, flags: [] });
    expect(await syafiqahPaid()).toBe(15000);
  });
  it("lists pending payments with names", async () => {
    await pendingPayment();
    const list = await json<PaymentDto[]>(await asAdmin().request("/api/admin/payments?status=pending"));
    expect(list).toHaveLength(1);
    expect(list[0].participantName).toBe("Syafiqah");
  });
});

describe("collections", () => {
  it("new round copying members: same 19 names and links, no overrides", async () => {
    const res = await send("POST", "/api/admin/collections", {
      name: "Family Day 2027",
      startMonth: "2027-01",
      endMonth: "2027-12",
      monthlyAmountSen: 2000,
      openingBalanceSen: 0,
      copyFromId: seed.collectionId,
    });
    expect(res.status).toBe(201);
    const c = await json<CollectionDto>(res);
    const rows = await json<ParticipantRowDto[]>(await asAdmin().request(`/api/admin/collections/${c.id}/participants`));
    expect(rows).toHaveLength(19);
    const rab = rows.find((r) => r.displayName === "Rabiatul")!;
    expect(rab.startMonth).toBeNull();
    expect(rab.balance.totalOwedSen).toBe(24000);
    expect(rows.find((r) => r.displayName === "Syafiqah")!.userId).toBe(syafiqah.id);
  });
  it("rejects a bad month range", async () => {
    const res = await send("POST", "/api/admin/collections", {
      name: "X",
      startMonth: "2027-12",
      endMonth: "2027-01",
      monthlyAmountSen: 1000,
      openingBalanceSen: 0,
    });
    expect(res.status).toBe(400);
  });
  it("close a round", async () => {
    const res = await send("PATCH", `/api/admin/collections/${seed.collectionId}`, { status: "closed" });
    expect((await json<CollectionDto>(res)).status).toBe("closed");
  });
});

describe("participants", () => {
  it("lists balances; Rabiatul owes RM130", async () => {
    const rows = await json<ParticipantRowDto[]>(
      await asAdmin().request(`/api/admin/collections/${seed.collectionId}/participants`),
    );
    const rab = rows.find((r) => r.displayName === "Rabiatul")!;
    expect(rab.balance.totalOwedSen).toBe(13000);
    expect(rab.balance.remainingSen).toBe(3000);
  });
  it("edit overrides changes the balance", async () => {
    const res = await send("PATCH", `/api/admin/participants/${seed.participantIds.Syafiqah}`, {
      excusedMonths: ["2023-07", "2023-08"],
      adjustmentSen: -500,
      adjustmentNote: "Discount",
    });
    expect(res.status).toBe(200);
    expect((await json<ParticipantRowDto>(res)).balance.totalOwedSen).toBe(31000 - 2000 - 500);
  });
  it("refuses a start month after the end month", async () => {
    const res = await send("PATCH", `/api/admin/participants/${seed.participantIds.Syafiqah}`, { startMonth: "2026-05" });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Start month must be before end month" });
  });
  it("add a participant without a login", async () => {
    const res = await send("POST", `/api/admin/collections/${seed.collectionId}/participants`, { displayName: "Baby" });
    expect(res.status).toBe(201);
    expect((await json<ParticipantRowDto>(res)).userId).toBeNull();
  });
  it("cannot delete someone with payments; can delete someone without", async () => {
    expect((await send("DELETE", `/api/admin/participants/${seed.participantIds.Syafiqah}`)).status).toBe(409);
    const baby = await json<ParticipantRowDto>(
      await send("POST", `/api/admin/collections/${seed.collectionId}/participants`, { displayName: "Baby" }),
    );
    expect((await send("DELETE", `/api/admin/participants/${baby.id}`)).status).toBe(200);
  });
  it("link and unlink a login", async () => {
    const id = seed.participantIds.Ila;
    await createUser(db, { id: "u-ila", name: "Ila" });
    expect((await send("PATCH", `/api/admin/participants/${id}/link`, { userId: "u-ila" })).status).toBe(200);
    expect((await send("PATCH", `/api/admin/participants/${id}/link`, { userId: null })).status).toBe(200);
  });
});

describe("settings and export", () => {
  it("saves the fund account", async () => {
    await send("PUT", "/api/admin/settings", { fundAccountNo: "1234567890", fundAccountName: "SHARHAN" });
    const s = await json(await asAdmin().request("/api/admin/settings"));
    expect(s).toEqual({ fundAccountNo: "1234567890", fundAccountName: "SHARHAN" });
  });
  it("participants CSV", async () => {
    const res = await asAdmin().request(`/api/admin/collections/${seed.collectionId}/export/participants.csv`);
    expect(res.headers.get("content-type")).toContain("text/csv");
    const lines = (await res.text()).trim().split("\r\n");
    expect(lines[0]).toBe("Name,Total owed (RM),Paid (RM),Remaining (RM),Late (RM)");
    expect(lines).toContain("Syafiqah,310.00,120.00,190.00,190.00");
    expect(lines).toHaveLength(20);
  });
  it("payments CSV", async () => {
    const res = await asAdmin().request(`/api/admin/collections/${seed.collectionId}/export/payments.csv`);
    const lines = (await res.text()).trim().split("\r\n");
    expect(lines[0]).toBe("Date,Name,Amount (RM),Status,Reference,Note");
    expect(lines).toHaveLength(20);
  });
});
