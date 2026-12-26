import { describe, expect, it } from "vitest";
import { nextCarWaits } from "./next-car.js";

const at = (h: number, m = 0) => new Date(Date.UTC(2026, 11, 28, h, m)).toISOString();
const job = (id: string, status: string, from: string, to: string, extra: object = {}) => ({ id, bayId: "w1", status, scheduledAt: from, estimatedEndAt: to, bookingId: id, ...extra }) as never as Parameters<typeof nextCarWaits>[0][number];

describe("the next car of a bay", () => {
  const next = job("n", "PENDING_VEHICLE", at(8), at(9));
  it("waits when the work inside is planned past its time, or is already late", () => {
    expect(nextCarWaits([job("a", "IN_PROGRESS", at(6), at(8, 30)), next], "w1", Date.parse(at(7)))?.id).toBe("n");
    expect(nextCarWaits([job("a", "IN_PROGRESS", at(6), at(7, 45)), next], "w1", Date.parse(at(8, 5)))?.id).toBe("n");
  });
  it("does not wait when the bay is free in time, already released, empty, or the booking is another day's", () => {
    const now = Date.parse(at(7));
    expect(nextCarWaits([job("a", "IN_PROGRESS", at(6), at(7, 45)), next], "w1", now)).toBeNull();
    expect(nextCarWaits([job("a", "IN_PROGRESS", at(6), at(9), { bayReleasedAt: at(6, 30), bayReleasedBy: "u" }), next], "w1", now)).toBeNull();
    expect(nextCarWaits([next], "w1", now)).toBeNull();
    expect(nextCarWaits([job("a", "IN_PROGRESS", at(6), at(9)), { ...next, waitingSince: at(6) }], "w1", now)).toBeNull();
    expect(nextCarWaits([job("a", "IN_PROGRESS", at(6), at(9)), next], "", now)).toBeNull();
  });
  it("a ready car only has to be moved by the next car's time", () => {
    const ready = job("a", "READY_FOR_DELIVERY", at(5), at(9));
    expect(nextCarWaits([ready, next], "w1", Date.parse(at(7)))).toBeNull();
    expect(nextCarWaits([ready, next], "w1", Date.parse(at(8, 1)))?.id).toBe("n");
  });
});
