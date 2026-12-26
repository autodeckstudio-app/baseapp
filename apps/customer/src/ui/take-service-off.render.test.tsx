import React from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { act, create } from "react-test-renderer";
const h = vi.hoisted(() => ({ calls: [] as any[], fee: 0, fail: "" }));
vi.mock("../lib/booking-service", () => ({
  removeBookingService: async (...a: any[]) => { h.calls.push(a); if (h.fail) throw new Error(h.fail); return { serviceId: a[1], name: "Ceramic Coat", feePaise: h.fee, refundPaise: 2_000_000 - h.fee, totalPaise: 100_000 + h.fee, duePaise: 0 }; },
}));
import { Button, LinkAction } from "./kit";
import { TakenOff, TakeServiceOff } from "./TakeServiceOff";

const pb = { basePrice: 2_000_000, scopeAdjustment: 0, addOns: [{ id: "s", name: "Seat Clean", price: 100_000 }], subtotal: 2_100_000, pickupFee: 0, dropFee: 0, membershipDiscount: null };
const booking = (o: any = {}) => ({ id: "b", updatedAt: "v1", status: "CONFIRMED", serviceId: "c", scheduledAt: "2099-01-01T05:00:00.000Z", priceBreakdown: pb, lines: [{ serviceId: "c", name: "Ceramic Coat" }, { serviceId: "s", name: "Seat Clean" }], ...o }) as any;
const says = (r: any) => JSON.stringify(r.toJSON(), (k, v) => (k === "style" || k === "className" ? undefined : v));
const press = (r: any, label: string) => act(async () => { const b = r.root.findAllByType(Button).find((n: any) => n.props.label === label) ?? r.root.findAllByType(LinkAction).find((n: any) => n.props.label === label); await b.props.onPress(); });
const show = async (o: any = {}, props: any = {}) => { let r: any; await act(async () => { r = create(<TakeServiceOff booking={booking(o)} job={{ status: "PENDING_VEHICLE" }} onAsk={() => {}} onBook={() => {}} onDone={() => {}} {...props} />); }); return r; };
beforeEach(() => { h.calls = []; h.fee = 0; h.fail = ""; });

it("late: shows the charge with its reason, the refund and moving first, then sends exactly what was shown", async () => {
  h.fee = 200_000; const done = vi.fn(), book = vi.fn(), r = await show({}, { onDone: done, onBook: book });
  await press(r, "Move or take one service off"); await press(r, "Take off");
  for (const t of ["Cancellation charge", "Your bay and team were reserved for this time", "₹2,000", "₹18,000", "Ask to move it instead"]) expect(says(r)).toContain(t);
  expect(says(r)).not.toMatch(/keep \d|%/);
  await press(r, "Hold to take it off");
  expect(h.calls[1]).toMatchObject(["b", "c", { feePaise: 200_000, refundPaise: 1_800_000, totalPaise: 300_000 }]); expect(done).toHaveBeenCalledTimes(1);
  // Moving one service: it is off, and goes to another day in one tap.
  expect(says(r)).toContain("Ceramic Coat is off this visit"); await press(r, "Book it for another day"); expect(book).toHaveBeenCalledWith("c");
});
it("free work says so, and a failed check changes nothing", async () => {
  const r = await show(); await press(r, "Move or take one service off"); await press(r, "Take off");
  expect(says(r)).toContain("None"); expect(says(r)).not.toContain("move it instead");
  h.fail = "internal"; const x = await show(); await press(x, "Move or take one service off"); await press(x, "Take off");
  expect(says(x)).toContain("Nothing is changed.");
});
it("is not offered for one service, a joined visit or a car at the studio", async () => {
  for (const [o, p] of [[{ lines: [{ serviceId: "c", name: "Ceramic Coat" }] }, {}], [{ visitId: "v" }, {}], [{}, { job: { status: "VEHICLE_RECEIVED" } }]]) expect((await show(o, p)).toJSON()).toBeNull();
});
it("money of a service that came off is shown until it is sent", async () => {
  let r: any; await act(async () => { r = create(<TakenOff booking={booking({ serviceRemovals: [{ id: "off_1", name: "Seat Clean", refundPaise: 100_000, status: "awaiting_admin" }, { id: "off_2", name: "Wash", refundPaise: 0, status: "none" }] })} />); });
  expect(says(r)).toContain("Refund waiting for studio approval"); expect(says(r)).toContain("₹1,000"); expect(says(r)).not.toContain("Wash");
});
