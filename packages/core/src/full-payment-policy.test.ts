import { describe, expect, it } from "vitest";
import { advanceAllowed } from "./full-payment-policy.js";

const svc = (home: string, extra: object = {}) => ({ category: home === "detailing" ? "other" : home, customerMenu: { home }, ...extra });

describe("advanceAllowed", () => {
  it("washes and detailing are paid in full", () => {
    expect(advanceAllowed([svc("washing")], { quoteBooking: false })).toBe(false);
    expect(advanceAllowed([svc("detailing")], { quoteBooking: false })).toBe(false);
    expect(advanceAllowed([svc("detailing"), svc("washing")], { quoteBooking: false })).toBe(false);
  });
  it("protection, repairs and modifications may reserve with 20%", () => {
    expect(advanceAllowed([svc("paint")], { quoteBooking: false })).toBe(true);
    expect(advanceAllowed([svc("garage")], { quoteBooking: false })).toBe(true);
    expect(advanceAllowed([svc("modifications")], { quoteBooking: false })).toBe(true);
    expect(advanceAllowed([svc("washing"), svc("paint")], { quoteBooking: false })).toBe(true);
  });
  it("inspection and quote bookings are not forced to pay in full", () => {
    expect(advanceAllowed([svc("washing", { priceOnRequest: true })], { quoteBooking: false })).toBe(true);
    expect(advanceAllowed([svc("detailing", { customerMenu: { home: "detailing", priceMode: "inspection" } })], { quoteBooking: false })).toBe(true);
    expect(advanceAllowed([svc("washing")], { quoteBooking: true })).toBe(true);
  });
  it("a pickup add-on does not unlock the advance for a wash", () => {
    expect(advanceAllowed([svc("washing"), { category: "pickup" }], { quoteBooking: false })).toBe(false);
  });
});
