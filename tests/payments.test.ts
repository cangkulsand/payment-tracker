import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { PaymentDto, ReceiptReading } from "../shared/types";
import type { DB } from "../worker/db/client";
import { collection, participant, setting } from "../worker/db/schema";
import { appAs, json } from "./helpers/app";
import { fakeAi, memoryStorage } from "./helpers/fakes";
import { createTestDb, createUser, seedPastRound } from "./helpers/testDb";

const syafiqah = { id: "u-syafiqah", name: "Syafiqah", role: "user" as const };
const sharhan = { id: "u-sharhan", name: "Sharhan", role: "user" as const };
const admin = { id: "seed-admin", name: "Seed Admin", role: "admin" as const };

const reading: ReceiptReading = {
  amountSen: 2000,
  paidAt: "2026-11-30 10:00",
  referenceNo: "REF-1",
  recipientName: "SHARHAN",
  recipientAccount: "****7890",
  bank: "Maybank",
};

let db: DB;
let seed: Awaited<ReturnType<typeof seedPastRound>>;
let storage: ReturnType<typeof memoryStorage>;

beforeEach(async () => {
  db = await createTestDb();
  seed = await seedPastRound(db);
  await createUser(db, syafiqah);
  await createUser(db, sharhan);
  await db.update(participant).set({ userId: syafiqah.id }).where(eq(participant.id, seed.participantIds.Syafiqah));
  await db.update(participant).set({ userId: sharhan.id }).where(eq(participant.id, seed.participantIds.Sharhan));
  await db.insert(setting).values({ key: "fund_account_no", value: "1234567890" });
  storage = memoryStorage();
});

const app = (user: typeof syafiqah | typeof admin | null, r: ReceiptReading | null = reading) =>
  appAs(db, user, { storage, readReceipt: fakeAi(r) });

function upload(a: ReturnType<typeof app>, name = "r.png", type = "image/png", size = 100) {
  const fd = new FormData();
  fd.append("file", new File([new Uint8Array(size)], name, { type }));
  return a.request("/api/receipts/read", { method: "POST", body: fd });
}

async function submit(a: ReturnType<typeof app>, body: Record<string, unknown>) {
  return a.request("/api/payments", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function uploadAndSubmit(user: typeof syafiqah, r: ReceiptReading | null, extra: Record<string, unknown> = {}) {
  const a = app(user, r);
  const up = await json<{ uploadId: string; reading: ReceiptReading | null }>(await upload(a));
  return submit(a, {
    participantId: seed.participantIds[user.name],
    amountSen: 2000,
    paidOn: "2026-11-30",
    referenceNo: "REF-1",
    uploadId: up.uploadId,
    ...extra,
  });
}

describe("POST /api/receipts/read", () => {
  it("stores the file and returns what the AI read", async () => {
    const res = await upload(app(syafiqah));
    expect(res.status).toBe(200);
    const body = await json<{ uploadId: string; reading: ReceiptReading }>(res);
    expect(body.reading).toEqual(reading);
    expect([...storage.files.keys()][0]).toMatch(/^receipts\/u-syafiqah\//);
  });
  it("rejects a non-image file", async () => {
    const res = await upload(app(syafiqah), "x.exe", "application/octet-stream");
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "File must be an image or PDF under 5 MB" });
  });
  it("rejects a file over 5 MB", async () => {
    expect((await upload(app(syafiqah), "big.png", "image/png", 5 * 1024 * 1024 + 1)).status).toBe(400);
  });
  it("401 when logged out", async () => {
    expect((await upload(app(null))).status).toBe(401);
  });
});

describe("POST /api/payments", () => {
  it("creates a pending payment with no flags for a clean receipt", async () => {
    const res = await uploadAndSubmit(syafiqah, reading);
    expect(res.status).toBe(201);
    const p = await json<PaymentDto>(res);
    expect(p).toMatchObject({ status: "pending", flags: [], amountSen: 2000, hasReceipt: true, aiReading: reading });
  });
  it("a PDF is stored but flagged unreadable", async () => {
    const a = app(syafiqah, reading);
    const up = await json<{ uploadId: string; reading: unknown }>(await upload(a, "r.pdf", "application/pdf"));
    expect(up.reading).toBeNull();
    const res = await submit(a, {
      participantId: seed.participantIds.Syafiqah,
      amountSen: 2000,
      paidOn: "2026-11-30",
      uploadId: up.uploadId,
    });
    expect(await json<PaymentDto>(res)).toMatchObject({ status: "pending", flags: ["unreadable"] });
  });
  it("flags a reused reference number", async () => {
    await uploadAndSubmit(syafiqah, reading);
    const p = await json<PaymentDto>(await uploadAndSubmit(syafiqah, reading));
    expect(p.flags).toEqual(["duplicate_reference"]);
  });
  it("flags a wrong amount and wrong account", async () => {
    const p = await json<PaymentDto>(
      await uploadAndSubmit(syafiqah, { ...reading, recipientAccount: "5555" + "000000" }, { amountSen: 3000 }),
    );
    expect(p.flags).toEqual(["wrong_account", "amount_mismatch"]);
  });
  it("403 when paying for someone else's participant", async () => {
    const a = app(syafiqah);
    const up = await json<{ uploadId: string }>(await upload(a));
    const res = await submit(a, {
      participantId: seed.participantIds.Sharhan,
      amountSen: 2000,
      paidOn: "2026-11-30",
      uploadId: up.uploadId,
    });
    expect(res.status).toBe(403);
  });
  it("403 when using someone else's upload", async () => {
    const up = await json<{ uploadId: string }>(await upload(app(sharhan)));
    const res = await submit(app(syafiqah), {
      participantId: seed.participantIds.Syafiqah,
      amountSen: 2000,
      paidOn: "2026-11-30",
      uploadId: up.uploadId,
    });
    expect(res.status).toBe(403);
  });
  it("400 on a bad amount or date", async () => {
    expect((await uploadAndSubmit(syafiqah, reading, { amountSen: 0 })).status).toBe(400);
    expect((await uploadAndSubmit(syafiqah, reading, { amountSen: 10.5 })).status).toBe(400);
    expect((await uploadAndSubmit(syafiqah, reading, { paidOn: "30/11/2026" })).status).toBe(400);
  });
  it("409 when the same upload is used twice", async () => {
    const a = app(syafiqah);
    const up = await json<{ uploadId: string }>(await upload(a));
    const body = { participantId: seed.participantIds.Syafiqah, amountSen: 2000, paidOn: "2026-11-30", uploadId: up.uploadId };
    expect((await submit(a, body)).status).toBe(201);
    expect((await submit(a, body)).status).toBe(409);
  });
  it("400 when the round is closed", async () => {
    await db.update(collection).set({ status: "closed" }).where(eq(collection.id, seed.collectionId));
    expect((await uploadAndSubmit(syafiqah, reading)).status).toBe(400);
  });
});

describe("GET /api/receipts/:paymentId", () => {
  it("owner and admin can view; another member gets 403", async () => {
    const p = await json<PaymentDto>(await uploadAndSubmit(syafiqah, reading));
    const own = await app(syafiqah).request(`/api/receipts/${p.id}`);
    expect(own.status).toBe(200);
    expect(own.headers.get("content-type")).toBe("image/png");
    expect((await app(admin).request(`/api/receipts/${p.id}`)).status).toBe(200);
    expect((await app(sharhan).request(`/api/receipts/${p.id}`)).status).toBe(403);
  });
  it("404 for a payment without a receipt", async () => {
    const res = await app(admin).request(`/api/receipts/does-not-exist`);
    expect(res.status).toBe(404);
  });
});
