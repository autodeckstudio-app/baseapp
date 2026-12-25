// The car did not come at the booked time (owner, 25 Dec 2026): no payment is asked for, the visit moves to later the
// same day, and at closing time it ends. What was paid is then not refunded, as the customer read before paying.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { membershipCoveredLabel, type Booking } from "@autodeck/core";
vi.mock("./firebase", () => ({ db: {}, functions: {} }));
vi.mock("firebase/functions", () => ({ httpsCallable: vi.fn() }));
import { cancelState, getRescheduleEligibility, laterTodayOnly, paidAndKept, rescheduleEntry } from "./booking-rules";
import { customerBookingState } from "./booking-service";

const booking = (o: Record<string, unknown> = {}) => ({ status: "CONFIRMED", scheduledAt: "2026-11-05T05:00:00.000Z", scheduledDate: "2026-11-05", totalAmount: 100000, paymentStatus: "unpaid", rescheduleCount: 0, ...o }) as unknown as Booking;
const at = (clock: string) => vi.setSystemTime(new Date(`2026-11-05T${clock}:00+05:30`));
const source = readFileSync(join(__dirname, "../app/(tabs)/bookings/[id].tsx"), "utf8");
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); });
afterEach(() => { vi.useRealTimers(); });

describe("later the same day", () => {
  it("every service can move to later today, before and after its time, without a change left", () => {
    for (const clock of ["09:30", "12:00"]) for (const category of ["washing", "ppf", null]) {
      at(clock);
      expect(rescheduleEntry(booking({ rescheduleCount: 9 }), category)).toEqual({ mode: "today", date: "2026-11-05" });
      expect(getRescheduleEligibility(booking({ rescheduleCount: 9 }), category).eligible).toBe(true);
    }
    expect(laterTodayOnly(booking({ lines: [{}, {}] }), "washing")).toBe("2026-11-05");
  });
  it("not after closing, not for a shared visit, and the ordinary change to any day wins while it is open", () => {
    at("21:05"); expect(laterTodayOnly(booking(), "washing")).toBeNull();
    at("12:00"); expect(laterTodayOnly(booking({ visitId: "shared" }), "washing")).toBeNull();
    vi.setSystemTime(new Date("2026-11-05T00:30:00+05:30")); expect(rescheduleEntry(booking(), "washing")).toEqual({ mode: "direct" });
  });
});

describe("money after the booked time", () => {
  const paid = { noShowRule: "all", paymentStatus: "partial", advancePaidAt: "2026-11-01T05:00:00Z" };
  it("a paid visit cannot be cancelled for money back once its time has passed; before that it can", () => {
    at("10:00"); expect(cancelState(booking(paid), Date.now(), "washing").canCancel).toBe(true); expect(paidAndKept(booking(paid))).toBe(false);
    at("12:00"); expect(cancelState(booking(paid), Date.now(), "washing").canCancel).toBe(false); expect(paidAndKept(booking(paid))).toBe(true);
  });
  it("an unpaid visit can still be cancelled, and a booking paid under the earlier promise keeps it", () => {
    at("12:00"); expect(cancelState(booking(), Date.now(), "washing").canCancel).toBe(true);
    expect(paidAndKept(booking({ ...paid, noShowRule: undefined }))).toBe(false);
  });
  it("a cancel left waiting by the earlier version can be cancelled again and ends at closing time", () => {
    const old = booking({ cancelIntent: { state: "waiting", requestedAt: "2026-11-04T05:00:00Z" } });
    at("10:00"); expect(cancelState(old, Date.now(), "washing").canCancel).toBe(true);
    at("21:05"); expect(customerBookingState(old).status).toBe("CANCELLED");
  });
  it("the page offers no payment once the time has passed", () => {
    const condition = source.match(/const canPay = (.*);/)![1]!;
    const visible = new Function("booking", "timePassed", "membershipCoveredLabel", "noPaymentDue", "job", `return ${condition}`);
    const b = { totalAmount: 100, paymentStatus: "unpaid", status: "CONFIRMED" };
    expect(visible(b, false, membershipCoveredLabel, false, null)).toBe(true);
    expect(visible(b, true, membershipCoveredLabel, false, null)).toBe(false);
    expect(visible({ ...b, totalAmount: 0 }, false, membershipCoveredLabel, true, null)).toBe(false);
    expect(visible(b, false, membershipCoveredLabel, false, { visitId: "shared" })).toBe(false);
    expect(visible(b, false, membershipCoveredLabel, false, { cashReconciliationId: "held" })).toBe(false);
    expect(visible({ ...b, membershipWashUsed: true }, false, membershipCoveredLabel, true, null)).toBe(false);
    expect(source).toContain("const resumeReady=paymentIsCurrent&&!timePassed;");
    expect(source).toContain("{!noPaymentDue&&!timePassed && !awaitingLinkId");
  });
});
