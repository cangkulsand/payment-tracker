import { describe, expect, it } from "vitest";
import { currentMonth, monthsBetween } from "../worker/lib/months";

describe("monthsBetween", () => {
  it("counts the past round as 31 months", () => {
    const m = monthsBetween("2023-07", "2026-01");
    expect(m).toHaveLength(31);
    expect(m[0]).toBe("2023-07");
    expect(m[30]).toBe("2026-01");
  });
  it("counts Rabiatul's period as 13 months", () => {
    expect(monthsBetween("2025-01", "2026-01")).toHaveLength(13);
  });
  it("is empty when start is after end", () => {
    expect(monthsBetween("2026-02", "2026-01")).toEqual([]);
  });
});

describe("currentMonth", () => {
  it("uses Kuala Lumpur time (UTC+8)", () => {
    expect(currentMonth(new Date("2026-11-30T17:00:00Z"))).toBe("2026-12");
    expect(currentMonth(new Date("2026-11-30T15:00:00Z"))).toBe("2026-11");
  });
});
