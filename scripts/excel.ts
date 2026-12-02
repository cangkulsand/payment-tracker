import type ExcelJS from "exceljs";
import { eq } from "drizzle-orm";
import type { Summary } from "../shared/types";
import type { DB } from "../worker/db/client";
import { collection, participant, payment } from "../worker/db/schema";
import { computeBalance, resolveRule, summarizeCollection } from "../worker/lib/balance";
import { currentMonth, monthsBetween } from "../worker/lib/months";

export const PAST_ROUND = {
  name: "Family Day 2023–2026",
  startMonth: "2023-07",
  endMonth: "2026-01",
  monthlyAmountSen: 1000,
  openingBalanceSen: 30000,
};

const MALAY_MONTHS: Record<string, string> = {
  januari: "01", februari: "02", mac: "03", april: "04", mei: "05", jun: "06",
  julai: "07", ogos: "08", september: "09", oktober: "10", november: "11", disember: "12",
};

export interface ParsedWorkbook {
  participants: { name: string; totalSen: number }[];
  payments: { name: string; amountSen: number; paidOn: string; formMonth: string }[];
}

const cellText = (v: ExcelJS.CellValue) => String(v ?? "").trim();
const toSen = (v: ExcelJS.CellValue) => Math.round(Number(v) * 100);

export function parseFamilyDayWorkbook(wb: ExcelJS.Workbook): ParsedWorkbook {
  const totals = wb.getWorksheet("Jumlah Perlu Bayar");
  const form = wb.getWorksheet("Form Responses 1");
  if (!totals || !form) throw new Error('Need sheets "Jumlah Perlu Bayar" and "Form Responses 1"');

  const participants: ParsedWorkbook["participants"] = [];
  totals.eachRow((row, n) => {
    if (n === 1) return;
    const name = cellText(row.getCell(1).value);
    if (name) participants.push({ name, totalSen: toSen(row.getCell(2).value) });
  });
  const names = new Set(participants.map((p) => p.name));

  const payments: ParsedWorkbook["payments"] = [];
  form.eachRow((row, n) => {
    if (n === 1) return;
    const [ts, , name, bulan, tahun, status, jumlah] = [1, 2, 3, 4, 5, 6, 7].map((i) => row.getCell(i).value);
    const amountSen = toSen(jumlah);
    if (cellText(status) !== "Paid" || !(amountSen > 0)) return;
    const mm = MALAY_MONTHS[cellText(bulan).toLowerCase()];
    if (!mm) throw new Error(`Unknown month "${cellText(bulan)}" on row ${n}`);
    if (!(ts instanceof Date)) throw new Error(`Bad timestamp on row ${n}`);
    const who = cellText(name);
    if (!names.has(who)) throw new Error(`"${who}" on row ${n} is not in Jumlah Perlu Bayar`);
    payments.push({
      name: who,
      amountSen,
      // Excel keeps the form's local (KL) time; exceljs returns it as UTC fields.
      paidOn: ts.toISOString().slice(0, 10),
      formMonth: `${Math.trunc(Number(tahun))}-${mm}`,
    });
  });
  return { participants, payments };
}

/** Load the past round. Everything happens in one transaction; any error rolls back. */
export async function importPastRound(
  db: DB,
  data: ParsedWorkbook,
  adminId: string,
  now: Date,
  expected?: Summary,
): Promise<{ summary: Summary; startMonths: Record<string, string | null>; payments: number }> {
  const allMonths = monthsBetween(PAST_ROUND.startMonth, PAST_ROUND.endMonth);
  const startMonths: Record<string, string | null> = {};
  for (const p of data.participants) {
    const months = p.totalSen / PAST_ROUND.monthlyAmountSen;
    if (!Number.isInteger(months) || months < 1 || months > allMonths.length) {
      throw new Error(`${p.name}: RM${p.totalSen / 100} is not whole months of RM10 in this round`);
    }
    // Late joiners pay the last N months of the round.
    startMonths[p.name] = months === allMonths.length ? null : allMonths[allMonths.length - months];
  }

  return db.transaction(async (tx) => {
    const [existing] = await tx.select().from(collection).where(eq(collection.name, PAST_ROUND.name));
    if (existing) throw new Error(`"${PAST_ROUND.name}" is already imported`);
    const [col] = await tx.insert(collection).values(PAST_ROUND).returning();
    const ids: Record<string, string> = {};
    for (const p of data.participants) {
      const [row] = await tx
        .insert(participant)
        .values({ collectionId: col.id, displayName: p.name, startMonth: startMonths[p.name] })
        .returning();
      ids[p.name] = row.id;
    }
    if (data.payments.length) {
      await tx.insert(payment).values(
        data.payments.map((p) => ({
          participantId: ids[p.name],
          amountSen: p.amountSen,
          paidOn: p.paidOn,
          note: `Imported from form: ${p.formMonth}`,
          status: "approved" as const,
          submittedBy: adminId,
          reviewedBy: adminId,
          reviewedAt: now,
        })),
      );
    }
    const paid = new Map<string, number>();
    for (const p of data.payments) paid.set(p.name, (paid.get(p.name) ?? 0) + p.amountSen);
    const balances = data.participants.map((p) =>
      computeBalance(
        resolveRule(PAST_ROUND, { startMonth: startMonths[p.name], endMonth: null, monthlyAmountSen: null, excusedMonths: [], adjustmentSen: 0 }),
        paid.get(p.name) ?? 0,
        currentMonth(now),
      ),
    );
    const summary = summarizeCollection(PAST_ROUND.openingBalanceSen, balances);
    if (expected && JSON.stringify(summary) !== JSON.stringify(expected)) {
      throw new Error(`Totals don't match: got ${JSON.stringify(summary)}, expected ${JSON.stringify(expected)}`);
    }
    return { summary, startMonths, payments: data.payments.length };
  });
}
