import { describe, expect, it } from "vitest";
import { storeOrderCounts } from "./store-orders";

describe("store order counts", () => {
  it("counts orders to pack, out for delivery and ready to collect", () => {
    const o = (status: string, fulfilment: string) => ({ status, fulfilment }) as never;
    expect(storeOrderCounts([o("placed", "deliver"), o("placed", "collect"), o("out_for_delivery", "deliver"), o("ready", "collect"), o("completed", "collect")])).toEqual({ toPack: 2, out: 1, toCollect: 1 });
  });
});
