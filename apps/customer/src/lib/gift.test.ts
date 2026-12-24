import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { GIFT_LIVE, GIFT_STATE_LABEL, setPendingGiftCode, takePendingGiftCode } from "./gift";
import { giftShareMessage } from "@autodeck/core";
const read = (p: string) => readFileSync(`${__dirname}/../${p}`, "utf8");
describe("gift client", () => {
  it("is live (owner said go live, 19 Oct 10:00 PM; server deployed 6:35 PM)", () => expect(GIFT_LIVE).toBe(true));
  it("never sends a gift code while dark, and never computes a price", () => {
    const c = read("app/(tabs)/book/confirm.tsx");
    expect(c).toContain("GIFT_LIVE ? takePendingGiftCode(params.serviceId)");
    expect(read("lib/gift-service.ts")).not.toMatch(/amount\s*:\s*\d/);
  });
  it("Home and You open the one gifts page", () => { for (const f of ["index", "profile"]) expect(read(`app/(tabs)/${f}.tsx`)).toMatch(/\(tabs\)\/gifts/); });
  it("holds a claimed code in memory only", () => {
    setPendingGiftCode("GWABCD2345");
    expect(takePendingGiftCode()).toBe("GWABCD2345");
    expect(read("app/(tabs)/gifts.tsx")).not.toMatch(/router\.push\([^)]*code/);
  });
  it("the buy panel states the 60 days, the expiry and non-refundable before the pay button, and the price is from the server offer", () => {
    const g = read("ui/GiftBuy.tsx");
    const pay = g.indexOf("Pay ${rupees(amountPaise)}");
    expect(pay).toBeGreaterThan(-1);
    expect(g.indexOf("days from purchase · No extensions")).toBeGreaterThan(-1);
    expect(g.indexOf("<GiftRestrictions")).toBeGreaterThan(-1);
    expect(g.indexOf("days from purchase")).toBeLessThan(pay);
    expect(g.indexOf("<GiftRestrictions")).toBeLessThan(pay);
    const r = read("ui/GiftRestrictions.tsx");
    expect(r).not.toContain("After payment");
    expect(r).not.toContain("Chip");
    expect(r).toContain("Non-refundable");
    expect(r).toContain("No cash exchange");
    expect(r).toContain("Non-transferable");
    const screen = read("app/(tabs)/gifts.tsx");
    expect(screen).toContain("amountPaise={offer.amountPaise}");
    expect(screen).not.toMatch(/cancelMyGift|Tap an unused gift to cancel/);
  });
  it("the card and redeem screen show the validity line", () => {
    expect(read("ui/GiftCard.tsx")).toContain("Use by ${");
    expect(read("ui/GiftCard.tsx")).toContain('"days"} left');
    expect(read("ui/GiftCard.tsx")).toContain("Expired");
    expect(read("ui/GiftCard.tsx")).toContain("<GiftRestrictions");
    expect(read("app/(tabs)/gifts.tsx")).toContain("giftValidityLine(claimed.expiresAt, now)");
  });
  it("the share message carries the 60-day validity", () => {
    expect(giftShareMessage({ buyerFirstName: null, code: "GWABCD2345", expiresAt: "2026-12-19T10:00:00Z", studioName: "AutoDeck" })).toMatch(/60 days from purchase/);
  });
  it("a gift reminder opens the gifts screen", () => expect(read("app/(tabs)/notifications/index.tsx")).toContain('n.entityType === "Gift"'));
  it("every state has a plain label", () => expect(Object.keys(GIFT_STATE_LABEL).sort()).toEqual(["expired", "pending", "redeemed", "refunded", "unused", "void"]));
  it("the share text has the studio name and first name only", () => {
    const m = giftShareMessage({ buyerFirstName: "Asha", code: "GWABCD2345", expiresAt: "2027-10-16T10:00:00Z", studioName: "AutoDeck" });
    expect(m).toMatch(/Asha/); expect(m).toMatch(/AutoDeck/);
  });
});

it("a claimed code applies only to its purchased service",()=>{setPendingGiftCode("GWABCD2345","glass");expect(takePendingGiftCode("wash")).toBeNull();expect(takePendingGiftCode("glass")).toBe("GWABCD2345");setPendingGiftCode(null);});
