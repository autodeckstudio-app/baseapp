import { expect, it, vi } from "vitest";
vi.mock("./firebase", () => ({ db: {}, functions: {} }));
vi.mock("expo-crypto", () => ({ randomUUID: () => "id" }));
import { bookingCode, type ServiceJob, type VisitRequestRead } from "@autodeck/core";
import { matchCheckIn, readCheckInCode } from "./check-in";

const code = bookingCode("booking-1");
it("reads a scanned or typed code, with or without AD", () => {
  expect(readCheckInCode(code)).toBe(code);
  expect(readCheckInCode(code.toLowerCase().replace(/-/g, " "))).toBe(code);
  expect(readCheckInCode(code.slice(3))).toBe(code);
  expect(readCheckInCode("https://example.com")).toBeNull();
  expect(readCheckInCode("")).toBeNull();
});
it("finds the booked job or the planned visit, never a cancelled one", () => {
  const job = (id: string, bookingId: string | null, status = "PENDING_VEHICLE") => ({ id, bookingId, status }) as ServiceJob;
  const visit = (id: string, status = "expected") => ({ id, status }) as VisitRequestRead;
  expect(matchCheckIn(code, [job("a", "booking-1"), job("b", "booking-2"), job("c", null)], [visit("v")])).toEqual([{ kind: "job", job: job("a", "booking-1") }]);
  expect(matchCheckIn(code, [job("a", "booking-1", "CANCELLED")], [])).toEqual([]);
  expect(matchCheckIn(bookingCode("v"), [], [visit("v"), visit("w")])).toHaveLength(1);
  expect(matchCheckIn(bookingCode("v"), [], [visit("v", "withdrawn")])).toEqual([]);
});
