import { expect, it, vi } from "vitest";
vi.mock("./firebase", () => ({ functions: {} }));
import { arrivesHere, checkArrival, kmWarning, type ArrivalForm } from "./car-arrival";

const form = (f: Partial<ArrivalForm> = {}): ArrivalForm => ({ km: "", marks: null, damage: "", photo: null, ...f });

it("lets an empty form through without saving anything", () => {
  expect(checkArrival(form())).toEqual({ ok: true, touched: false, input: { odometer: null, damage: null } });
});
it("reads km however it is typed and keeps the marks only when there are some", () => {
  expect(checkArrival(form({ km: "41,230 km", marks: "some", damage: " Scratch on left door " }))).toEqual({ ok: true, touched: true, input: { odometer: 41230, damage: "Scratch on left door" } });
  expect(checkArrival(form({ marks: "none", damage: "old text" }))).toMatchObject({ touched: true, input: { damage: null } });
});
it("stops half answers", () => {
  expect(checkArrival(form({ km: "abc" })).ok).toBe(false);
  expect(checkArrival(form({ marks: "some" })).ok).toBe(false);
  expect(checkArrival(form({ km: "99999999" })).ok).toBe(false);
});
it("warns when the km went down", () => {
  expect(kmWarning("40000", 41230)).toContain("41,230");
  expect(kmWarning("42000", 41230)).toBeNull();
  expect(kmWarning("", 41230)).toBeNull();
  expect(kmWarning("5", null)).toBeNull();
});
it("moves only a booked car outside a shared visit", () => {
  expect(arrivesHere({ status: "PENDING_VEHICLE" })).toBe(true);
  expect(arrivesHere({ status: "PENDING_VEHICLE", visitId: "v" })).toBe(false);
  expect(arrivesHere({ status: "IN_PROGRESS" })).toBe(false);
});
