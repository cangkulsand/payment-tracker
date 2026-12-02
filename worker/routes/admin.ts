import { and, count, desc, eq, type SQL } from "drizzle-orm";
import { Hono, type Context } from "hono";
import type { Balance, Month, ParticipantRowDto } from "../../shared/types";
import { auditLog, collection, participant, payment, setting, user } from "../db/schema";
import type { AppDeps } from "../deps";
import { summarizeCollection } from "../lib/balance";
import { rm, toCsv } from "../lib/csv";
import { currentMonth, monthOf } from "../lib/months";
import {
  loadCollectionBalances,
  toCollectionDto,
  toPaymentDto,
  type CollectionRow,
  type ParticipantRow,
} from "../lib/queries";
import { requireAdmin, requireUser, type AppEnv } from "../middleware";
import { getSetting, isValidAmount, isValidDate } from "./payments";

const isMonth = (v: unknown): v is Month => typeof v === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
const text = (v: unknown, max = 200) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const isInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v);
const bad = (c: Context, error: string) => c.json({ error }, 400);

type Patch = Partial<typeof participant.$inferInsert>;

/** A member's own months (or the round's) must not run backwards. */
function rangeOk(
  col: { startMonth: Month; endMonth: Month },
  p: { startMonth?: Month | null; endMonth?: Month | null },
): boolean {
  return (p.startMonth ?? col.startMonth) <= (p.endMonth ?? col.endMonth);
}

/** Validate participant override fields. Returns the patch or an error message. */
function participantPatch(b: Record<string, unknown>): Patch | string {
  const out: Patch = {};
  if ("displayName" in b) {
    const n = text(b.displayName, 80);
    if (!n) return "Enter a name";
    out.displayName = n;
  }
  for (const k of ["startMonth", "endMonth"] as const) {
    if (k in b) {
      if (b[k] !== null && !isMonth(b[k])) return "Months must look like 2026-01";
      out[k] = b[k] as Month | null;
    }
  }
  if ("monthlyAmountSen" in b) {
    if (b.monthlyAmountSen !== null && !isValidAmount(b.monthlyAmountSen)) return "Enter a monthly amount";
    out.monthlyAmountSen = b.monthlyAmountSen as number | null;
  }
  if ("excusedMonths" in b) {
    if (!Array.isArray(b.excusedMonths) || !b.excusedMonths.every(isMonth)) return "Months must look like 2026-01";
    out.excusedMonths = [...new Set(b.excusedMonths as Month[])].sort();
  }
  if ("adjustmentSen" in b) {
    if (!isInt(b.adjustmentSen) || Math.abs(b.adjustmentSen) > 10_000_000) return "Enter an adjustment";
    out.adjustmentSen = b.adjustmentSen;
  }
  if ("adjustmentNote" in b) out.adjustmentNote = text(b.adjustmentNote);
  return out;
}

