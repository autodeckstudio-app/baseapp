// Cancelling is one step, a late car can be moved, and money from a missed visit stays unless the admin refunds it.
import React from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { act, create } from "react-test-renderer";
const h = vi.hoisted(() => ({ calls: [] as any[], preview: null as any, resolved: [] as any[], moves: [] as any[], wait: null as any, hold: false }));
vi.mock("../lib/bookings-service", () => ({
  adminCancelBooking: async (data: any) => { h.calls.push(data); if (h.hold) return new Promise((r) => { h.wait = r; }); return { paidPaise: 23100, feePaise: 10000, refundPaise: 13100, method: "combined_original_methods" }; },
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
const type = (r: any, placeholder: string, value: string) => act(async () => r.root.findAllByType("input").find((n: any) => n.props.placeholder === placeholder).props.onChange({ target: { value } }));
beforeEach(() => { h.calls = []; h.resolved = []; h.moves = []; h.hold = false; });

it("nothing paid: no fee unless the office picks one", async () => {
  let r: any; await act(async () => { r = create(<CancelBookingPanel booking={booking("n", { paymentStatus: "unpaid" })} job={null} />); });
  await type(r, "Why is it being cancelled", "Customer asked to cancel");
  await act(async () => button(r, "Review").props.onClick());
  expect(h.calls).toEqual([{ bookingId: "n", reason: "Customer asked to cancel", feeAction: "waive", preview: true }]);
});
it("shows the money first, then cancels at once, even when an earlier cancel was left waiting for a payment check", async () => {
  let r: any; await act(async () => { r = create(<CancelBookingPanel booking={booking("b", { paymentStatus: "partial", cancelIntent: { state: "needs_review", requestedAt: "2026-11-09T10:00:00Z" } })} job={null} />); });
  expect(says(r)).not.toContain("payment check");
  await type(r, "Why is it being cancelled", "Customer asked to cancel");
  await act(async () => button(r, "Review").props.onClick());
  expect(says(r)).toContain("Back the way they paid, after you approve it");
  await act(async () => button(r, "Confirm cancel").props.onClick());
  expect(h.calls).toEqual([{ bookingId: "b", reason: "Customer asked to cancel", feeAction: "charge", preview: true }, { bookingId: "b", reason: "Customer asked to cancel", feeAction: "charge" }]);
  expect(says(r)).toContain("Booking cancelled.");
  await act(async () => r.unmount());
});

it("a late answer for one booking never shows on another", async () => {
  h.hold = true; let r: any; await act(async () => { r = create(<CancelBookingPanel booking={booking("old")} job={null} />); });
  await type(r, "Why is it being cancelled", "Customer asked to cancel");
  await act(async () => { void button(r, "Review").props.onClick(); });
  await act(async () => r.update(<CancelBookingPanel booking={booking("new")} job={null} />));
  await act(async () => h.wait({ paidPaise: 999, feePaise: 1, refundPaise: 998, method: "combined_original_methods" }));
  expect(button(r, "Confirm cancel")).toBeUndefined();
  await act(async () => r.unmount());
});

it("a missed visit keeps what was paid; a refund is the admin's own choice, with a reason", async () => {
  h.preview = { bookingId: "b", capturedPaise: 23100, rule: "all", candidates: [{ key: "keep_all", chargePaise: 23100, refundPaise: 0 }, { key: "waive", chargePaise: 0, refundPaise: 23100 }], policyNote: "" };
  let r: any; await act(async () => { r = create(<NoShowPanel booking={booking("b", { status: "CANCELLED", missedAt: "2026-12-25T15:30:00Z" })} onError={vi.fn()} />); });
  expect(says(r)).toContain("stays with AutoDeck");
  await act(async () => button(r, "Refund ₹231 anyway").props.onClick());
  expect(button(r, "Refund").props.disabled).toBe(true);
  await type(r, "Why (saved with the booking)", "Family emergency");
  await act(async () => button(r, "Refund").props.onClick());
  expect(h.resolved).toEqual([{ bookingId: "b", resolution: "waive", chargePaise: 0, reason: "Family emergency" }]);
  await act(async () => r.unmount());
});

it("a missed visit with nothing paid asks for no decision", async () => {
  h.preview = { bookingId: "b", capturedPaise: 0, candidates: [{ key: "waive", chargePaise: 0, refundPaise: 0 }], policyNote: "Pick" };
  let r: any; await act(async () => { r = create(<NoShowPanel booking={booking("b", { status: "CANCELLED", missedAt: "2026-12-25T15:30:00Z" })} onError={vi.fn()} />); });
  expect(says(r)).toContain("Nothing was paid online."); expect(says(r)).not.toContain("Waive");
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
