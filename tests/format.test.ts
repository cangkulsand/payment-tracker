import { describe, expect, it } from "vitest";
import { formatMonth, formatRM, parseRM } from "../src/lib/format";

describe("formatRM", () => {
  it("formats sen as ringgit", () => {
    expect(formatRM(388000)).toBe("RM 3,880.00");
    expect(formatRM(0)).toBe("RM 0.00");
    expect(formatRM(5)).toBe("RM 0.05");
  });
  it("shows a minus before RM", () => {
    expect(formatRM(-9000)).toBe("-RM 90.00");
  });
});

describe("formatMonth", () => {
  it("short month and year", () => {
    expect(formatMonth("2024-03")).toBe("Mar 2024");
    expect(formatMonth("2026-12")).toBe("Dec 2026");
  });
});

describe("parseRM", () => {
  it("reads what people type into sen", () => {
    expect(parseRM("10")).toBe(1000);
    expect(parseRM("RM 1,050.50")).toBe(105050);
    expect(parseRM("0.1")).toBe(10);
  });
  it("null for junk, zero or negative", () => {
    expect(parseRM("abc")).toBeNull();
    expect(parseRM("0")).toBeNull();
    expect(parseRM("-5")).toBeNull();
    expect(parseRM("")).toBeNull();
  });
});
