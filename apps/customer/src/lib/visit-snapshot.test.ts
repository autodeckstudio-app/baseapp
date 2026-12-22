import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";

import { forgetVisits, peekVisit, rememberVisits, visitOwner } from "./visit-snapshot";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const booking = (id: string): any => ({ id, status: "CONFIRMED" });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const fromJob = (j: any): any => ({ id: j.id, status: "ACTIVE" });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const job = (id: string, bookingId: string | null, status = "IN_PROGRESS"): any => ({ id, bookingId, status });

describe("visits already on the phone (Track loads fast)", () => {
  beforeEach(() => forgetVisits());
  const me = visitOwner("t1", "c1");

  it("finds a booking and its visit left by Home or Bookings", () => {
    rememberVisits(me, { bookings: [booking("b1")] });
    rememberVisits(me, { jobs: [job("j1", "b1")] });
    const p = peekVisit(me, "b1", fromJob);
    expect(p?.booking.id).toBe("b1");
    expect(p?.job?.id).toBe("j1");
  });

  it("finds a walk-in visit by its job id", () => {
    rememberVisits(me, { jobs: [job("w1", null, "QUALITY_CHECK")] });
    const p = peekVisit(me, "w1", fromJob);
    expect(p?.booking.id).toBe("w1");
    expect(p?.job?.status).toBe("QUALITY_CHECK");
  });

  it("never shows one customer's copy to another", () => {
    rememberVisits(me, { bookings: [booking("b1")] });
    expect(peekVisit(visitOwner("t1", "c2"), "b1", fromJob)).toBeNull();
    rememberVisits(visitOwner("t1", "c2"), { bookings: [booking("b2")] });
    expect(peekVisit(me, "b1", fromJob)).toBeNull();
  });

  it("has nothing without a signed-in owner, an id, or after sign-out", () => {
    rememberVisits(null, { bookings: [booking("b1")] });
    expect(peekVisit(null, "b1", fromJob)).toBeNull();
    rememberVisits(me, { bookings: [booking("b1")] });
    expect(peekVisit(me, undefined, fromJob)).toBeNull();
    forgetVisits();
    expect(peekVisit(me, "b1", fromJob)).toBeNull();
    expect(visitOwner(null, "c1")).toBeNull();
  });

  it("keeps the newest copy", () => {
    rememberVisits(me, { bookings: [booking("b1")], jobs: [job("j1", "b1", "VEHICLE_RECEIVED")] });
    rememberVisits(me, { jobs: [job("j1", "b1", "READY_FOR_DELIVERY")] });
    expect(peekVisit(me, "b1", fromJob)?.job?.status).toBe("READY_FOR_DELIVERY");
  });
});

describe("Track wiring", () => {
  const src = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
  it("Home and Bookings leave a copy, and the visit page opens from it", () => {
    expect(src("../hooks/useCustomerHome.ts")).toMatch(/rememberVisits\(visitOwner\(tenantId,uid\),\{jobs:v\}\)/);
    expect(src("../hooks/useCustomerHome.ts")).toMatch(/rememberVisits\(visitOwner\(tenantId,uid\),\{bookings:v\}\)/);
    expect(src("../app/(tabs)/bookings/index.tsx")).toContain("rememberVisits(");
    const visit = src("../app/(tabs)/bookings/[id].tsx");
    expect(visit).toContain("peekVisit(visitKey,id,bookingFromJob)");
    expect(visit).toMatch(/return peek \? <QuickTrack/);
    expect(src("./auth-service.ts")).toContain("forgetVisits();");
  });
});
