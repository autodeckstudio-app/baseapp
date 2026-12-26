"use client";

// Orders: what to buy and from whom, what is on its way, what is here, the shelf and the vendors. Each opens in the side panel.
import type { ReactNode } from "react";
import { BOOKING_RULES, levelOfService, orderIsLate, runningLow, waitEndsAt, type Service } from "@autodeck/core";
import { formatDate } from "../lib/format";
import type { DeskOrder, OrdersDesk } from "../lib/orders-service";
import { Chips } from "./floor-view";
import { Note, Row, Rows, Sec } from "./office-kit";
import { brandOf, freeWords, linesOf, productName, shelfGroups, stockWords, toBuy, vendorWords, type OrderLine, type ProductService } from "./order-desk";

export type OrdersShow = "buy" | "way" | "here" | "stock" | "vendors";
export const ORDERS_SHOW: readonly (readonly [OrdersShow, string])[] = [["buy", "To order"], ["way", "On the way"], ["here", "Here"], ["stock", "Stock"], ["vendors", "Vendors"]];
export type OrdersOpen = { kind: "order" | "product" | "vendor"; id: string } | { kind: "new-vendor" };
export const carLine = (o: DeskOrder): string => [o.car, o.customerName].filter(Boolean).join(", ");
/** The last day to pick a time, once everything is here. */
export const pickBy = (o: DeskOrder): string | null => { const here = o.order.items.map((i) => i.hereAt ?? "").sort().at(-1); return here ? formatDate(new Date(waitEndsAt(Date.parse(here), BOOKING_RULES)).toISOString()) : null; };

