import { describe, expect, it } from "vitest";
import type { ServiceJob, VisitRequestRead } from "@autodeck/core";
import { boardDays, boardOf, isGarageJob, isOnBoard, jobCard, visitCard } from "./office-board";

const now = Date.parse("2026-12-24T06:00:00Z"), today = "2026-12-24";
const job = (id: string, status: string, over: object = {}) => ({ id, status, bayId: "", paymentStatus: "unpaid", totalAmount: 60000, scheduledDate: today, scheduledAt: "2026-12-24T04:30:00Z", estimatedEndAt: "2026-12-24T06:40:00Z", createdAt: "2026-12-24T04:00:00Z", updatedAt: "2026-12-24T05:00:00Z", statusHistory: [], vehicleSnapshot: { make: "Tata", model: "Nexon", color: "Red" }, lines: [{ name: "Regular Wash" }], ...over }) as unknown as ServiceJob;
const visit = (id: string, over: object = {}) => ({ id, vehicleLabel: "Kia Seltos", lines: [{ serviceId: "s", name: "Ceramic coating", inspection: false }], window: "afternoon", status: "expected", ...over }) as unknown as VisitRequestRead;
const card = (j: ServiceJob, quote?: "requested" | "quoted") => jobCard(j, quote, today, now);

describe("Cars board", () => {
  it("puts each car in the column of the step it is on", () => {
    const board = boardOf([card(job("come", "PENDING_VEHICLE")), card(job("bay", "STANDBY")), card(job("ask", "VEHICLE_RECEIVED"), "quoted"), card(job("work", "IN_PROGRESS")), card(job("qc", "QUALITY_CHECK")), card(job("give", "READY_FOR_DELIVERY")), card(job("gone", "DELIVERED"))]);
    expect(Object.fromEntries(Object.entries(board).map(([k, l]) => [k, l.map((c) => c.key).sort()]))).toEqual({ coming: ["come"], waiting: ["ask", "bay"], working: ["qc", "work"], ready: ["give", "gone"] });
  });
  it("late cars come first and say how late", () => {
    const board = boardOf([card(job("ok", "IN_PROGRESS")), card(job("late", "IN_PROGRESS", { estimatedEndAt: "2026-12-24T05:40:00Z" }))]);
    expect(board.working.map((c) => [c.key, c.note, c.tone])).toEqual([["late", "20 min late", "late"], ["ok", "40 min left", "plain"]]);
  });
  it("a car that left without paying is never shown as settled", () => {
    expect([card(job("a", "DELIVERED")).note, card(job("b", "DELIVERED", { paymentStatus: "paid" })).note, card(job("c", "READY_FOR_DELIVERY")).note]).toEqual(["Handed over, to pay", "Handed over, paid", "Ready, to pay"]);
  });
  it("app visits sit with booked cars by time, and one whose car arrived is not shown twice", () => {
    const board = boardOf([visitCard(visit("v")), visitCard(visit("here", { status: "arrived" })), visitCard(visit("no", { status: "no_show", window: "morning" })), card(job("three", "PENDING_VEHICLE", { scheduledAt: "2026-12-24T09:30:00Z" })), card(job("ten", "PENDING_VEHICLE"))]);
    expect(board.coming.map((c) => c.key)).toEqual(["ten", "v", "three", "no"]);
    expect(board.coming.at(-1)?.note).toBe("Did not come");
  });
  it("a visit cancelled in the app leaves the board, like a cancelled job", () => {
    expect(boardOf([visitCard(visit("v")), visitCard(visit("off", { status: "withdrawn" }))]).coming.map((c) => c.key)).toEqual(["v"]);
    expect(isOnBoard(job("off", "CANCELLED"), "2026-12-24", "2026-12-24")).toBe(false);
  });
});
it("a booked visit shows the car's own name and colour, not the label with the plate", () => {
  const v = visit("v", { vehicleLabel: "Kia Seltos GJ01CD5678" });
  expect(visitCard(v).car).toBe("Kia Seltos GJ01CD5678");
  expect(visitCard(v, { make: "Kia", model: "Seltos", color: "Blue" } as never)).toMatchObject({ car: "Kia Seltos", look: "seltos-blue" });
});
describe("which cars are on the board", () => {
  it("today keeps every car until it leaves, and a booked car that never came", () => {
    const old = { scheduledDate: "2026-12-20", updatedAt: "2026-12-20T05:00:00Z" };
    expect([job("a", "IN_PROGRESS", old), job("b", "PENDING_VEHICLE", old), job("c", "DELIVERED", old), job("d", "CANCELLED"), job("e", "DELIVERED"), job("f", "PENDING_VEHICLE", { scheduledDate: "2026-12-26" })].filter((j) => isOnBoard(j, today, today)).map((j) => j.id)).toEqual(["a", "b", "e"]);
    expect(card(job("b", "PENDING_VEHICLE", old)).note).toBe("Was due 20 Dec");
  });
  it("another day shows only the cars booked for it", () => {
    expect([job("a", "IN_PROGRESS"), job("b", "PENDING_VEHICLE", { scheduledDate: "2026-12-25" })].filter((j) => isOnBoard(j, "2026-12-25", today)).map((j) => j.id)).toEqual(["b"]);
  });
  it("a check-up waiting without a bay still counts as garage work", () => {
    const garage = new Set(["g1"]);
    expect([isGarageJob(job("a", "STANDBY"), garage, "requested"), isGarageJob(job("b", "IN_PROGRESS", { bayId: "g1" }), garage, null), isGarageJob(job("c", "IN_PROGRESS", { bayId: "w1" }), garage, null), isGarageJob(job("d", "STANDBY"), garage, undefined)]).toEqual([true, true, false, false]);
  });
});
it("offers a week of days, and keeps one opened from the bookings grid beyond it", () => {
  expect(boardDays(today, today).map((d) => d.label)).toEqual(["Today", "Tomorrow", "Saturday", "Sunday", "Monday", "Tuesday", "Wednesday"]);
  expect(boardDays(today, "2027-01-03").at(-1)).toEqual({ day: "2027-01-03", label: "Sun, 3 Jan" });
});

it("a car that came with nothing saved yet waits in plain sight", () => {
  const v = { id: "v", window: "evening", status: "arrived", started: false, vehicleLabel: "Tesla Model Y", lines: [{ name: "Premium Wash" }] } as never;
  expect(visitCard(v)).toMatchObject({ column: "waiting", note: "Here, not started", tone: "act" });
});
