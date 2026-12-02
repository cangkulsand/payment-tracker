import { describe, expect, it } from "vitest";
import {
  computeBalance,
  monthGrid,
  resolveRule,
  summarizeCollection,
  type Rule,
} from "../worker/lib/balance";

const full: Rule = {
  startMonth: "2023-07",
  endMonth: "2026-01",
  monthlyAmountSen: 1000,
  excusedMonths: [],
  adjustmentSen: 0,
};

describe("computeBalance", () => {
  it("after the round: owes the rest of RM310", () => {
    expect(computeBalance(full, 12000, "2026-12")).toEqual({
      monthsOwed: 31,
      totalOwedSen: 31000,
      owedToDateSen: 31000,
      paidSen: 12000,
      remainingSen: 19000,
      arrearsSen: 19000,
    });
  });
  it("mid-round: owed to date only counts months so far", () => {
    expect(computeBalance(full, 0, "2023-09").owedToDateSen).toBe(3000);
  });
  it("before the round starts nothing is owed to date", () => {
    expect(computeBalance(full, 0, "2023-01").owedToDateSen).toBe(0);
  });
  it("excused months are not owed", () => {
    const b = computeBalance({ ...full, excusedMonths: ["2024-01", "2024-02"] }, 0, "2026-12");
    expect(b.monthsOwed).toBe(29);
    expect(b.totalOwedSen).toBe(29000);
  });
  it("adjustment is added to total and to date", () => {
    const b = computeBalance({ ...full, adjustmentSen: -500 }, 0, "2026-12");
    expect(b.totalOwedSen).toBe(30500);
    expect(b.owedToDateSen).toBe(30500);
  });
  it("overpaying shows credit and no arrears", () => {
    const b = computeBalance(full, 40000, "2026-12");
    expect(b.remainingSen).toBe(-9000);
    expect(b.arrearsSen).toBe(0);
  });
});

describe("monthGrid", () => {
  it("overpaying marks every month paid", () => {
    expect(monthGrid(full, 40000, "2026-12").every((c) => c.state === "paid")).toBe(true);
  });
  it("a lump sum fills oldest months first", () => {
    const g = monthGrid(full, 4500, "2026-12");
    expect(g.slice(0, 5).map((c) => c.state)).toEqual(["paid", "paid", "paid", "paid", "partial"]);
    expect(g[5].state).toBe("due");
  });
  it("future unpaid months are upcoming", () => {
    const g = monthGrid(full, 0, "2023-08");
    expect(g[0].state).toBe("due");
    expect(g[1].state).toBe("due");
    expect(g[2].state).toBe("upcoming");
  });
  it("excused months show in order and are skipped by payments", () => {
    const g = monthGrid({ ...full, excusedMonths: ["2023-07"] }, 1000, "2026-12");
    expect(g[0]).toEqual({ month: "2023-07", state: "excused" });
    expect(g[1]).toEqual({ month: "2023-08", state: "paid" });
    expect(g[2].state).toBe("due");
  });
});

describe("resolveRule", () => {
  const coll = { startMonth: "2023-07", endMonth: "2026-01", monthlyAmountSen: 1000 };
  it("participant overrides win, nulls fall back to the collection", () => {
    const r = resolveRule(coll, {
      startMonth: "2025-01",
      endMonth: null,
      monthlyAmountSen: null,
      excusedMonths: [],
      adjustmentSen: 0,
    });
    expect(r).toEqual({ ...full, startMonth: "2025-01" });
  });
});

describe("summarizeCollection", () => {
  it("reproduces the past round: RM3,880 collected of RM6,010", () => {
    const paid: Record<string, number> = {
      Sharhan: 310, Rabiatul: 100, Ila: 310, Nabilah: 230, Abah: 310, Mama: 310, Aiman: 310,
      Syafiqah: 120, Along: 120, "Abang long": 120, Amir: 190, Nabihah: 120, Syazwan: 120,
      "Mamu Am": 90, Ikram: 170, "Khala Lina": 170, "Khalu Sham": 170, Faiz: 170, Muiz: 140,
    };
    const balances = Object.entries(paid).map(([name, rm]) =>
      computeBalance(name === "Rabiatul" ? { ...full, startMonth: "2025-01" } : full, rm * 100, "2026-12"),
    );
    expect(balances).toHaveLength(19);
    expect(summarizeCollection(30000, balances)).toEqual({
      collectedSen: 388000,
      expectedSen: 601000,
      remainingSen: 213000,
    });
  });
});
