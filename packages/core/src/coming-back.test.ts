import { expect, it } from "vitest";
import { comingBack } from "./coming-back.js";

const v = (customerId: string, day: string, over: object = {}) => ({ customerId, status: "DELIVERED" as const, createdAt: `${day}T06:00:00Z`, sealedAt: `${day}T08:00:00Z`, ...over });

it("counts people, not cars, and who came again in time", () => {
  const r = comingBack([
    v("a", "2026-10-01"), v("a", "2026-10-01"), v("a", "2026-10-25", { membershipWashUsed: true }), // back in 24 days
    v("b", "2026-10-05"), v("b", "2026-11-20"), // 46 days
    v("c", "2026-10-31"), // not back
    v("d", "2026-11-02"), v("d", "2026-11-09"), // first seen after the month
    { ...v("e", "2026-10-03"), status: "CANCELLED" as const },
    v("a", "2026-09-30"),
  ], "2026-10", new Date("2027-01-15T06:00:00Z"));
  expect(r.people).toBe(3);
  expect(r.within).toEqual([{ days: 30, people: 1, open: false }, { days: 60, people: 2, open: false }, { days: 90, people: 2, open: true }]);
  expect(r.clubWashes).toBe(1);
  expect(r.weekdays.reduce((s, n) => s + n)).toBe(5);
  expect(r.weekdays[4]).toBe(2); // Thursday 1 October
});

it("uses the real day of a visit typed in later, and an empty month is all zero", () => {
  expect(comingBack([v("a", "2026-10-20", { pastService: { serviceDate: "2026-09-10", enteredAt: "", enteredBy: "", note: null } })], "2026-10", Date.now()).people).toBe(0);
  expect(comingBack([], "2026-10", Date.now())).toMatchObject({ people: 0, clubWashes: 0 });
});
