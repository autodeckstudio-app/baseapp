import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import * as React from "react";
const { createElement } = React;
(globalThis as unknown as { React: typeof React }).React = React;
import { DashboardView, needsYou } from "./DashboardView";
vi.mock("../lib/car-list", () => ({ useCarList: () => undefined, loadCarList: async () => undefined }));

// TEST. The dashboard must not say "Nothing needs you" while refunds are owed: the owed line is an attention row.
const base = {
  today: "2026-10-24", revenueToday: 150000,
  tiles: { bookings: 3, delivered: 0, walkins: 0, staffPresent: 0 }, ready: 0, floor: { groups: [], late: 0, here: 0 },
  counts: { failedPayments: 0, unpaidDelivered: 0, pendingApprovals: 0, staleJobs: 0, pendingPayments: 0, expiringMemberships: 0, lowStock: 0, pendingPapers: 0 },
};
describe("dashboard owed", () => {
  it("owed text present: shown in Needs you, no Nothing needs you, not netted into Taken today", () => {
    const html = renderToStaticMarkup(createElement(DashboardView, { ...base, refundsOwedText: "Refunds owed to customers: ₹1,450 across 2 bookings, not yet returned." }));
    expect(html).toContain("Refunds owed to customers: ₹1,450");
    expect(html).not.toContain("Nothing needs you");
    expect(html).toContain("₹1,500");
  });
  it("no owed: Nothing needs you stays", () => {
    const html = renderToStaticMarkup(createElement(DashboardView, { ...base, refundsOwedText: null }));
    expect(html).toContain("Nothing needs you"); expect(html).not.toContain("Refunds owed");
  });
  it("incomplete owed text also qualifies the page (truncated, zero total)", () => {
    const html = renderToStaticMarkup(createElement(DashboardView, { ...base, refundsOwedText: "Refunds owed to customers: ₹0 across 0 bookings. may be incomplete." }));
    expect(html).toContain("may be incomplete"); expect(html).not.toContain("Nothing needs you");
  });
});
it('recorded ready cars remain actionable even when no payment or stale-work warning exists',()=>{const html=renderToStaticMarkup(createElement(DashboardView,{...base,ready:4}));expect(html).toContain('4 cars are ready for pickup');expect(html).not.toContain('Nothing needs you');expect(html).not.toContain('overdue');});
it("says how the day stands in one line, and names the one garage quote", () => {
  const html = renderToStaticMarkup(createElement(DashboardView, { ...base, garageQuote: "Maruti Baleno, ₹6,400", floor: { groups: [], late: 1, here: 4 }, tiles: { ...base.tiles, delivered: 3 }, counts: { ...base.counts, garagePrices: 1 } }));
  expect(html).toContain("<h1>1 car late</h1>");
  expect(html).toContain("Maruti Baleno, ₹6,400");
  expect(html.match(/handed over/g)?.length).toBe(1);
});
it("lists urgent things first", () => {
  const needs = needsYou({ ...base, counts: { ...base.counts, lowStock: 2, failedPayments: 1 } });
  expect(needs.map((x) => x.title)).toEqual(["Payment failed", "Low stock"]);
});
