import { describe, expect, it } from "vitest";
import { afterWrongPin, hashPin, isLocked, isWeakPin, LOCK_MS, MAX_TRIES, pinMatches } from "../../lib/staff-pin.js";
import { setStaffPinSchema, staffPinSignInSchema } from "../../schemas/employee.js";

describe("staff PIN hashing", () => {
  it("stores a salted hash, never the PIN, and checks it", async () => {
    const a = await hashPin("4826");
    const b = await hashPin("4826");
    expect(a).not.toContain("4826");
    expect(a).not.toBe(b);
    expect(await pinMatches("4826", a)).toBe(true);
    expect(await pinMatches("4827", a)).toBe(false);
    expect(await pinMatches("4826", "garbage")).toBe(false);
  });
  it("refuses PINs anyone would guess", () => {
    for (const p of ["0000", "1111", "1234", "4321", "7890", "0987"]) expect(isWeakPin(p), p).toBe(true);
    for (const p of ["4826", "1357", "2024", "9182"]) expect(isWeakPin(p), p).toBe(false);
  });
});

describe("lockout", () => {
  it(`locks for 15 minutes on the ${MAX_TRIES}th wrong PIN`, () => {
    const now = Date.parse("2026-12-23T10:00:00Z");
    let rec = { failed: 0, lockedUntil: null as string | null };
    for (let i = 1; i < MAX_TRIES; i++) {
      rec = afterWrongPin(rec, now);
      expect(rec).toEqual({ failed: i, lockedUntil: null });
    }
    rec = afterWrongPin(rec, now);
    expect(rec.lockedUntil).toBe(new Date(now + LOCK_MS).toISOString());
    expect(isLocked(rec, now + LOCK_MS - 1)).toBe(true);
    expect(isLocked(rec, now + LOCK_MS)).toBe(false);
  });
});

describe("mobile number", () => {
  it("accepts common ways of writing an Indian mobile", () => {
    for (const p of ["9876543210", "+91 98765 43210", "+919876543210", "098765-43210", "919876543210"]) {
      expect(staffPinSignInSchema.parse({ phone: p, pin: "4826" }).phone, p).toBe("9876543210");
    }
  });
  it("refuses landlines, short numbers and non-4-digit PINs", () => {
    for (const phone of ["5876543210", "98765", "abcdefghij"]) expect(() => staffPinSignInSchema.parse({ phone, pin: "4826" })).toThrow();
    for (const pin of ["123", "12345", "12a4"]) expect(() => setStaffPinSchema.parse({ employeeId: "e", phone: "9876543210", pin })).toThrow();
    expect(() => staffPinSignInSchema.parse({ phone: "9876543210", pin: "4826", role: "admin" })).toThrow();
  });
});
