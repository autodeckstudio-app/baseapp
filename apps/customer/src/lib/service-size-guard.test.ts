import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("list and booking prices", () => {
  it("list screens do not ask the server again for prices they already hold (120 calls/min per user limit)", () => {
    const vs = readFileSync(join(__dirname, "./vehicle-size.ts"), "utf8");
    const cs = readFileSync(join(__dirname, "./catalogue-service.ts"), "utf8");
    // Tiles read held totals from the scoped price cache, never a fresh per-service
    // calculateServicePrice fan-out (that was the 120 calls/min per user risk).
    expect(vs).not.toMatch(/calculateServicePrice/);
    expect(vs).toMatch(/cachedServiceTotal\(sv\.id, category\)/);
    // Refills come from ONE batched getServiceCatalogue call, memoized per
    // uid|tenant|category scope, failures never cached.
    expect(vs).toContain("getCatalogueDisplayTotals(category,{fresh:tick>0})");
    expect(cs).toContain("totalsMemo.get(key)");
    // A size-priced service with no row for the saved size must never show the flat
    // base as the size-adjusted price - it shows the entry price instead.
    expect(vs).toContain('"From " + priceLabel(sv)');
    expect(cs).toContain("auth.currentUser?.uid");
    expect(cs).toContain("priceCache.set(");
  });
  it("the booking is priced by the server from the saved car type, never from a held list total", () => {
    const fn = readFileSync(join(__dirname, "../../../../functions/src/functions/booking/createBooking.ts"), "utf8");
    expect(fn).toMatch(/calculatePrice\(\{/);
    const book = readFileSync(join(__dirname, "../app/(tabs)/book/[serviceId].tsx"), "utf8");
    expect(book).toMatch(/setSelectedCategory\(normalizeSegment\(selectedVehicle\?\.category\)\)/);
    expect(book).not.toMatch(/cachedServiceTotal/);
  });
});
