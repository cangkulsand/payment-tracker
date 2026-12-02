import { and, eq, ne } from "drizzle-orm";
import { Hono } from "hono";
import { collection, participant, payment, receiptUpload, setting } from "../db/schema";
import type { AppDeps } from "../deps";
import { toPaymentDto } from "../lib/queries";
import { checkReceipt } from "../lib/receiptCheck";
import { requireUser, type AppEnv } from "../middleware";

export const RECEIPT_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
export const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;
export const MAX_AMOUNT_SEN = 10_000_000;

export function isValidAmount(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= MAX_AMOUNT_SEN;
}
export function isValidDate(v: unknown): v is string {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
}
const optText = (v: unknown, max = 200) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

export async function getSetting(deps: AppDeps, key: string): Promise<string | null> {
  const [s] = await deps.db.select().from(setting).where(eq(setting.key, key));
  return s?.value ?? null;
}

// Mounted at /api. Auth is per route: a use("*") here would also cover /api/health and /api/auth.
export function paymentRoutes(deps: AppDeps) {
  const r = new Hono<AppEnv>();
  const auth = requireUser(deps.getSession);

  r.post("/receipts/read", auth, async (c) => {
    const form = await c.req.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File) || !RECEIPT_TYPES.includes(file.type) || file.size > MAX_RECEIPT_BYTES) {
      return c.json({ error: "File must be an image or PDF under 5 MB" }, 400);
    }
    const bytes = await file.arrayBuffer();
    const key = `receipts/${c.var.user.id}/${crypto.randomUUID()}`;
    await deps.storage.put(key, bytes, file.type);
    const reading = await deps.readReceipt(bytes, file.type);
    const [u] = await deps.db
      .insert(receiptUpload)
      .values({ userId: c.var.user.id, r2Key: key, mime: file.type, reading })
      .returning();
    return c.json({ uploadId: u.id, reading });
  });

  r.post("/payments", auth, async (c) => {
    const body = await c.req.json().catch(() => ({}));
    const { participantId, amountSen, paidOn, uploadId } = body as Record<string, unknown>;
    if (!isValidAmount(amountSen)) return c.json({ error: "Enter an amount" }, 400);
    if (!isValidDate(paidOn)) return c.json({ error: "Enter the date you paid" }, 400);
    if (typeof uploadId !== "string" || typeof participantId !== "string") {
      return c.json({ error: "Add your receipt" }, 400);
    }

    const [p] = await deps.db.select().from(participant).where(eq(participant.id, participantId));
    if (!p || p.userId !== c.var.user.id) return c.json({ error: "Not allowed" }, 403);
    const [col] = await deps.db.select().from(collection).where(eq(collection.id, p.collectionId));
    if (col.status !== "active") return c.json({ error: "This round is closed" }, 400);

    const [up] = await deps.db.select().from(receiptUpload).where(eq(receiptUpload.id, uploadId));
    if (!up || up.userId !== c.var.user.id) return c.json({ error: "Not allowed" }, 403);
    const [used] = await deps.db.select({ id: payment.id }).from(payment).where(eq(payment.receiptKey, up.r2Key));
    if (used) return c.json({ error: "This receipt was already sent" }, 409);

    const referenceNo = optText(body.referenceNo, 100) ?? up.reading?.referenceNo ?? null;
    let referenceUsed = false;
    if (referenceNo) {
      const [dup] = await deps.db
        .select({ id: payment.id })
        .from(payment)
        .where(and(eq(payment.referenceNo, referenceNo), ne(payment.status, "rejected")));
      referenceUsed = !!dup;
    }
    const flags = checkReceipt(up.reading ?? null, {
      enteredAmountSen: amountSen,
      fundAccountNo: await getSetting(deps, "fund_account_no"),
      collectionStart: col.startMonth,
      now: deps.now(),
      referenceUsed,
    });

    const [row] = await deps.db
      .insert(payment)
      .values({
        participantId: p.id,
        amountSen,
        paidOn,
        receiptKey: up.r2Key,
        receiptMime: up.mime,
        referenceNo,
        note: optText(body.note),
        aiReading: up.reading ?? null,
        flags,
        status: "pending",
        submittedBy: c.var.user.id,
      })
      .returning();
    return c.json(toPaymentDto(row, p.displayName), 201);
  });

  r.get("/receipts/:paymentId", auth, async (c) => {
    const [row] = await deps.db
      .select({ key: payment.receiptKey, ownerId: participant.userId })
      .from(payment)
      .innerJoin(participant, eq(participant.id, payment.participantId))
      .where(eq(payment.id, c.req.param("paymentId")));
    if (!row?.key) return c.json({ error: "No receipt" }, 404);
    if (c.var.user.role !== "admin" && row.ownerId !== c.var.user.id) return c.json({ error: "Not allowed" }, 403);
    const file = await deps.storage.get(row.key);
    if (!file) return c.json({ error: "No receipt" }, 404);
    return new Response(file.body, {
      headers: { "content-type": file.mime, "cache-control": "private, max-age=3600" },
    });
  });

  return r;
}
