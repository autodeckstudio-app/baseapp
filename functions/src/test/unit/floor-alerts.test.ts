import { describe, expect, it } from "vitest";
import { floorAlertText } from "../../lib/notification-events.js";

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
  it("ignores other events", () => {
    expect(floorAlertText("booking.expired", booking)).toBeNull();
  });
});
