// Cancelling is one step, a late car can be moved, and money from a missed visit stays unless the admin refunds it.
import React from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { act, create } from "react-test-renderer";
const h = vi.hoisted(() => ({ calls: [] as any[], preview: null as any, resolved: [] as any[], moves: [] as any[], wait: null as any, hold: false, answer: null as any }));
vi.mock("../lib/bookings-service", () => ({
  adminCancelBooking: async (data: any) => { h.calls.push(data); if (h.hold) return new Promise((r) => { h.wait = r; }); return h.answer(data); },
  settleCancellationFee: vi.fn(), settleManualRefund: vi.fn(), setBookingQuote: vi.fn(), decideBookingRescheduleRequest: vi.fn(), recordNoShowContact: vi.fn(), getNoShowResolution: vi.fn(),
  previewNoShowResolution: async () => h.preview, resolveNoShow: async (d: any) => { h.resolved.push(d); return { refundRequestId: "r" }; },
}));
vi.mock("../lib/firebase", () => ({ functions: {}, db: {} }));
vi.mock("firebase/functions", () => ({ httpsCallable: (_f: any, name: string) => async (data: any) => { if (name === "getAvailability") return { data: { slots: [{ date: "2099-01-01", startTime: "16:30", startAt: "2099-01-01T11:00:00.000Z" }, { date: "2099-01-01", startTime: "16:00", startAt: "2099-01-01T10:30:00.000Z" }] } }; h.moves.push([name, data]); return { data: {} }; } }));
vi.mock("./CombinedReturnPanel", () => ({ CombinedReturnPanel: "CombinedReturn" }));
import { CancelBookingPanel } from "./CancelBookingPanel";
import { NoShowPanel } from "./NoShowPanel";
import { ChangeTime } from "./ChangeTime";

const booking = (id = "b", o: any = {}) => ({ id, updatedAt: "v1", status: "CONFIRMED", combinedPayment: { version: 2, choice: "advance20", totalPaise: 115050, payNowPaise: 23100, balancePaise: 91950 }, ...o }) as any;
const says = (r: any) => JSON.stringify(r.toJSON());
const button = (r: any, label: string) => r.root.findAllByType("button").find((n: any) => n.children.join("") === label);
const pick = (r: any, label: string) => r.root.findAllByType("button").find((n: any) => n.children[0]?.type === "b" && n.children[0].children.join("") === label);
beforeEach(() => { h.calls = []; h.resolved = []; h.moves = []; h.hold = false; h.answer = (d: any) => (d.feeAction === "charge" ? { paidPaise: 23100, feePaise: 10000, refundPaise: 13100, method: "combined_original_methods" } : { paidPaise: 23100, feePaise: 0, refundPaise: 23100, method: "combined_original_methods" }); });

it("nothing paid: two taps, no reason and no fee to think about", async () => {
  h.answer = () => ({ paidPaise: 0, feePaise: 0, policyFeePaise: 0, refundPaise: 0, method: null });
  let r: any; await act(async () => { r = create(<CancelBookingPanel booking={booking("n", { paymentStatus: "unpaid" })} job={null} />); });
  await act(async () => button(r, "Cancel").props.onClick());
  expect(says(r)).toContain("Nothing was paid."); expect(r.root.findAllByType("input")).toHaveLength(0);
  await act(async () => pick(r, "Cancel booking").props.onClick());
  expect(h.calls).toEqual([{ bookingId: "n", reason: "Cancelled by the office", feeAction: "waive", preview: true }, { bookingId: "n", reason: "Cancelled by the office", feeAction: "waive" }]);
  expect(says(r)).toContain("Booking cancelled. The customer is told.");
});
it("something paid: each answer says what happens to the money, and cancels at once, even when an earlier cancel was left waiting for a payment check", async () => {
  let r: any; await act(async () => { r = create(<CancelBookingPanel booking={booking("b", { paymentStatus: "partial", cancelIntent: { state: "needs_review", requestedAt: "2026-11-09T10:00:00Z" } })} job={null} />); });
  expect(says(r)).not.toContain("payment check");
  await act(async () => button(r, "Cancel").props.onClick());
  expect(says(r)).toContain("Refund ₹231"); expect(says(r)).toContain("Charge ₹100, refund ₹131"); expect(says(r)).toContain("after you approve it");
  await act(async () => pick(r, "The customer is").props.onClick());
  expect(h.calls.at(-1)).toEqual({ bookingId: "b", reason: "Customer asked to cancel", feeAction: "charge" });
  expect(h.calls.filter((c) => !c.preview)).toHaveLength(1);
  await act(async () => r.unmount());
});
it("one of several joined bookings can be cancelled here too, and a refusal points to the visit", async () => {
  h.answer = () => { throw new Error("Money is recorded on this one, so it cannot be cancelled in one tap."); };
  let r: any; await act(async () => { r = create(<CancelBookingPanel booking={booking("j", { paymentStatus: "unpaid", visitId: "v" })} job={{ id: "job", status: "PENDING_VEHICLE" } as any} />); });
  await act(async () => button(r, "Cancel").props.onClick());
  expect(says(r)).toContain("Money is recorded on this one"); expect(r.root.findByType("a").props.href).toBe("/jobs/job");
  expect(pick(r, "Cancel booking")).toBeUndefined();
});

