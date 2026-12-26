import React from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { act, create } from "react-test-renderer";
const h = vi.hoisted(() => ({ calls: [] as any[], approved: [] as any[], fee: 0, fail: "" }));
vi.mock("../lib/bookings-service", () => ({
  removeBookingService: async (d: any) => { h.calls.push(d); if (h.fail && !d.preview) throw new Error(h.fail); const fee = d.feeAction === "charge" ? h.fee : 0; return { serviceId: d.serviceId, name: "Ceramic Coat", pricePaise: 2_000_000, feePaise: fee, refundPaise: 2_000_000 - fee, totalPaise: 100_000 + fee, duePaise: 0, refundWaiting: false }; },
  approveServiceRefund: async (...a: any[]) => { h.approved.push(a); },
}));
import { RemoveServicePanel } from "./RemoveServicePanel";

const booking = (o: any = {}) => ({ id: "b", updatedAt: "v1", status: "CONFIRMED", scheduledAt: "2099-01-01T05:00:00.000Z", lines: [{ serviceId: "c", name: "Ceramic Coat" }, { serviceId: "s", name: "Seat Clean" }], ...o }) as any;
const job = { id: "j", status: "PENDING_VEHICLE" } as any;
const says = (r: any) => JSON.stringify(r.toJSON());
const button = (r: any, label: string) => r.root.findAllByType("button").find((n: any) => n.children.join("") === label || n.children[0]?.children?.join?.("") === label);
const tap = (r: any, label: string) => act(async () => button(r, label).props.onClick());
const show = async (b: any, j: any = job) => { let r: any; await act(async () => { r = create(<RemoveServicePanel booking={b} job={j} />); }); return r; };
beforeEach(() => { h.calls = []; h.approved = []; h.fee = 0; h.fail = ""; });

it("late big work: the office picks who is taking it off, and sends the numbers it saw", async () => {
  h.fee = 200_000;
  const r = await show(booking());
  await tap(r, "Choose"); await tap(r, "Ceramic Coat");
  expect(says(r)).toContain("Charge ₹2,000, refund ₹18,000"); expect(says(r)).toContain("Refund ₹20,000");
  await tap(r, "The customer is");
  expect(h.calls.at(-1)).toEqual({ bookingId: "b", serviceId: "c", feeAction: "charge", expected: { feePaise: 200_000, refundPaise: 1_800_000, totalPaise: 300_000 } });
  expect(says(r)).toContain("Ceramic Coat is off. The customer is told.");
});
it("nothing to charge: one answer only, and a refusal is shown", async () => {
  h.fail = "The amount changed. Check it again.";
  const r = await show(booking());
  await tap(r, "Choose"); await tap(r, "Ceramic Coat");
  expect(button(r, "The customer is")).toBeUndefined();
  await tap(r, "Take it off");
  expect(says(r)).toContain("The amount changed");
});
it("a refund the customer waits for is approved in one tap, also after the booking was cancelled; single-service bookings show nothing", async () => {
  const r = await show(booking({ status: "CANCELLED", serviceRemovals: [{ id: "off_1", serviceId: "s", name: "Seat Clean", status: "awaiting_admin", refundPaise: 100_000, feePaise: 0 }] }));
  expect(button(r, "Choose")).toBeUndefined();
  await tap(r, "Approve");
  expect(h.approved).toEqual([["b", "off_1"]]);
  expect((await show(booking({ lines: [{ serviceId: "c", name: "Ceramic Coat" }] }))).toJSON()).toBeNull();
});
