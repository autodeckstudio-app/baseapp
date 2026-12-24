import { describe, expect, it } from "vitest";
import type { ServiceJob } from "./types/job.js";
import { visitCars, visitReadyAt } from "./visit-car.js";

const job = (id: string, status: string, over: object = {}) => ({ id, status, visitId: "v1", vehicleId: "car", bayId: "", totalAmount: 1000, paymentStatus: "unpaid", estimatedEndAt: "2026-12-24T08:00:00Z", lines: [{ serviceId: id, name: id }], ...over }) as unknown as ServiceJob;

const one = (jobs: ServiceJob[]) => { const [car] = visitCars(jobs); if (!car) throw new Error("no car"); return car; };

describe("one car, several services", () => {
  it("is one row with every service and the whole amount", () => {
    const [car, ...rest] = visitCars([job("wash", "STANDBY"), job("tint", "STANDBY", { totalAmount: 5000 }), job("ppf", "STANDBY")]);
    expect(rest).toEqual([]);
    expect([car?.lines?.map((l) => l.name), car?.totalAmount, car?.parts.length]).toEqual([["wash", "tint", "ppf"], 7000, 3]);
  });
  it("says what the car is doing now, and is ready only when every service is", () => {
    const now = (...s: string[]) => one(s.map((x, i) => job(`j${i}`, x))).status;
    expect(now("READY_FOR_DELIVERY", "IN_PROGRESS", "STANDBY")).toBe("IN_PROGRESS");
    expect(now("READY_FOR_DELIVERY", "STANDBY")).toBe("STANDBY");
    expect(now("READY_FOR_DELIVERY", "READY_FOR_DELIVERY")).toBe("READY_FOR_DELIVERY");
    expect(now("DELIVERED", "READY_FOR_DELIVERY")).toBe("READY_FOR_DELIVERY");
    expect(now("CANCELLED", "DELIVERED")).toBe("DELIVERED");
  });
  it("leaves a cancelled service out of the work, the amount and the ready time", () => {
    const car = one([job("wash", "IN_PROGRESS"), job("ppf", "CANCELLED", { totalAmount: 90000, estimatedEndAt: "2026-12-26T08:00:00Z" })]);
    expect([car.totalAmount, car.lines?.length, visitReadyAt(car)]).toEqual([1000, 1, "2026-12-24T08:00:00Z"]);
    expect(one([job("a", "CANCELLED"), job("b", "CANCELLED")]).status).toBe("CANCELLED");
  });
  it("is paid only when every service that costs money is paid", () => {
    const pay = (...s: [string, number][]) => one(s.map(([paymentStatus, totalAmount], i) => job(`j${i}`, "DELIVERED", { paymentStatus, totalAmount }))).paymentStatus;
    expect(pay(["paid", 100], ["unpaid", 100])).toBe("partial");
    expect(pay(["paid", 100], ["paid", 100])).toBe("paid");
    expect(pay(["paid", 100], ["unpaid", 0])).toBe("paid");
  });
  it("stands in the bay any unfinished service has", () => {
    expect(one([job("a", "READY_FOR_DELIVERY", { bayId: "w1" }), job("b", "STANDBY")]).bayId).toBe("w1");
  });
  it("never joins two visits of the same car, or cars without a shared visit", () => {
    expect(visitCars([job("a", "STANDBY"), job("b", "STANDBY", { visitId: "v2" }), job("c", "STANDBY", { visitId: undefined }), job("d", "STANDBY", { visitId: undefined })])).toHaveLength(4);
  });
});
