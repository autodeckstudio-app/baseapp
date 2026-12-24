import { describe, expect, it } from "vitest";
import { pickupRow, storeRow } from "./today-extras";
import type { CounterOrder } from "./store-counter";

const car = { name: "Hyundai i20", model: "i20", plate: "GJ 01 AB 1234", look: "swift-red" as const };
const order = (over: object) => ({ id: "o", customerName: "Aarav Patel", lines: [{ name: "Shine spray" }], status: "placed", ...over }) as unknown as CounterOrder;

describe("the other rows on Today", () => {
  it("says which way the car goes and when", () => {
    expect(pickupRow({ id: "1", kind: "both", status: "CONFIRMED", agreedPickupAt: "2026-12-24T06:30:00Z" }, car)).toMatchObject({ title: "Hyundai i20", sub: "Pick up at 12:00", end: "Open" });
    expect(pickupRow({ id: "1", kind: "both", status: "CONFIRMED", pickupCompletedAt: "x", agreedDropAt: "2026-12-24T11:30:00Z" }, car).sub).toBe("Drop back at 5:00");
    expect(pickupRow({ id: "1", kind: "pickup", status: "REQUESTED" }, { ...car, plate: "" })).toMatchObject({ sub: "Pick up, no time yet", end: "Answer" });
  });
  it("keeps the counter to one row", () => {
    expect(storeRow([])).toBeNull();
    expect(storeRow([order({})])).toMatchObject({ title: "Store order, Aarav", end: "Pack" });
    expect(storeRow([order({}), order({ status: "ready" })])).toMatchObject({ title: "Store orders", sub: "1 to pack, 1 to give" });
  });
});
