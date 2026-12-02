import ExcelJS from "exceljs";
import { count } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { participant } from "../worker/db/schema";
import { importPastRound, parseFamilyDayWorkbook, PAST_ROUND } from "../scripts/excel";
import { createTestDb, createUser } from "./helpers/testDb";

type Row = [Date, string, string, string, number, string, number];

function workbook(rows: Row[], totals: [string, number][]) {
  const wb = new ExcelJS.Workbook();
  const f = wb.addWorksheet("Form Responses 1");
  f.addRow(["Timestamp", "Email Address", "Nama", "Bulan", "Tahun", "Status", "Jumlah"]);
  rows.forEach((r) => f.addRow(r));
  const t = wb.addWorksheet("Jumlah Perlu Bayar");
  t.addRow(["Nama", "Jumlah Perlu Bayar"]);
  totals.forEach((r) => t.addRow(r));
  return wb;
}

// Excel stores the form's local (KL) wall-clock time; exceljs reads it back as that time in UTC.
const ts = (y: number, m: number, d: number, h = 10) => new Date(Date.UTC(y, m - 1, d, h, 0));

describe("parseFamilyDayWorkbook", () => {
  it("keeps Paid rows with an amount and maps Malay months", () => {
    const wb = workbook(
      [
        [ts(2025, 12, 30, 23), "x@y", "Ali", "Julai", 2023, "Paid", 10],
        [ts(2025, 12, 30), "x@y", "Ali", "Ogos", 2023, "Unpaid", 10],
        [ts(2025, 12, 30), "x@y", "Abu", "Januari", 2025, "Paid", 0],
        [ts(2026, 6, 6), "x@y", "Abu", "Mac", 2024, "Paid", 270],
      ],
      [
        ["Ali", 310],
        ["Abu", 130],
      ],
    );
    const parsed = parseFamilyDayWorkbook(wb);
    expect(parsed.participants).toEqual([
      { name: "Ali", totalSen: 31000 },
      { name: "Abu", totalSen: 13000 },
    ]);
    expect(parsed.payments).toEqual([
      { name: "Ali", amountSen: 1000, paidOn: "2025-12-30", formMonth: "2023-07" },
      { name: "Abu", amountSen: 27000, paidOn: "2026-06-06", formMonth: "2024-03" },
    ]);
  });

  it("throws on an unknown month name with the row number", () => {
    const wb = workbook([[ts(2025, 12, 30), "x@y", "Ali", "Foo", 2023, "Paid", 10]], [["Ali", 310]]);
    expect(() => parseFamilyDayWorkbook(wb)).toThrow(/row 2/);
  });

  it("throws when a payer is not in the totals sheet", () => {
    const wb = workbook([[ts(2025, 12, 30), "x@y", "Zed", "Julai", 2023, "Paid", 10]], [["Ali", 310]]);
    expect(() => parseFamilyDayWorkbook(wb)).toThrow(/Zed/);
  });
});

describe("importPastRound", () => {
  it("creates the round; a 13-month member starts 2025-01; summary returned", async () => {
    const db = await createTestDb();
    await createUser(db, { id: "admin", name: "Admin", role: "admin" });
    const result = await importPastRound(
      db,
      {
        participants: [
          { name: "Ali", totalSen: 31000 },
          { name: "Abu", totalSen: 13000 },
        ],
        payments: [
          { name: "Ali", amountSen: 31000, paidOn: "2025-12-30", formMonth: "2023-07" },
          { name: "Abu", amountSen: 10000, paidOn: "2026-05-05", formMonth: "2026-01" },
        ],
      },
      "admin",
      new Date("2026-12-02T00:00:00Z"),
    );
    expect(result.summary).toEqual({ collectedSen: 30000 + 41000, expectedSen: 30000 + 44000, remainingSen: 3000 });
    expect(result.startMonths).toEqual({ Ali: null, Abu: "2025-01" });
    const [{ n }] = await db.select({ n: count() }).from(participant);
    expect(n).toBe(2);
  });

  it("refuses a total that is not whole months of RM10 within the round", async () => {
    const db = await createTestDb();
    await createUser(db, { id: "admin", name: "Admin", role: "admin" });
    await expect(
      importPastRound(db, { participants: [{ name: "X", totalSen: 31500 }], payments: [] }, "admin", new Date()),
    ).rejects.toThrow(/X/);
  });

  it("refuses to import twice", async () => {
    const db = await createTestDb();
    await createUser(db, { id: "admin", name: "Admin", role: "admin" });
    const data = { participants: [{ name: "Ali", totalSen: 31000 }], payments: [] };
    await importPastRound(db, data, "admin", new Date());
    await expect(importPastRound(db, data, "admin", new Date())).rejects.toThrow(/already/);
  });

  it("uses the past round's rules", () => {
    expect(PAST_ROUND).toEqual({
      name: "Family Day 2023–2026",
      startMonth: "2023-07",
      endMonth: "2026-01",
      monthlyAmountSen: 1000,
      openingBalanceSen: 30000,
    });
  });
});
