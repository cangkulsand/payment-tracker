import { sql } from "drizzle-orm";
import { date, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import type { ReceiptReading } from "../../shared/types";
import { user } from "./auth-schema";

export * from "./auth-schema";

const id = () => text("id").primaryKey().$defaultFn(() => crypto.randomUUID());
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const collection = pgTable("collection", {
  id: id(),
  name: text("name").notNull(),
  startMonth: text("start_month").notNull(),
  endMonth: text("end_month").notNull(),
  monthlyAmountSen: integer("monthly_amount_sen").notNull(),
  openingBalanceSen: integer("opening_balance_sen").notNull().default(0),
  status: text("status", { enum: ["active", "closed"] }).notNull().default("active"),
  createdAt: createdAt(),
});

export const participant = pgTable(
  "participant",
  {
    id: id(),
    collectionId: text("collection_id").notNull().references(() => collection.id),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    displayName: text("display_name").notNull(),
    startMonth: text("start_month"),
    endMonth: text("end_month"),
    monthlyAmountSen: integer("monthly_amount_sen"),
    excusedMonths: text("excused_months").array().notNull().default(sql`'{}'::text[]`),
    adjustmentSen: integer("adjustment_sen").notNull().default(0),
    adjustmentNote: text("adjustment_note"),
  },
  (t) => [
    uniqueIndex("participant_collection_user_uq")
      .on(t.collectionId, t.userId)
      .where(sql`${t.userId} is not null`),
  ],
);

export const receiptUpload = pgTable("receipt_upload", {
  id: id(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  r2Key: text("r2_key").notNull(),
  mime: text("mime").notNull(),
  reading: jsonb("reading").$type<ReceiptReading | null>(),
  createdAt: createdAt(),
});

export const payment = pgTable(
  "payment",
  {
    id: id(),
    participantId: text("participant_id").notNull().references(() => participant.id),
    amountSen: integer("amount_sen").notNull(),
    paidOn: date("paid_on").notNull(),
    receiptKey: text("receipt_key"),
    receiptMime: text("receipt_mime"),
    referenceNo: text("reference_no"),
    note: text("note"),
    aiReading: jsonb("ai_reading").$type<ReceiptReading | null>(),
    flags: text("flags").array().notNull().default(sql`'{}'::text[]`),
    status: text("status", { enum: ["pending", "approved", "rejected"] }).notNull().default("pending"),
    rejectReason: text("reject_reason"),
    submittedBy: text("submitted_by").notNull(),
    reviewedBy: text("reviewed_by"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("payment_reference_idx").on(t.referenceNo), index("payment_participant_idx").on(t.participantId)],
);

export const setting = pgTable("setting", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export const auditLog = pgTable("audit_log", {
  id: id(),
  actorId: text("actor_id").notNull(),
  action: text("action").notNull(),
  entity: text("entity").notNull(),
  entityId: text("entity_id").notNull(),
  detail: jsonb("detail"),
  createdAt: createdAt(),
});
