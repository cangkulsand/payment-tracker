import type { Balance, GridCell, Month, Summary } from "../../shared/types";
import { monthsBetween } from "./months";

export interface Rule {
  startMonth: Month;
  endMonth: Month;
  monthlyAmountSen: number;
  excusedMonths: Month[];
  adjustmentSen: number;
}

export function resolveRule(
  c: { startMonth: Month; endMonth: Month; monthlyAmountSen: number },
  p: {
    startMonth: Month | null;
    endMonth: Month | null;
    monthlyAmountSen: number | null;
    excusedMonths: Month[];
    adjustmentSen: number;
  },
): Rule {
  return {
    startMonth: p.startMonth ?? c.startMonth,
    endMonth: p.endMonth ?? c.endMonth,
    monthlyAmountSen: p.monthlyAmountSen ?? c.monthlyAmountSen,
    excusedMonths: p.excusedMonths,
    adjustmentSen: p.adjustmentSen,
  };
}

function owedMonths(rule: Rule): Month[] {
  const excused = new Set(rule.excusedMonths);
  return monthsBetween(rule.startMonth, rule.endMonth).filter((m) => !excused.has(m));
}

export function computeBalance(rule: Rule, paidSen: number, now: Month): Balance {
  const owed = owedMonths(rule);
  const totalOwedSen = owed.length * rule.monthlyAmountSen + rule.adjustmentSen;
  const owedToDateSen = owed.filter((m) => m <= now).length * rule.monthlyAmountSen + rule.adjustmentSen;
  return {
    monthsOwed: owed.length,
    totalOwedSen,
    owedToDateSen,
    paidSen,
    remainingSen: totalOwedSen - paidSen,
    arrearsSen: Math.max(0, owedToDateSen - paidSen),
  };
}

/** Month-by-month view. Payments fill owed months oldest first. Display only. */
export function monthGrid(rule: Rule, paidSen: number, now: Month): GridCell[] {
  const excused = new Set(rule.excusedMonths);
  let left = paidSen;
  return monthsBetween(rule.startMonth, rule.endMonth).map((month) => {
    if (excused.has(month)) return { month, state: "excused" };
    if (left >= rule.monthlyAmountSen) {
      left -= rule.monthlyAmountSen;
      return { month, state: "paid" };
    }
    if (left > 0) {
      left = 0;
      return { month, state: "partial" };
    }
    return { month, state: month <= now ? "due" : "upcoming" };
  });
}

export function summarizeCollection(openingBalanceSen: number, balances: Balance[]): Summary {
  const collectedSen = openingBalanceSen + balances.reduce((s, b) => s + b.paidSen, 0);
  const expectedSen = openingBalanceSen + balances.reduce((s, b) => s + b.totalOwedSen, 0);
  return { collectedSen, expectedSen, remainingSen: expectedSen - collectedSen };
}
