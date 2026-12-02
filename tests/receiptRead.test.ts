import { describe, expect, it } from "vitest";
import { makeReadReceipt, parseReading } from "../worker/lib/receiptRead";

describe("parseReading", () => {
  it("pulls JSON out of chatty model text and converts RM to sen", () => {
    const r = parseReading('Here:\n```json\n{"amount":"RM 1,050.00","reference_no":"ABC123"}\n```');
    expect(r).toEqual({
      amountSen: 105000,
      paidAt: null,
      referenceNo: "ABC123",
      recipientName: null,
      recipientAccount: null,
      bank: null,
    });
  });
  it("reads all fields and numeric amounts", () => {
    const r = parseReading(
      '{"amount": 10, "date_time": "2026-11-30 10:00", "reference_no": "R1", "recipient_name": "SHARHAN", "recipient_account": "****7890", "bank": "Maybank"}',
    );
    expect(r).toEqual({
      amountSen: 1000,
      paidAt: "2026-11-30 10:00",
      referenceNo: "R1",
      recipientName: "SHARHAN",
      recipientAccount: "****7890",
      bank: "Maybank",
    });
  });
  it("returns null on junk", () => {
    expect(parseReading("sorry I cannot")).toBeNull();
    expect(parseReading("{not json}")).toBeNull();
  });
  it("returns null when nothing useful was read", () => {
    expect(parseReading('{"amount": null, "reference_no": ""}')).toBeNull();
  });
});

describe("makeReadReceipt", () => {
  const png = new Uint8Array([1, 2, 3]).buffer;
  it("does not call AI for PDFs", async () => {
    let called = false;
    const ai = { run: async () => ((called = true), { response: "{}" }) };
    expect(await makeReadReceipt(ai, "m")(png, "application/pdf")).toBeNull();
    expect(called).toBe(false);
  });
  it("returns null when the AI throws", async () => {
    const ai = {
      run: async () => {
        throw new Error("boom");
      },
    };
    expect(await makeReadReceipt(ai, "m")(png, "image/png")).toBeNull();
  });
  it("parses the AI response for images", async () => {
    const ai = { run: async () => ({ response: '{"amount":"10.00","reference_no":"X9"}' }) };
    const r = await makeReadReceipt(ai, "m")(png, "image/png");
    expect(r?.amountSen).toBe(1000);
    expect(r?.referenceNo).toBe("X9");
  });
  it("accepts the model licence once when asked, then retries", async () => {
    const calls: unknown[] = [];
    let agreed = false;
    const ai = {
      run: async (_m: string, input: Record<string, unknown>) => {
        calls.push(input);
        if (input.prompt === "agree") {
          agreed = true;
          return { response: "ok" };
        }
        if (!agreed) throw new Error("5016: Prior to using this model, you must submit the prompt 'agree'");
        return { response: '{"amount":"10.00"}' };
      },
    };
    const r = await makeReadReceipt(ai, "m")(png, "image/png");
    expect(r?.amountSen).toBe(1000);
    expect(calls).toHaveLength(3);
  });
});
