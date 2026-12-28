import { describe, expect, it } from "vitest";
import { newestPriceNotice, priceWaiting } from "./price-waiting";
import type { CustomerQuote } from "./service-quote";

const now = Date.parse("2026-12-28T12:00:00Z");
const notice = (id: string, createdAt: string, entityType = "Quote", type = "quote_ready") => ({ id, type, entityType, createdAt });
const quote = (id: string, phase: string, over: object = {}) => ({ id, phase, bookingId: null, offer: { goodTill: now + 86_400_000 }, ...over }) as unknown as CustomerQuote;

describe("a price that waits", () => {
  it("asks for prices only after a recent price alert", () => {
    expect(newestPriceNotice([notice("a", "2026-12-26T10:00:00Z"), notice("b", "2026-12-27T10:00:00Z")], now)).toBe("b");
    expect(newestPriceNotice([notice("old", "2026-10-01T10:00:00Z"), notice("job", "2026-12-27T10:00:00Z", "Booking"), notice("x", "2026-12-27T10:00:00Z", "Quote", "other")], now)).toBeNull();
  });
  it("puts the unanswered price first and leaves out ended, booked and refused ones", () => {
    expect(priceWaiting([quote("yes", "accepted"), quote("new", "offered")], now)?.id).toBe("new");
    expect(priceWaiting([quote("yes", "accepted")], now)?.id).toBe("yes");
    expect(priceWaiting([quote("ended", "offered", { offer: { goodTill: now - 1 } }), quote("booked", "accepted", { bookingId: "b" }), quote("no", "declined")], now)).toBeNull();
  });
});
