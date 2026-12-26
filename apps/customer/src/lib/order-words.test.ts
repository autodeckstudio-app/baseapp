import { describe, expect, it } from "vitest";
import type { Booking, BookingOrder } from "@autodeck/core";
import { orderWords } from "./order-words";
import { getRescheduleEligibility } from "./booking-rules";

const item = (state: BookingOrder["items"][number]["state"], more: object = {}) => ({ serviceId: "film", name: "Film", state, expectedDate: null, orderedAt: null, hereAt: null, ...more });
const order = (step: BookingOrder["step"], items: BookingOrder["items"], more: Partial<Booking> = {}) => ({ id: "b", status: "CONFIRMED", serviceId: "film", waitingSince: "2026-12-26T06:00:00.000Z", updatedAt: "2026-12-26T06:00:00.000Z", scheduledAt: "2026-12-20T06:00:00.000Z", rescheduleCount: 0, order: { step, items }, ...more }) as unknown as Booking;

describe("what an order says about itself", () => {
  it("goes from half unpaid to ordering, on the way with its day, and here with the last day to pick", () => {
    expect(orderWords(order("to_order", [item("to_order")], { status: "PENDING" }))).toMatchObject({ word: "Pay to order", canPick: false });
    expect(orderWords(order("to_order", [item("to_order")]))).toMatchObject({ title: "We are ordering it", at: 1, canPick: false });
    expect(orderWords(order("ordered", [item("ordered", { expectedDate: "2027-01-05" })]))).toMatchObject({ title: "It is on the way", at: 2, sub: expect.stringContaining("5 Jan") });
    // 60 days from 26 December.
    expect(orderWords(order("here", [item("here")]))).toMatchObject({ title: "It is here", canPick: true, sub: expect.stringContaining("24 Feb") });
  });
  it("says so when it comes again, or is not available", () => {
    expect(orderWords(order("ordered", [item("ordered", { problem: true })]))?.title).toBe("It is coming again");
    expect(orderWords(order("unavailable", [item("unavailable")]))?.title).toBe("Not available right now");
  });
  it("is silent once a time is picked, when it is over, and for every other booking", () => {
    expect(orderWords(order("booked", [item("here")]))).toBeNull();
    expect(orderWords(order("here", [item("here")], { status: "CANCELLED" }))).toBeNull();
    expect(orderWords({ status: "CONFIRMED" } as Booking)).toBeNull();
  });
  it("a time can be picked only when the product is here", () => {
    expect(getRescheduleEligibility(order("ordered", [item("ordered")]))).toMatchObject({ eligible: false, reason: "You pick your time once the product is here." });
    expect(getRescheduleEligibility(order("here", [item("here")])).eligible).toBe(true);
  });
});
