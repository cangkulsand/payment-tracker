const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatRM(sen: number): string {
  const abs = Math.abs(sen) / 100;
  const s = abs.toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${sen < 0 ? "-" : ""}RM ${s}`;
}

export function formatMonth(m: string): string {
  const [y, mo] = m.split("-");
  return `${MONTHS[Number(mo) - 1]} ${y}`;
}

export function formatDate(d: string): string {
  const [y, m, day] = d.slice(0, 10).split("-");
  return `${Number(day)} ${MONTHS[Number(m) - 1]} ${y}`;
}

/** What people type ("10", "RM 1,050.50") → sen. null if not a positive amount. */
export function parseRM(input: string): number | null {
  const s = input.replace(/RM|MYR|,|\s/gi, "");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const sen = Math.round(Number(s) * 100);
  return sen > 0 ? sen : null;
}

export const senToInput = (sen: number | null | undefined) => (sen ? (sen / 100).toFixed(2) : "");
