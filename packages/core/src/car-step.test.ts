import { describe, expect, it } from "vitest";
import type { ServiceJob } from "./types/job.js";
import { carStep, todayCar, todayOrder } from "./car-step.js";

const now = Date.parse("2026-12-24T06:00:00Z");
const job = (id: string, status: string, over: object = {}) => ({ id, status, scheduledAt: "2026-12-24T04:30:00Z", estimatedEndAt: "2026-12-24T06:40:00Z", createdAt: "2026-12-24T04:00:00Z", statusHistory: [], ...over }) as unknown as ServiceJob;

describe("Today, one car at a time", () => {
  it("a price that is not agreed comes before any bay or work", () => {
    expect(carStep(job("a", "STANDBY"), "requested")).toBe("price");
    expect(carStep(job("a", "VEHICLE_RECEIVED"), "quoted")).toBe("ok");
    expect(carStep(job("a", "STANDBY"), "approved")).toBe("bay");
    expect(carStep(job("a", "READY_FOR_DELIVERY"), "quoted")).toBe("give");
  });
  it("a car here for a free check shows who has its price, not what the booking still says", () => {
    const step = (priceStage: string | null) => carStep(job("a", "STANDBY", { priceStage }), "requested");
    expect([null, "office", "customer", "over"].map(step)).toEqual(["price", "office", "ok", "leave"]);
    expect(carStep(job("a", "CANCELLED", { priceStage: "over" }), "requested")).toBe("done");
  });
  it("shows late cars first, then the car closest to going home", () => {
    const cars = [job("work", "IN_PROGRESS"), job("give", "READY_FOR_DELIVERY"), job("late", "IN_PROGRESS", { estimatedEndAt: "2026-12-24T05:40:00Z" }), job("bay", "STANDBY"), job("gone", "DELIVERED")].map((j) => todayCar(j, undefined, now));
    const { now: first, next } = todayOrder(cars);
    expect(first?.job.id).toBe("late");
    expect(first?.note).toBe("20 min late");
    expect(next.map((c) => c.job.id)).toEqual(["give", "work", "bay"]);
  });
  it("a car still to come is never in the list below, but is shown when nothing else is here", () => {
    const come = todayCar(job("come", "PENDING_VEHICLE"), undefined, now);
    expect(todayOrder([come]).now?.job.id).toBe("come");
    expect(todayOrder([come, todayCar(job("w", "IN_PROGRESS"), undefined, now)]).next).toEqual([]);
    expect(come.note).toBe("10:00");
  });
  it("a car is due at its end time, and late only from the first full minute", () => {
    const at = (iso: string) => { const t = todayCar(job("w", "IN_PROGRESS", { estimatedEndAt: iso }), undefined, now); return [t.note, t.late]; };
    expect(at("2026-12-24T06:00:20Z")).toEqual(["Due now", false]);
    expect(at("2026-12-24T05:59:40Z")).toEqual(["Due now", false]);
    expect(at("2026-12-24T05:59:00Z")).toEqual(["1 min late", true]);
  });
  it("a car waiting on its price is never called late", () => {
    expect(todayCar(job("q", "VEHICLE_RECEIVED", { estimatedEndAt: "2026-12-24T05:00:00Z" }), "quoted", now).late).toBe(false);
  });
  it("the bar only moves forward along the visit", () => {
    const at = ["PENDING_VEHICLE", "STANDBY", "VEHICLE_RECEIVED", "IN_PROGRESS", "QUALITY_CHECK", "READY_FOR_DELIVERY", "DELIVERED"].map((s) => todayCar(job("x", s), undefined, now).progress);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(at.every((p) => p > 0 && p <= 1)).toBe(true);
  });
});
