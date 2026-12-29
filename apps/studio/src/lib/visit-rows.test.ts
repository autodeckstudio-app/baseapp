import { describe, expect, it } from "vitest";
import type { ServiceJob } from "@autodeck/core";
import { visitRows } from "./visit-rows";

const job = (id: string, over: object = {}) => ({ id, status: "DELIVERED", scheduledAt: "2026-12-20T05:00:00Z", totalAmount: 50000, paymentStatus: "paid", ...over }) as unknown as ServiceJob;
const ids = (rows: ServiceJob[]) => rows.map((r) => r.id);

describe("a customer's visits", () => {
  it("puts the newest first and keeps open cars apart from past ones", () => {
    const r = visitRows([job("old", { scheduledAt: "2026-11-01T05:00:00Z" }), job("new"), job("open", { status: "IN_PROGRESS" }), job("off", { status: "CANCELLED", scheduledAt: "2026-10-01T05:00:00Z" })]);
    expect(ids(r.here)).toEqual(["open"]);
    expect(ids(r.past)).toEqual(["new", "old", "off"]);
  });
  it("never says a car is here before it came; a car left the evening before is here", () => {
    const r = visitRows([job("booked", { status: "PENDING_VEHICLE" }), job("order", { status: "PENDING_VEHICLE", waitingSince: "x", onOrder: true }), job("left", { status: "PENDING_VEHICLE", droppedOffAt: "x" })]);
    expect(ids(r.here)).toEqual(["left"]);
    expect(ids(r.coming).sort()).toEqual(["booked", "order"]);
  });
  it("lists only a car that went home with money left to pay", () => {
    const r = visitRows([job("due", { paymentStatus: "unpaid" }), job("paid"), job("free", { paymentStatus: "unpaid", totalAmount: 0 }), job("part", { paymentStatus: "unpaid", visitId: "v1" }), job("here", { paymentStatus: "unpaid", status: "IN_PROGRESS" })]);
    expect(ids(r.unpaid)).toEqual(["due"]);
  });
});
