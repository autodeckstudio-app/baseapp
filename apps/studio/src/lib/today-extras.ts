// Words for the "After this" rows that are not a car on the floor.
import type { CarPaint } from "@autodeck/core";
import type { CarFace } from "./job-people";
import { clock } from "./coming-in";
import type { CounterOrder } from "./store-counter";

export interface ExtraRow { key: string; paint?: CarPaint; title: string; sub: string; end: string; to: string }

type PickupLike = { id: string; kind: string; status: string; pickupCompletedAt?: string | null; agreedPickupAt?: string | null; agreedDropAt?: string | null };

export function pickupRow(r: PickupLike, car: CarFace): ExtraRow {
  const dropping = r.kind === "drop" || (r.kind === "both" && !!r.pickupCompletedAt);
  const at = dropping ? r.agreedDropAt : r.agreedPickupAt;
  const time = at ? clock(at) : "";
  return {
    key: `pickup:${r.id}`, paint: car.paint, title: car.name,
    sub: time ? `${dropping ? "Drop back" : "Pick up"} at ${time}` : `${dropping ? "Drop back" : "Pick up"}, no time yet`, end: r.status === "REQUESTED" ? "Answer" : "Open", to: "/(tabs)/pickups",
  };
}

/** One row for the counter, however many orders wait. */
export function storeRow(open: CounterOrder[]): ExtraRow | null {
  const [first] = open;
  if (!first) return null;
  const ready = open.filter((o) => o.status === "ready").length;
  return open.length === 1
    ? { key: "store", title: `Store order${first.customerName ? `, ${first.customerName.split(/\s+/)[0]}` : ""}`, sub: first.lines.map((l) => l.name).join(", "), end: ready ? "Give" : "Pack", to: "/(tabs)/store-orders" }
    : { key: "store", title: "Store orders", sub: `${open.length - ready} to pack, ${ready} to give`, end: "Open", to: "/(tabs)/store-orders" };
}