export function OrdersView(p: { show: OrdersShow; onShow: (s: OrdersShow) => void; desk: OrdersDesk | null; services: ProductService[]; error: string | null; onOpen: (o: OrdersOpen) => void; nowMs?: number }) {
  const { desk, services } = p, now = p.nowMs ?? Date.now();
  const named = (id: string, name: string) => productName(name, brandOf(services.find((s) => s.id === id)));
  const order = (l: OrderLine, end: string, tone: "go" | "act" | "late" | "ok", sub = "") => <Row key={`${l.order.bookingId}:${l.item.serviceId}`} onPress={() => p.onOpen({ kind: "order", id: l.order.bookingId })} title={named(l.item.serviceId, l.item.name)} sub={[carLine(l.order), sub].filter(Boolean).join(", ")} end={end} tone={tone} />;
  const product = (id: string, title: string, sub: string, end: string, tone: "go" | "act" | "late" | "plain") => <Row key={id} onPress={() => p.onOpen({ kind: "product", id })} title={title} sub={sub} end={end} tone={tone} />;
  const none = (title: string, text = "") => <Note title={title}>{text}</Note>;
  const parts: Record<OrdersShow, (d: OrdersDesk) => ReactNode> = {
    buy: (d) => {
      const away = linesOf(d.orders, "unavailable"), late = linesOf(d.orders, "ordered").filter((l) => orderIsLate(l.item, now)), groups = toBuy(d, services);
      return groups.length || away.length || late.length ? <>
        {groups.map((g) => {
          const items = [...g.orders.map((l) => named(l.item.serviceId, l.item.name)), ...g.low.map((s) => named(s.id, s.name))];
          return (
            <Sec key={g.vendor?.id ?? "none"} title={g.vendor?.name ?? "No vendor set"} end={g.vendor?.phone ? <a className="of-link" href={`https://wa.me/${g.vendor.phone.replace(/\D/g, "")}?text=${encodeURIComponent(vendorWords(items))}`} target="_blank" rel="noreferrer">{items.length > 1 ? `WhatsApp all ${items.length}` : "WhatsApp"}</a> : null}>
              <Rows>{g.orders.map((l) => order(l, "Order", "go"))}{g.low.map((s) => product(s.id, named(s.id, s.name), `For the shelf, ${freeWords(s).toLowerCase()}`, "Restock", "act"))}</Rows>
            </Sec>
          );
        })}
        {late.length ? <Sec title="Late"><Rows>{late.map((l) => order(l, "Open", "late", `was expected ${formatDate(l.item.expectedDate)}`))}</Rows></Sec> : null}
        {away.length ? <Sec title="Not available"><Rows>{away.map((l) => order(l, "Open", "late", "customer to choose"))}</Rows></Sec> : null}
      </> : none("Nothing to order", "Paid orders and low stock show up here.");
    },
    way: (d) => {
      const cars = linesOf(d.orders, "ordered").sort((a, b) => (a.item.expectedDate ?? "9").localeCompare(b.item.expectedDate ?? "9")), shelf = d.stock.filter((s) => s.onTheWay);
      return cars.length || shelf.length ? <>
        {cars.length ? <Sec title="For a car"><Rows>{cars.map((l) => { const late = orderIsLate(l.item, now); return order(l, "Received", late ? "late" : "go", l.item.expectedDate ? `${late ? "was expected" : "expected"} ${formatDate(l.item.expectedDate)}` : "no day yet"); })}</Rows></Sec> : null}
        {shelf.length ? <Sec title="For the shelf"><Rows>{shelf.map((s) => product(s.id, named(s.id, s.name), [`For ${s.onTheWay?.cars} ${s.onTheWay?.cars === 1 ? "car" : "cars"}`, s.onTheWay?.expectedDate ? formatDate(s.onTheWay.expectedDate) : ""].filter(Boolean).join(", "), "Received", "act"))}</Rows></Sec> : null}
      </> : none("Nothing on the way");
    },
    here: (d) => {
      const rows = d.orders.filter((o) => o.order.step === "here");
      return rows.length ? <Rows>{rows.map((o) => <Row key={o.bookingId} onPress={() => p.onOpen({ kind: "order", id: o.bookingId })} title={carLine(o)} sub={[o.order.items.map((i) => named(i.serviceId, i.name)).join(", "), pickBy(o) ? `time by ${pickBy(o)}` : ""].filter(Boolean).join(", ")} end="Pick a time" />)}</Rows> : none("Nobody has to pick a time", "Cars show up here once their product has arrived.");
    },
    stock: (d) => {
      const groups = shelfGroups(services, d.stock);
      return groups.length ? <div className="of-pages">{groups.map((g) => <Sec key={g.title} title={g.title}><Rows>{g.rows.map(({ service, stock }) => product(service.id, productName(service.name, brandOf(service)), stock ? stockWords(stock) : "Not counted yet", stock ? (runningLow(stock) ? "Running low" : freeWords(stock)) : "Count", stock ? (runningLow(stock) ? "late" : "plain") : "act"))}</Rows></Sec>)}</div> : none("No products yet", "Protection from your menu shows up here.");
    },
    vendors: (d) => (d.vendors.length ? <Rows>{d.vendors.map((v) => <Row key={v.id} onPress={() => p.onOpen({ kind: "vendor", id: v.id })} title={v.name} sub={[v.brands.join(", "), v.usualDays ? `usually ${v.usualDays} ${v.usualDays === 1 ? "day" : "days"}` : ""].filter(Boolean).join(", ")} end={v.active ? "Open" : "Not used"} tone={v.active ? "act" : "plain"} />)}</Rows> : none("No vendors yet", "Add who you buy each brand from. Orders then open with the message ready.")),
  };
  return (
    <div className="of-page">
      <h1 className="of-only-read">Orders</h1>
      <div className="of-tools-row">
        <Chips label="Show" value={p.show} options={ORDERS_SHOW} onPick={p.onShow} />
        {p.show === "vendors" ? <button type="button" className="of-go of-go--small" onClick={() => p.onOpen({ kind: "new-vendor" })}>Add a vendor</button> : null}
      </div>
      {p.error ? <p className="of-error" role="alert">{p.error}</p> : null}
      {desk ? parts[p.show](desk) : p.error ? null : <p className="of-soft" role="status">Loading</p>}
    </div>
  );
}
/** Whether a service can be counted on the shelf, for its page in Services. */
export const isShelfProduct = (s: Service): boolean => Boolean(levelOfService(s)) || ["modifications", "tinting"].includes(s.category);
