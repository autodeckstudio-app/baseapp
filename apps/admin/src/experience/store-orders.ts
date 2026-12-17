// Counts for the three boxes on Store orders.
import type { AdminStoreOrder } from "../lib/store-service";

export function storeOrderCounts(orders: Pick<AdminStoreOrder, "status" | "fulfilment">[]) {
  return {
    toPack: orders.filter((o) => o.status === "placed").length,
    out: orders.filter((o) => o.status === "out_for_delivery").length,
    toCollect: orders.filter((o) => o.status === "ready" && o.fulfilment === "collect").length,
  };
}