export function adminRoutes(deps: AppDeps) {
  const r = new Hono<AppEnv>();
  r.use("*", requireUser(deps.getSession), requireAdmin);
  const db = deps.db;
  const now = () => currentMonth(deps.now());

  const audit = (c: Context<AppEnv>, action: string, entity: string, entityId: string, detail?: unknown) =>
    db.insert(auditLog).values({ actorId: c.var.user.id, action, entity, entityId, detail: detail ?? null });

  async function participantRow(p: ParticipantRow): Promise<ParticipantRowDto> {
    const loaded = (await loadCollectionBalances(db, p.collectionId, now()))!;
    const row = loaded.rows.find((x) => x.participant.id === p.id)!;
    return toParticipantDto(row.participant, row.balance);
  }

  // ---- Collections ----
  r.get("/collections", async (c) => {
    const rows = await db.select().from(collection).orderBy(desc(collection.startMonth));
    return c.json(rows.map(toCollectionDto));
  });

  r.post("/collections", async (c) => {
    const b = await c.req.json().catch(() => ({}));
    const name = text(b.name, 80);
    if (!name) return bad(c, "Enter a name");
    if (!isMonth(b.startMonth) || !isMonth(b.endMonth) || b.startMonth > b.endMonth) {
      return bad(c, "Check the start and end months");
    }
    if (!isValidAmount(b.monthlyAmountSen)) return bad(c, "Enter a monthly amount");
    const opening = b.openingBalanceSen ?? 0;
    if (!isInt(opening) || opening < 0) return bad(c, "Enter the carried-over amount");
    const [col] = await db
      .insert(collection)
      .values({ name, startMonth: b.startMonth, endMonth: b.endMonth, monthlyAmountSen: b.monthlyAmountSen, openingBalanceSen: opening })
      .returning();
    if (typeof b.copyFromId === "string") {
      const from = await db.select().from(participant).where(eq(participant.collectionId, b.copyFromId));
      if (from.length) {
        await db
          .insert(participant)
          .values(from.map((p) => ({ collectionId: col.id, displayName: p.displayName, userId: p.userId })));
      }
    }
    await audit(c, "create", "collection", col.id, b);
    return c.json(toCollectionDto(col), 201);
  });

  r.patch("/collections/:id", async (c) => {
    const b = await c.req.json().catch(() => ({}));
    const [cur] = await db.select().from(collection).where(eq(collection.id, c.req.param("id")));
    if (!cur) return c.json({ error: "Not found" }, 404);
    const next: Partial<CollectionRow> = {};
    if ("name" in b) {
      const n = text(b.name, 80);
      if (!n) return bad(c, "Enter a name");
      next.name = n;
    }
    if ("startMonth" in b) next.startMonth = b.startMonth;
    if ("endMonth" in b) next.endMonth = b.endMonth;
    const s = next.startMonth ?? cur.startMonth;
    const e = next.endMonth ?? cur.endMonth;
    if (!isMonth(s) || !isMonth(e) || s > e) return bad(c, "Check the start and end months");
    if ("monthlyAmountSen" in b) {
      if (!isValidAmount(b.monthlyAmountSen)) return bad(c, "Enter a monthly amount");
      next.monthlyAmountSen = b.monthlyAmountSen;
    }
    if ("openingBalanceSen" in b) {
      if (!isInt(b.openingBalanceSen) || b.openingBalanceSen < 0) return bad(c, "Enter the carried-over amount");
      next.openingBalanceSen = b.openingBalanceSen;
    }
    if ("status" in b) {
      if (b.status !== "active" && b.status !== "closed") return bad(c, "Bad status");
      next.status = b.status;
    }
    const [col] = await db.update(collection).set(next).where(eq(collection.id, cur.id)).returning();
    await audit(c, "update", "collection", col.id, b);
    return c.json(toCollectionDto(col));
  });

  r.get("/collections/:id/summary", async (c) => {
    const loaded = await loadCollectionBalances(db, c.req.param("id"), now());
    if (!loaded) return c.json({ error: "Not found" }, 404);
    const ids = new Set(loaded.rows.map((x) => x.participant.id));
    const pays = await db
      .select({ participantId: payment.participantId, status: payment.status, amountSen: payment.amountSen, paidOn: payment.paidOn })
      .from(payment)
      .innerJoin(participant, eq(participant.id, payment.participantId))
      .where(eq(participant.collectionId, loaded.collection.id));
    const byMonth = new Map<string, number>();
    let pendingCount = 0;
    for (const p of pays) {
      if (!ids.has(p.participantId)) continue;
      if (p.status === "pending") pendingCount++;
      if (p.status === "approved") byMonth.set(monthOf(p.paidOn), (byMonth.get(monthOf(p.paidOn)) ?? 0) + p.amountSen);
    }
    return c.json({
      summary: summarizeCollection(loaded.collection.openingBalanceSen, loaded.rows.map((x) => x.balance)),
      pendingCount,
      collectedByMonth: [...byMonth].sort(([a], [b]) => a.localeCompare(b)).map(([month, sen]) => ({ month, sen })),
    });
  });

  // ---- Participants ----
  r.get("/collections/:id/participants", async (c) => {
    const loaded = await loadCollectionBalances(db, c.req.param("id"), now());
    if (!loaded) return c.json({ error: "Not found" }, 404);
    return c.json(loaded.rows.map((x) => toParticipantDto(x.participant, x.balance)));
  });

  r.post("/collections/:id/participants", async (c) => {
    const [col] = await db.select().from(collection).where(eq(collection.id, c.req.param("id")));
    if (!col) return c.json({ error: "Not found" }, 404);
    const b = await c.req.json().catch(() => ({}));
    const patch = participantPatch({ displayName: b.displayName, ...b });
    if (typeof patch === "string") return bad(c, patch);
    if (!rangeOk(col, { startMonth: null, endMonth: null, ...patch })) return bad(c, "Start month must be before end month");
    const userId = typeof b.userId === "string" ? b.userId : null;
    const [p] = await db
      .insert(participant)
      .values({ ...patch, displayName: patch.displayName!, collectionId: col.id, userId })
      .returning();
    await audit(c, "create", "participant", p.id, b);
    return c.json(await participantRow(p), 201);
  });

  r.patch("/participants/:id", async (c) => {
    const b = await c.req.json().catch(() => ({}));
    const patch = participantPatch(b);
    if (typeof patch === "string") return bad(c, patch);
    const [cur] = await db.select().from(participant).where(eq(participant.id, c.req.param("id")));
    if (!cur) return c.json({ error: "Not found" }, 404);
    const [col] = await db.select().from(collection).where(eq(collection.id, cur.collectionId));
    if (!rangeOk(col, { ...cur, ...patch })) return bad(c, "Start month must be before end month");
    const [p] = await db.update(participant).set(patch).where(eq(participant.id, cur.id)).returning();
    await audit(c, "update", "participant", p.id, b);
    return c.json(await participantRow(p));
  });

  r.patch("/participants/:id/link", async (c) => {
    const b = await c.req.json().catch(() => ({}));
    const userId = b.userId === null ? null : typeof b.userId === "string" ? b.userId : undefined;
    if (userId === undefined) return bad(c, "Pick a user");
    if (userId) {
      const [u] = await db.select({ id: user.id }).from(user).where(eq(user.id, userId));
      if (!u) return bad(c, "User not found");
    }
    const [cur] = await db.select().from(participant).where(eq(participant.id, c.req.param("id")));
    if (!cur) return c.json({ error: "Not found" }, 404);
    if (userId) {
      const [taken] = await db
        .select({ id: participant.id })
        .from(participant)
        .where(and(eq(participant.collectionId, cur.collectionId), eq(participant.userId, userId)));
      if (taken && taken.id !== cur.id) return c.json({ error: "This user is already linked in this round" }, 409);
    }
    const [p] = await db.update(participant).set({ userId }).where(eq(participant.id, cur.id)).returning();
    await audit(c, "link", "participant", p.id, { userId });
    return c.json(await participantRow(p));
  });

  r.delete("/participants/:id", async (c) => {
    const id = c.req.param("id");
    const [{ n }] = await db.select({ n: count() }).from(payment).where(eq(payment.participantId, id));
    if (n > 0) return c.json({ error: "Has payments" }, 409);
    const [p] = await db.delete(participant).where(eq(participant.id, id)).returning();
    if (!p) return c.json({ error: "Not found" }, 404);
    await audit(c, "delete", "participant", id, { displayName: p.displayName });
    return c.json({ ok: true });
  });

  // ---- Payments ----
  r.get("/payments", async (c) => {
    const where: SQL[] = [];
    const status = c.req.query("status");
    if (status === "pending" || status === "approved" || status === "rejected") where.push(eq(payment.status, status));
    const cid = c.req.query("collectionId");
    if (cid) where.push(eq(participant.collectionId, cid));
    const pid = c.req.query("participantId");
    if (pid) where.push(eq(payment.participantId, pid));
    const rows = await db
      .select({ p: payment, name: participant.displayName })
      .from(payment)
      .innerJoin(participant, eq(participant.id, payment.participantId))
      .where(and(...where))
      .orderBy(desc(payment.createdAt))
      .limit(500);
    return c.json(rows.map((x) => toPaymentDto(x.p, x.name)));
  });

  async function review(c: Context<AppEnv>, patch: Partial<typeof payment.$inferInsert>, action: string) {
    const id = c.req.param("id")!;
    const [cur] = await db.select().from(payment).where(eq(payment.id, id));
    if (!cur) return c.json({ error: "Not found" }, 404);
    if (cur.status !== "pending") return c.json({ error: "Already reviewed" }, 409);
    const [p] = await db
      .update(payment)
      .set({ ...patch, reviewedBy: c.var.user.id, reviewedAt: deps.now() })
      .where(and(eq(payment.id, id), eq(payment.status, "pending")))
      .returning();
    if (!p) return c.json({ error: "Already reviewed" }, 409);
    await audit(c, action, "payment", id, patch);
    const [pp] = await db.select().from(participant).where(eq(participant.id, p.participantId));
    return c.json(toPaymentDto(p, pp.displayName));
  }

  r.post("/payments/:id/approve", async (c) => {
    const b = await c.req.json().catch(() => ({}));
    if (b.amountSen !== undefined && !isValidAmount(b.amountSen)) return bad(c, "Enter an amount");
    return review(c, { status: "approved", ...(b.amountSen !== undefined ? { amountSen: b.amountSen } : {}) }, "approve");
  });

  r.post("/payments/:id/reject", async (c) => {
    const b = await c.req.json().catch(() => ({}));
    const reason = text(b.reason, 200);
    if (!reason) return bad(c, "Give a reason");
    return review(c, { status: "rejected", rejectReason: reason }, "reject");
  });

  r.post("/payments", async (c) => {
    const b = await c.req.json().catch(() => ({}));
    if (!isValidAmount(b.amountSen)) return bad(c, "Enter an amount");
    if (!isValidDate(b.paidOn)) return bad(c, "Enter the date paid");
    const [pp] = await db.select().from(participant).where(eq(participant.id, String(b.participantId ?? "")));
    if (!pp) return bad(c, "Pick a member");
    const [p] = await db
      .insert(payment)
      .values({
        participantId: pp.id,
        amountSen: b.amountSen,
        paidOn: b.paidOn,
        note: text(b.note),
        status: "approved",
        submittedBy: c.var.user.id,
        reviewedBy: c.var.user.id,
        reviewedAt: deps.now(),
      })
      .returning();
    await audit(c, "record", "payment", p.id, b);
    return c.json(toPaymentDto(p, pp.displayName), 201);
  });

  // ---- Settings ----
  r.get("/settings", async (c) =>
    c.json({
      fundAccountNo: await getSetting(deps, "fund_account_no"),
      fundAccountName: await getSetting(deps, "fund_account_name"),
    }),
  );

  r.put("/settings", async (c) => {
    const b = await c.req.json().catch(() => ({}));
    const values: Record<string, string | null> = {
      fund_account_no: text(b.fundAccountNo, 40),
      fund_account_name: text(b.fundAccountName, 80),
    };
    for (const [key, value] of Object.entries(values)) {
      if (value === null) await db.delete(setting).where(eq(setting.key, key));
      else await db.insert(setting).values({ key, value }).onConflictDoUpdate({ target: setting.key, set: { value } });
    }
    await audit(c, "update", "setting", "fund", values);
    return c.json({ fundAccountNo: values.fund_account_no, fundAccountName: values.fund_account_name });
  });

  // ---- Export ----
  const csv = (c: Context, name: string, body: string) =>
    c.body(body, 200, {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${name}"`,
    });

  r.get("/collections/:id/export/participants.csv", async (c) => {
    const loaded = await loadCollectionBalances(db, c.req.param("id"), now());
    if (!loaded) return c.json({ error: "Not found" }, 404);
    const rows: (string | number)[][] = [["Name", "Total owed (RM)", "Paid (RM)", "Remaining (RM)", "Late (RM)"]];
    for (const { participant: p, balance: b } of loaded.rows) {
      rows.push([p.displayName, rm(b.totalOwedSen), rm(b.paidSen), rm(b.remainingSen), rm(b.arrearsSen)]);
    }
    return csv(c, "members.csv", toCsv(rows));
  });

  r.get("/collections/:id/export/payments.csv", async (c) => {
    const list = await db
      .select({ p: payment, name: participant.displayName })
      .from(payment)
      .innerJoin(participant, eq(participant.id, payment.participantId))
      .where(eq(participant.collectionId, c.req.param("id")))
      .orderBy(payment.paidOn);
    const rows: (string | number)[][] = [["Date", "Name", "Amount (RM)", "Status", "Reference", "Note"]];
    for (const { p, name } of list) rows.push([p.paidOn, name, rm(p.amountSen), p.status, p.referenceNo ?? "", p.note ?? ""]);
    return csv(c, "payments.csv", toCsv(rows));
  });

  return r;
}

export function toParticipantDto(p: ParticipantRow, balance: Balance): ParticipantRowDto {
  return {
    id: p.id,
    displayName: p.displayName,
    userId: p.userId,
    startMonth: p.startMonth,
    endMonth: p.endMonth,
    monthlyAmountSen: p.monthlyAmountSen,
    excusedMonths: p.excusedMonths,
    adjustmentSen: p.adjustmentSen,
    adjustmentNote: p.adjustmentNote,
    balance,
  };
}
