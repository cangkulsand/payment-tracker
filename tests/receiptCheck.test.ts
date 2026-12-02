import { describe, expect, it } from "vitest";
import type { ReceiptReading } from "../shared/types";
import { checkReceipt } from "../worker/lib/receiptCheck";

const now = new Date("2026-12-02T04:00:00Z");
const reading: ReceiptReading = {
  amountSen: 1000,
  paidAt: "2026-11-30T10:00:00",
  referenceNo: "ABC123",
  recipientName: "SHARHAN",
  recipientAccount: "1234 5678 90",
  bank: "Maybank",
};
const ctx = {
  enteredAmountSen: 1000,
  fundAccountNo: "1234567890",
  collectionStart: "2023-07",
  now,
  referenceUsed: false,
};

describe("checkReceipt", () => {
  it("a clean receipt has no flags", () => {
    expect(checkReceipt(reading, ctx)).toEqual([]);
  });
  it("no reading → unreadable only", () => {
    expect(checkReceipt(null, { ...ctx, referenceUsed: true })).toEqual(["unreadable"]);
  });
  it("masked account matches last 4 digits", () => {
    expect(checkReceipt({ ...reading, recipientAccount: "****7890" }, ctx)).toEqual([]);
    expect(checkReceipt({ ...reading, recipientAccount: "1234-XXXX-7890" }, ctx)).toEqual([]);
  });
  it("masked account with different last 4 is wrong", () => {
    expect(checkReceipt({ ...reading, recipientAccount: "****1111" }, ctx)).toEqual(["wrong_account"]);
  });
  it("different account is wrong", () => {
    expect(checkReceipt({ ...reading, recipientAccount: "9999990000" }, ctx)).toEqual(["wrong_account"]);
  });
  it("no fund account set → account not checked", () => {
    expect(checkReceipt({ ...reading, recipientAccount: "9999990000" }, { ...ctx, fundAccountNo: null })).toEqual([]);
  });
  it("account missing on receipt → not flagged", () => {
    expect(checkReceipt({ ...reading, recipientAccount: null }, ctx)).toEqual([]);
  });
  it("amount differs from what was entered", () => {
    expect(checkReceipt(reading, { ...ctx, enteredAmountSen: 2000 })).toEqual(["amount_mismatch"]);
  });
  it("reference already used", () => {
    expect(checkReceipt(reading, { ...ctx, referenceUsed: true })).toEqual(["duplicate_reference"]);
  });
  it("date before the round starts", () => {
    expect(checkReceipt({ ...reading, paidAt: "2023-06-15" }, ctx)).toEqual(["date_out_of_range"]);
  });
  it("date in the future", () => {
    expect(checkReceipt({ ...reading, paidAt: "2026-12-03" }, ctx)).toEqual(["date_out_of_range"]);
  });
  it("today is fine", () => {
    expect(checkReceipt({ ...reading, paidAt: "2026-12-02T11:59:00" }, ctx)).toEqual([]);
  });
});
