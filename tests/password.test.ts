import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "../worker/password";

describe("password hashing (PBKDF2)", () => {
  it("verifies the right password", async () => {
    const hash = await hashPassword("abc12345");
    expect(hash.startsWith("pbkdf2$100000$")).toBe(true);
    expect(await verifyPassword({ hash, password: "abc12345" })).toBe(true);
  });
  it("rejects a wrong password", async () => {
    const hash = await hashPassword("abc12345");
    expect(await verifyPassword({ hash, password: "abc12346" })).toBe(false);
  });
  it("salts each hash", async () => {
    expect(await hashPassword("abc12345")).not.toBe(await hashPassword("abc12345"));
  });
  it("rejects a malformed hash", async () => {
    expect(await verifyPassword({ hash: "nonsense", password: "x" })).toBe(false);
  });
});
