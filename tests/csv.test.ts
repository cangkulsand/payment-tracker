import { describe, expect, it } from "vitest";
import { toCsv } from "../worker/lib/csv";

describe("toCsv", () => {
  it("quotes commas and doubles quotes", () => {
    expect(toCsv([["a,b", 'x"y']])).toBe('"a,b","x""y"\r\n');
  });
  it("leaves plain values alone and joins rows with CRLF", () => {
    expect(toCsv([["a", 1], ["b", 2]])).toBe("a,1\r\nb,2\r\n");
  });
  it("quotes newlines", () => {
    expect(toCsv([["a\nb"]])).toBe('"a\nb"\r\n');
  });
  it("defuses spreadsheet formulas", () => {
    expect(toCsv([["=SUM(A1)"]])).toBe("'=SUM(A1)\r\n");
  });
});
