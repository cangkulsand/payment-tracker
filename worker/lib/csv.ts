function cell(v: string | number): string {
  let s = String(v);
  // Stop Excel/Sheets treating text as a formula.
  if (typeof v === "string" && /^[=+\-@]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: (string | number)[][]): string {
  return rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

export const rm = (sen: number) => (sen / 100).toFixed(2);
