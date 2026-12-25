import { describe, expect, it } from "vitest";
import type { AuditLog } from "@autodeck/core";
import { customerAsk, floorAlertText } from "../../lib/notification-events.js";

describe("floor alerts", () => {
  const booking = { kind: "booking" as const, status: "CONFIRMED", when: "16 Dec at 10:00 am", vehicle: "creta" };
  it("tells the floor about new and cancelled bookings", () => {
    expect(floorAlertText("booking.created", booking)).toEqual({ title: "New booking", body: "Creta, 16 Dec at 10:00 am." });
    expect(floorAlertText("booking.confirmed", { ...booking, status: "CONFIRMED" })?.title).toBe("New booking");
    expect(floorAlertText("booking.cancelled", booking)?.title).toBe("Booking cancelled");
  });
  it("waits for payment on a held online booking", () => {
    expect(floorAlertText("booking.created", { ...booking, status: "PENDING" })).toBeNull();
  });
  it("passes on the customer's answer on extra work", () => {
    const a = { kind: "approval" as const, serviceName: "Headlight polish", vehicle: "City" };
    expect(floorAlertText("approval.approved", a)).toEqual({ title: "Customer said yes", body: "Go ahead with Headlight polish on the City." });
    expect(floorAlertText("approval.rejected", a)?.title).toBe("Customer said no");
  });
  it("only alerts confirmed pickups", () => {
    const p = { kind: "pickup" as const, status: "CONFIRMED", legs: "both" as const, when: "16 Dec, 9:00 am" };
    expect(floorAlertText("pickup.updated", p)).toEqual({ title: "Pickup and drop to do", body: "Pickup and drop at 16 Dec, 9:00 am." });
    expect(floorAlertText("pickup.updated", { ...p, status: "DECLINED" })).toBeNull();
    expect(floorAlertText("pickup.requested_by_office", { ...p, legs: "drop", when: null })?.title).toBe("Drop to do");
  });
  it("tells the floor when a booking moves", () => {
    expect(floorAlertText("booking.rescheduled", booking)?.title).toBe("Booking moved");
    expect(floorAlertText("booking.reschedule_decided", booking)?.title).toBe("Booking moved");
  });
  it("tells the floor about a new store order to pack", () => {
    expect(floorAlertText("store.order_placed", { kind: "store", number: "AD-S-12", fulfilment: "deliver" })).toEqual({ title: "New store order", body: "Order AD-S-12: pack it for delivery." });
    expect(floorAlertText("store.order_placed", { kind: "store", number: "AD-S-13", fulfilment: "collect" })?.body).toBe("Order AD-S-13: pack it for the customer to collect.");
    expect(floorAlertText("store.order_updated", { kind: "store", number: "AD-S-13", fulfilment: "collect" })).toBeNull();
  });
  it("ignores other events", () => {
    expect(floorAlertText("booking.expired", booking)).toBeNull();
  });
});

describe("what the office hears when a customer asks", () => {
  const log = (action: string, o: Partial<AuditLog> = {}) => ({ id: "l", action, entityId: "e", performedByRole: "customer", after: null, metadata: null, ...o }) as unknown as AuditLog;
  it.each([
    ["pickup.requested", "Pickup asked"], ["booking.reschedule_requested", "New time asked"], ["visit.requested", "Visit planned"], ["visit.coordination_requested", "Visit question"],
    ["carListing.submitted", "Car to approve"], ["carLead.created", "Buyer interested"], ["paper.submitted", "Papers to check"], ["account.deletion_requested", "A customer is leaving"],
  ])("%s", (action, title) => {
    expect(customerAsk(log(action))?.title).toBe(title);
    // The office doing the same thing for a customer already knows.
    expect(customerAsk(log(action, { performedByRole: "admin" }))).toBeNull();
  });
  it("stays quiet about everything else", () => { expect(customerAsk(log("vehicle.created"))).toBeNull(); });
});
