import type { ReceiptReading } from "../../shared/types";

const PROMPT = `This is a Malaysian bank transfer receipt (or a screenshot of one).
Reply with ONLY a JSON object, no other text, with these keys:
"amount" (number in RM, e.g. 10.00),
"date_time" (copy the date and time exactly as printed; do not reorder day and month),
"reference_no" (the transaction reference / reference ID),
"recipient_name", "recipient_account" (exactly as shown, keep any * masking), "bank" (sender's bank).
Use null for anything you cannot see.`;

function str(v: unknown): string | null {
  if (typeof v !== "string" && typeof v !== "number") return null;
  const s = String(v).trim();
  return s === "" || s.toLowerCase() === "null" ? null : s;
}

function toSen(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) && v > 0 ? Math.round(v * 100) : null;
  const s = str(v);
  if (!s) return null;
  const n = Number(s.replace(/RM|MYR|,|\s/gi, ""));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
}

/** Pull the first JSON object out of model text. null when nothing useful was read. */
export function parseReading(text: string): ReceiptReading | null {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  let o: Record<string, unknown>;
  try {
    o = JSON.parse(m[0]);
  } catch {
    return null;
  }
  const r: ReceiptReading = {
    amountSen: toSen(o.amount),
    paidAt: str(o.date_time ?? o.date),
    referenceNo: str(o.reference_no ?? o.reference),
    recipientName: str(o.recipient_name),
    recipientAccount: str(o.recipient_account),
    bank: str(o.bank),
  };
  return Object.values(r).some((v) => v !== null) ? r : null;
}

/** Minimal shape of the Workers AI binding we use (easy to fake in tests). */
export interface AiRunner {
  run(model: string, input: Record<string, unknown>): Promise<unknown>;
}

function toDataUrl(bytes: ArrayBuffer, mime: string): string {
  const u8 = new Uint8Array(bytes);
  let bin = "";
  for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return `data:${mime};base64,${btoa(bin)}`;
}

export function makeReadReceipt(ai: AiRunner, model: string) {
  return async (bytes: ArrayBuffer, mime: string): Promise<ReceiptReading | null> => {
    if (mime === "application/pdf") return null; // vision models take images only
    const input = {
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: PROMPT },
            { type: "image_url", image_url: { url: toDataUrl(bytes, mime) } },
          ],
        },
      ],
      max_tokens: 300,
    };
    try {
      let out: { response?: unknown };
      try {
        out = (await ai.run(model, input)) as { response?: unknown };
      } catch (e) {
        // Some Workers AI models (e.g. Llama 3.2 Vision) need their licence accepted once.
        if (!/agree/i.test(String((e as Error)?.message))) throw e;
        // Cloudflare answers the accept with a 5016 "Thank you for agreeing" error; that is fine.
        await ai.run(model, { prompt: "agree" }).catch(() => {});
        out = (await ai.run(model, input)) as { response?: unknown };
      }
      const text = typeof out?.response === "string" ? out.response : JSON.stringify(out?.response ?? "");
      return parseReading(text);
    } catch (e) {
      console.error("receipt read failed", e);
      return null;
    }
  };
}
