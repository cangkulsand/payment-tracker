import type { Month } from "../../shared/types";

function toIndex(m: Month): number {
  const [y, mo] = m.split("-").map(Number);
  return y * 12 + (mo - 1);
}

function fromIndex(i: number): Month {
  const y = Math.floor(i / 12);
  const mo = (i % 12) + 1;
  return `${y}-${String(mo).padStart(2, "0")}`;
}

/** Every month from start to end, inclusive. Empty if start > end. */
export function monthsBetween(start: Month, end: Month): Month[] {
  const out: Month[] = [];
  for (let i = toIndex(start); i <= toIndex(end); i++) out.push(fromIndex(i));
  return out;
}

/** The current month in Malaysia (UTC+8, no daylight saving). */
export function currentMonth(now: Date): Month {
  const kl = new Date(now.getTime() + 8 * 60 * 60 * 1000);
  return fromIndex(kl.getUTCFullYear() * 12 + kl.getUTCMonth());
}

/** 'YYYY-MM-DD' or ISO date-time → 'YYYY-MM'. */
export function monthOf(date: string): Month {
  return date.slice(0, 7);
}