it("a late answer for one booking never shows on another", async () => {
  h.hold = true; let r: any; await act(async () => { r = create(<CancelBookingPanel booking={booking("old")} job={null} />); });
  await act(async () => { button(r, "Cancel").props.onClick(); });
  await act(async () => r.update(<CancelBookingPanel booking={booking("new")} job={null} />));
  await act(async () => h.wait({ paidPaise: 999, feePaise: 1, refundPaise: 998, method: "combined_original_methods" }));
  expect(pick(r, "We are")).toBeUndefined();
  await act(async () => r.unmount());
});

it("a missed visit that ended: the charge or everything back, the admin's own choice", async () => {
  h.preview = { bookingId: "b", capturedPaise: 23100, candidates: [{ key: "late_charge", chargePaise: 4600, refundPaise: 18500 }, { key: "waive", chargePaise: 0, refundPaise: 23100 }], policyNote: "" };
  let r: any; await act(async () => { r = create(<NoShowPanel booking={booking("b", { status: "CANCELLED", missedAt: "2026-12-25T15:30:00Z" })} onError={vi.fn()} />); });
  expect(says(r)).toContain("They paid ₹231."); expect(says(r)).not.toMatch(/[Kk]eep/);
  await act(async () => button(r, "Charge ₹46, refund ₹185").props.onClick());
  await act(async () => button(r, "Refund all ₹231").props.onClick());
  expect(h.resolved).toEqual([]); // a tap only chooses
  await act(async () => button(r, "Yes, refund all").props.onClick());
  expect(h.resolved).toEqual([{ bookingId: "b", resolution: "waive", chargePaise: 0, reason: "Refunded by the office" }]);
  await act(async () => r.unmount());
});

it("a missed visit with nothing paid asks for no decision", async () => {
  h.preview = { bookingId: "b", capturedPaise: 0, candidates: [{ key: "waive", chargePaise: 0, refundPaise: 0 }], policyNote: "Pick" };
  let r: any; await act(async () => { r = create(<NoShowPanel booking={booking("b", { status: "CANCELLED", missedAt: "2026-12-25T15:30:00Z" })} onError={vi.fn()} />); });
  expect(says(r)).toContain("Nothing was paid online."); expect(says(r)).not.toContain("Refund all");
  await act(async () => r.unmount());
});

it("the office moves a car that is not here yet", async () => {
  let r: any; await act(async () => { r = create(<ChangeTime job={{ id: "j", bookingId: "b", serviceId: "s", studioId: "st" } as any} />); });
  await act(async () => button(r, "Change the time").props.onClick());
  expect(says(r).indexOf("4:00 pm")).toBeLessThan(says(r).indexOf("4:30 pm")); // earliest first, whichever bay is free
  await act(async () => button(r, "4:00 pm").props.onClick());
  await act(async () => button(r, "Move to Thu, 1 Jan, 4:00 pm").props.onClick());
  expect(h.moves).toEqual([["rescheduleBooking", expect.objectContaining({ bookingId: "b", newDate: "2099-01-01", newTime: "16:00" })]]);
  expect(says(r)).toContain("Moved to the new time.");
  await act(async () => r.unmount());
});
it("no fee applies: one button, and it says the money all goes back", async () => {
  h.answer = () => ({ paidPaise: 23100, feePaise: 0, refundPaise: 23100, method: "combined_original_methods" });
  let r: any; await act(async () => { r = create(<CancelBookingPanel booking={booking("f", { paymentStatus: "paid" })} job={null} />); });
  await act(async () => button(r, "Cancel").props.onClick());
  expect(says(r)).toContain("They paid ₹231. All of it goes back."); expect(pick(r, "We are")).toBeUndefined(); expect(pick(r, "Cancel booking")).toBeDefined();
});
