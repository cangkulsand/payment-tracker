import { and, eq, inArray, sum } from "drizzle-orm";
import type { Balance, CollectionDto, Flag, Month, PaymentDto } from "../../shared/types";
import type { DB } from "../db/client";
import { collection, participant, payment } from "../db/schema";
import { computeBalance, resolveRule } from "./balance";

export type CollectionRow = typeof collection.$inferSelect;
export type ParticipantRow = typeof participant.$inferSelect;
export type PaymentRow = typeof payment.$inferSelect;

export function toCollectionDto(c: CollectionRow): CollectionDto {
  return {
    id: c.id,
    name: c.name,
    startMonth: c.startMonth,
    endMonth: c.endMonth,
    monthlyAmountSen: c.monthlyAmountSen,
    openingBalanceSen: c.openingBalanceSen,
    status: c.status,
  };
}

export function toPaymentDto(p: PaymentRow, participantName: string): PaymentDto {
  return {
    id: p.id,
    participantId: p.participantId,
    participantName,
    amountSen: p.amountSen,
    paidOn: p.paidOn,
    referenceNo: p.referenceNo,
    note: p.note,
    status: p.status,
    flags: p.flags as Flag[],
    rejectReason: p.rejectReason,
    hasReceipt: p.receiptKey !== null,
    aiReading: p.aiReading ?? null,
    createdAt: p.createdAt.toISOString(),
  };
}

/** Approved total per participant id. */
async function approvedTotals(db: DB, participantIds: string[]): Promise<Map<string, number>> {
  if (participantIds.length === 0) return new Map();
  const rows = await db
    .select({ id: payment.participantId, s: sum(payment.amountSen).mapWith(Number) })
    .from(payment)
    .where(and(inArray(payment.participantId, participantIds), eq(payment.status, "approved")))
    .groupBy(payment.participantId);
  return new Map(rows.map((r) => [r.id, r.s ?? 0]));
}

export async function loadCollectionBalances(
  db: DB,
  collectionId: string,
  now: Month,
): Promise<{ collection: CollectionRow; rows: { participant: ParticipantRow; balance: Balance }[] } | null> {
  const [c] = await db.select().from(collection).where(eq(collection.id, collectionId));
  if (!c) return null;
  const parts = await db.select().from(participant).where(eq(participant.collectionId, collectionId));
  const paid = await approvedTotals(
    db,
    parts.map((p) => p.id),
  );
  const rows = parts
    .map((p) => ({ participant: p, balance: computeBalance(resolveRule(c, p), paid.get(p.id) ?? 0, now) }))
    .sort((a, b) => a.participant.displayName.localeCompare(b.participant.displayName));
  return { collection: c, rows };
}
