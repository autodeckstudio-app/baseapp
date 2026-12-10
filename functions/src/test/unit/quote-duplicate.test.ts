import { describe, it, expect } from "vitest";
import { isOpenQuoteBooking, isOpenQuoteJourney, quoteStatusWords } from "../../lib/quote-duplicate.js";

const now = Date.parse("2026-12-09T10:00:00Z");
describe("duplicate quote guard", () => {
  it("blocks while a request, price or approved live booking is open", () => {
    for (const quoteStatus of ["requested", "quoted", "approved"]) expect(isOpenQuoteBooking({ priceOnRequest: true, quoteStatus, status: "CONFIRMED" }, now)).toBe(true);
  });
  it("lets a new request through once the old one is closed", () => {
    expect(isOpenQuoteBooking({ priceOnRequest: true, quoteStatus: "declined", status: "CONFIRMED" }, now)).toBe(false);
    expect(isOpenQuoteBooking({ priceOnRequest: true, quoteStatus: "requested", status: "CANCELLED" }, now)).toBe(false);
    expect(isOpenQuoteBooking({ priceOnRequest: true, quoteStatus: "approved", status: "COMPLETED" }, now)).toBe(false);
    expect(isOpenQuoteBooking({ priceOnRequest: true, quoteStatus: "quoted", status: "CONFIRMED", quoteExpiresAt: "2026-12-01T00:00:00Z" }, now)).toBe(false);
    expect(isOpenQuoteBooking({ priceOnRequest: false, quoteStatus: "requested", status: "CONFIRMED" }, now)).toBe(false);
  });
  it("treats journeys as open until declined or booked", () => {
    for (const phase of ["requested", "offered", "accepted", "inspection_requested", "inspection_confirmed", "inspection_arrived", "inspection_completed"]) expect(isOpenQuoteJourney({ phase })).toBe(true);
    for (const phase of ["declined", "visit_booked"]) expect(isOpenQuoteJourney({ phase })).toBe(false);
  });
  it("words the status for the customer", () => {
    expect(quoteStatusWords("requested")).toContain("waiting");
    expect(quoteStatusWords("quoted")).toContain("review");
  });
});
