import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import * as React from "react";
const { createElement } = React;
(globalThis as unknown as { React: typeof React }).React = React;
import { DashboardView, needsYou, withCustomers } from "./DashboardView";
import { refundsOwedShort } from "../lib/refund-owed-copy";
import { failedLately } from "../lib/office-money";
vi.mock("../lib/customer-words-service", () => ({ customerWords: async () => [] }));
vi.mock("../lib/test-records-service", () => ({ getWaitingRecords: async () => [], takeOut: async () => undefined }));
vi.mock("../lib/car-list", () => ({ useCarList: () => undefined, loadCarList: async () => undefined }));

// TEST. The dashboard must not say "Nothing needs you" while refunds are owed: the owed line is an attention row.
const base = {
  today: "2026-10-24", revenueToday: 150000,
  tiles: { bookings: 3, delivered: 0, walkins: 0, staffPresent: 0 }, ready: 0, floor: { groups: [], late: 0, here: 0 },
  counts: { failedPayments: 0, unpaidDelivered: 0, pendingApprovals: 0, staleJobs: 0, expiringMemberships: 0, lowStock: 0 },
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
it('recorded ready cars remain actionable even when no payment or stale-work warning exists',()=>{const html=renderToStaticMarkup(createElement(DashboardView,{...base,ready:4}));expect(html).toContain('4 cars ready to hand over');expect(html).not.toContain('Nothing needs you');expect(html).not.toContain('overdue');});
it("says how the day stands in one line, and names the one garage quote", () => {
  const html = renderToStaticMarkup(createElement(DashboardView, { ...base, garageQuote: "Maruti Baleno, ₹6,400", floor: { groups: [], late: 1, here: 4 }, tiles: { ...base.tiles, delivered: 3 }, counts: { ...base.counts, garagePrices: 1 } }));
  expect(html).toContain("<h1>1 car late</h1>");
  expect(html).toContain("Maruti Baleno, ₹6,400");
  expect(html.match(/handed over/g)?.length).toBe(1);
});
const sum = (extra: object, more: object = {}) => needsYou({ ...base, ...more, counts: { ...base.counts, ...extra } }).map((g) => [g.name, ...g.needs.map((x) => x.title)]);
it("sorts what to do by the part of the studio, urgent first inside each, and leaves empty parts out", () => {
  expect(sum({ lowStock: 2, failedPayments: 1, paymentsToConfirm: 2, staffRequests: 1 })).toEqual([["Money", "2 UPI payments to confirm", "1 payment did not go through"], ["Team and stock", "1 request from the team", "2 items running low"]]);
  expect(sum({ staleJobs: 1, queue: { quoteRequests: 3 } }, { ready: 1 })).toEqual([["Cars", "1 car ready to hand over", "1 car has not moved for 2 days"], ["Prices", "3 prices to send"]]);
});
it("what waits for a customer is never shown as the owner's work", () => {
  const extra = { awaitingAnswer: 1, pendingApprovals: 2, expiringMemberships: 1, queue: { quotesToBook: 1, waitingForTime: 1, clubPaymentsWaiting: 1, visitPricesUnanswered: 1 } };
  expect(sum(extra)).toEqual([]);
  expect(withCustomers({ ...base, counts: { ...base.counts, ...extra } })).toHaveLength(7);
  const html = renderToStaticMarkup(createElement(DashboardView, { ...base, counts: { ...base.counts, ...extra } }));
  expect(html).toContain("Nothing needs you"); expect(html).toContain("Waiting for customers, 7");
});
it("a failed payment counts for two days, and not once it was paid another way", () => {
  const now = Date.parse("2026-12-25T10:00:00Z"), p = (id: string, o: object) => ({ id, status: "failed", jobId: id, createdAt: "2026-12-25T08:00:00Z", ...o }) as never;
  expect(failedLately([p("a", {}), p("b", { createdAt: "2026-12-20T08:00:00Z" }), p("c", {}), p("d", { status: "completed", jobId: "c", createdAt: "2026-12-25T09:00:00Z" })], now)).toBe(1);
});
it("the refund line on Today is one short fact", () => {
  expect(refundsOwedShort(120000, 1, false)).toBe("₹1,200, 1 cancelled booking");
  expect(refundsOwedShort(0, 0, false)).toBeNull();
  expect(refundsOwedShort(120000, 2, true)).toBe("₹1,200 or more, 2 cancelled bookings");
  expect(refundsOwedShort(Number.NaN, 0, false)).toBe("Look through cancelled bookings");
});
