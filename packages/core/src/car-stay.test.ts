import { describe, expect, it } from "vitest";
import { carStay, goesHomeOn, isOutside, stayDays } from "./car-stay.js";
import { carStep, todayCar, todayOrder } from "./car-step.js";
import { hasReleasedBay, jobHoldsBay } from "./constants.js";
import { customerTimingLine, visitTiming } from "./visit-timing.js";
import type { ServiceJob } from "./types/job.js";

const week = ([0, 1, 2, 3, 4, 5, 6] as const).map((dayOfWeek) => ({ dayOfWeek, open: "09:00", close: "19:00", closed: dayOfWeek === 0 }));
const studio = { operatingHours: week, holidays: ["2026-12-25"] };
const svc = (category: string, family?: string) => ({ name: "x", description: "", category, ...(family ? { customerMenu: { home: "studio", family } } : {}) }) as never;
const out = { bayReleasedAt: "2026-12-21T11:30:00.000Z", bayReleasedBy: "staff" };
const job = (p: Partial<ServiceJob>): ServiceJob => ({ id: "j", bayId: "b", status: "IN_PROGRESS", statusHistory: [], scheduledAt: "2026-12-21T03:30:00.000Z", scheduledDate: "2026-12-21", estimatedEndAt: "2026-12-21T11:30:00.000Z", estimatedEndDate: "2026-12-21", createdAt: "2026-12-21T03:30:00.000Z", stay: { days: 2, until: "2026-12-23" }, ...p }) as ServiceJob;

describe("how long the car stays", () => {
  it("is 2 days for film and ceramic, and nothing for a wash", () => {
    expect(stayDays([svc("ppf")])).toBe(2);
    expect(stayDays([svc("washing"), svc("ceramic")])).toBe(2);
    expect(stayDays([svc("washing")])).toBe(0);
  });
  it("goes home 2 days after it came in", () => expect(carStay(2, "2026-12-21", "2026-12-21", studio)).toEqual({ days: 2, until: "2026-12-23" }));
  it("skips closed days and holidays", () => {
    expect(carStay(2, "2026-12-23", "2026-12-23", studio)?.until).toBe("2026-12-26");
    expect(carStay(2, "2026-12-18", "2026-12-18", studio)?.until).toBe("2026-12-21");
  });
  it("always dries a night after the last work", () => expect(carStay(2, "2026-12-21", "2026-12-23", studio)?.until).toBe("2026-12-24"));
  it("has no stay for same-day work, and never loops on a studio with no open day", () => {
    expect(carStay(0, "2026-12-21", "2026-12-21", studio)).toBeNull();
    expect(carStay(2, "2026-12-21", "2026-12-21", { operatingHours: [], holidays: [] })?.until).toBe("2026-12-23");
  });
  it("falls back to the end of the work for older bookings", () => expect(goesHomeOn({ estimatedEndDate: "2026-12-21" })).toBe("2026-12-21"));
});

describe("drying outside", () => {
  const drying = job(out);
  it("frees the bay while the job stays open", () => {
    expect([isOutside(drying), hasReleasedBay(drying), jobHoldsBay(drying)]).toEqual([true, true, false]);
    expect([isOutside(job({})), jobHoldsBay(job({}))]).toEqual([false, true]);
    expect(isOutside(job({ ...out, status: "READY_FOR_DELIVERY" }))).toBe(false);
  });
  it("is never late before its day, asks for the final check on it, and is late after", () => {
    const at = (iso: string) => visitTiming(drying, Date.parse(iso));
    expect(at("2026-12-22T06:00:00Z")).toMatchObject({ phase: "drying", label: "Goes home Wed 23 Dec", needsAttention: false });
    expect(at("2026-12-23T06:00:00Z")).toMatchObject({ phase: "drying", label: "Goes home today", needsAttention: true });
    expect(at("2026-12-24T06:00:00Z")).toMatchObject({ phase: "overrun", label: "Should have gone home Wed 23 Dec", needsAttention: true });
    expect(customerTimingLine(at("2026-12-22T06:00:00Z"))).toBe("Drying. Goes home Wed 23 Dec");
  });
  it("waits below cars that need work, and moves up on its day", () => {
    const start = job({ id: "s", status: "VEHICLE_RECEIVED", estimatedEndAt: "2026-12-30T11:30:00.000Z" });
    const order = (iso: string) => { const n = Date.parse(iso); return todayOrder([drying, start].map((j) => todayCar(j, undefined, n))).now?.job.id; };
    expect(carStep(drying)).toBe("dry");
    expect(order("2026-12-22T06:00:00Z")).toBe("s");
    expect(order("2026-12-23T06:00:00Z")).toBe("j");
  });
});
