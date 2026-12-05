import { describe, it, expect } from "vitest";
import { createBookingSchema } from "../../schemas/booking.js";

const base = { serviceId: "s", vehicleId: "v", vehicleCategory: "sedan", studioId: "st", scheduledDate: "2030-01-02", scheduledTime: "10:00", idempotencyKey: "k" };

describe("createBooking onBehalfOfCustomerId", () => {
  it("accepts a customer id", () => {
    expect(createBookingSchema.safeParse({ ...base, onBehalfOfCustomerId: "cust1" }).success).toBe(true);
  });
  it("rejects an empty customer id", () => {
    expect(createBookingSchema.safeParse({ ...base, onBehalfOfCustomerId: "" }).success).toBe(false);
  });
});
