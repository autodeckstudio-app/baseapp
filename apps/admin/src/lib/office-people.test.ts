import { describe, expect, it } from "vitest";
import { inFilter, lastVisitLabel, peopleOf } from "./office-people";

const now = new Date("2026-12-24T08:00:00Z");
const customer = (id: string, more = {}) => ({ id, name: id, phone: "+919800000000", authUid: "u", createdAt: "2026-12-01T00:00:00Z", ...more });
const job = (customerId: string, status: string, more = {}) => ({ customerId, status, paymentStatus: "paid", totalAmount: 100000, createdAt: "2026-12-14T06:00:00Z", scheduledDate: "2026-12-14", ...more });
const make = (jobs: unknown[] | undefined, unread = {}) => peopleOf({
  customers: ["old", "owes", "wrote", "here", "next"].map((x) => customer(x)) as never,
  vehicles: [{ ownerId: "owes", make: "Kia", model: "Seltos" }, { ownerId: "owes", make: "Tata", model: "Nexon" }] as never,
  jobs: jobs as never, memberships: [{ customerId: "old", tier: "gold", status: "active" }, { customerId: "next", tier: "gold", status: "expired" }], unread,
}, now);

describe("Office People", () => {
  it("puts who needs something first, and one word says why", () => {
    const rows = make([job("old", "DELIVERED"), job("owes", "DELIVERED", { paymentStatus: "unpaid" }), job("wrote", "DELIVERED"), job("here", "IN_PROGRESS"), job("next", "PENDING_VEHICLE", { scheduledDate: "2026-12-26" })], { wrote: 2 });
    expect(rows.map((r) => [r.id, r.end])).toEqual([["owes", "₹1,000 due"], ["wrote", "Wrote to us"], ["here", "In the studio"], ["next", "Coming 26 Dec"], ["old", "14 Dec"]]);
    expect(rows[0]!.carLine).toBe("Kia Seltos and 1 more");
    expect(rows.filter((r) => inFilter(r, "club")).map((r) => r.id)).toEqual(["old"]);
    expect(rows.filter((r) => inFilter(r, "owes")).map((r) => r.id)).toEqual(["owes"]);
    expect(rows.filter((r) => inFilter(r, "wrote")).map((r) => r.id)).toEqual(["wrote"]);
  });
  it("says nothing about visits it could not load", () => {
    expect(make(undefined).every((r) => r.end === "")).toBe(true);
    expect(make([]).every((r) => r.end === "New")).toBe(true);
  });
});

describe("last visit", () => {
  it("says Today, Yesterday, or the date, in the studio's own day", () => {
    expect(lastVisitLabel("2026-12-24T03:00:00Z", now)).toBe("Today");
    expect(lastVisitLabel("2026-12-23T10:00:00Z", now)).toBe("Yesterday");
    expect(lastVisitLabel("2025-11-30T10:00:00Z", now)).toBe("30 Nov 2025");
    expect(lastVisitLabel("2026-12-23T19:00:00Z", now)).toBe("Today"); // 12:30 am on the 24th in Ahmedabad
  });
});
