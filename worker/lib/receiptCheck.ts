import type { Flag, Month, ReceiptReading } from "../../shared/types";

const MONTHS: Record<string, string> = {
  jan: "01", feb: "02", mar: "03", mac: "03", apr: "04", may: "05", mei: "05", jun: "06",
  jul: "07", aug: "08", ogo: "08", sep: "09", oct: "10", okt: "10", nov: "11", dec: "12", dis: "12",
};
const pad = (n: string) => n.padStart(2, "0");

/** Best effort: receipt date text → 'YYYY-MM-DD'. Malaysian receipts are day-first. */
export function normalizeDate(s: string | null): string | null {
  if (!s) return null;
  let m = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
  m = s.match(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
  if (m) return `${m[3]}-${pad(m[2])}-${pad(m[1])}`;
  m = s.match(/(\d{1,2})\s+([A-Za-z]{3})[A-Za-z]*\.?,?\s+(\d{4})/);
  if (m && MONTHS[m[2].toLowerCase()]) return `${m[3]}-${MONTHS[m[2].toLowerCase()]}-${pad(m[1])}`;
  return null;
}

/** Today's date in Malaysia (UTC+8). */
function klToday(now: Date): string {
  return new Date(now.getTime() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

function accountMatches(onReceipt: string, fund: string): boolean {
  const fundDigits = fund.replace(/\D/g, "");
  const receiptDigits = onReceipt.replace(/\D/g, "");
  if (/[*xX•]/.test(onReceipt)) {
    // Masked: compare the last 4 visible digits.
    const tail = onReceipt.match(/(\d[\d\s-]*)$/)?.[1].replace(/\D/g, "") ?? "";
    if (tail.length < 4) return true; // too little to judge
    return fundDigits.endsWith(tail.slice(-4));
  }
  return receiptDigits === fundDigits;
}

export function checkReceipt(
  reading: ReceiptReading | null,
  ctx: {
    enteredAmountSen: number;
    fundAccountNo: string | null;
    collectionStart: Month;
    now: Date;
    referenceUsed: boolean;
  },
): Flag[] {
  if (reading === null) return ["unreadable"];
  const flags: Flag[] = [];
  if (ctx.fundAccountNo && reading.recipientAccount && !accountMatches(reading.recipientAccount, ctx.fundAccountNo)) {
    flags.push("wrong_account");
  }
  if (reading.amountSen !== null && reading.amountSen !== ctx.enteredAmountSen) flags.push("amount_mismatch");
  if (ctx.referenceUsed) flags.push("duplicate_reference");
  const d = normalizeDate(reading.paidAt);
  if (d && (d < `${ctx.collectionStart}-01` || d > klToday(ctx.now))) flags.push("date_out_of_range");
  return flags;
}
