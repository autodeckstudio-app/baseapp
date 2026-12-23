import { describe, expect, it, vi } from "vitest";
vi.mock("./firebase", () => ({ functions: {} }));
import { counterErrorText, counterQueue, type CounterOrder } from "./store-counter";

const order = (over: Partial<CounterOrder>): CounterOrder => ({
  id: "o1", number: "AD-S-1001", lines: [], totalPaise: 49900, fulfilment: "collect", address: null, fittingDay: null, note: null, giftNote: null, fittingJobId: null, customerId: "c1",
  status: "placed", paid: false, collectionCode: "4821", createdAt: "2026-12-16T05:00:00.000Z", customerName: "Priya Shah", customerPhone: "+91 98250 11223", ...over,
});

describe("counterQueue", () => {
  const list = [
    order({ id: "a", createdAt: "2026-12-16T07:00:00.000Z", number: "AD-S-1002", collectionCode: "1111", customerName: "Arjun Mehta", customerPhone: "+91 90000 00000" }),
    order({ id: "b" }),
    order({ id: "c", status: "completed" }),
    order({ id: "d", status: "cancelled" }),
  ];
  it("shows open orders only, oldest first", () => {
    expect(counterQueue(list, "").map((o) => o.id)).toEqual(["b", "a"]);
  });
  it("finds an order by the code the customer shows, the order number, a name or a phone", () => {
    expect(counterQueue(list, "4821").map((o) => o.id)).toEqual(["b"]);
    expect(counterQueue(list, "ad-s-1002").map((o) => o.id)).toEqual(["a"]);
    expect(counterQueue(list, "arjun").map((o) => o.id)).toEqual(["a"]);
    expect(counterQueue(list, "11223").map((o) => o.id)).toEqual(["b"]);
    expect(counterQueue(list, "12").map((o) => o.id)).toEqual([]);
  });
});

describe("counterErrorText", () => {
  it("passes on the server's plain reason and hides anything else", () => {
    expect(counterErrorText(new Error("Take the payment first, then mark it done."))).toBe("Take the payment first, then mark it done.");
    expect(counterErrorText(new Error("internal"))).toBe("That did not go through. Refresh and try again.");
  });
});
