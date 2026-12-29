"use client";

// One order, one product on the shelf, one vendor. The button says what happens; the customer is told by itself.
import { useEffect, useState } from "react";
import { orderIsLate, sameBrand, type ExpensePaidVia, type OrderItem, type ProductStock, type Vehicle, type Vendor } from "@autodeck/core";
import { formatDate, formatPaise, studioToday } from "../lib/format";
import type { DeskOrder, OrderMove, OrdersDesk, StockChange, VendorInput } from "../lib/orders-service";
import { SPENT_WITH } from "../lib/office-money";
import { rupeesInput } from "../lib/store-admin";
import { Fold, Named, Note, Reach, Row, Rows, Sec, Tick } from "./office-kit";
import { brandOf, expectedFrom, productName, stockWords, vendorFor, vendorWords, type ProductService } from "./order-desk";
import { carLine, pickBy } from "./OrdersView";
import { TellHere } from "./tell-customer";
import { SidePanel } from "./SidePanel";
import { Said, useSaving } from "./use-saving";

type Shelf = { desk: OrdersDesk; services: ProductService[] };
const VendorReach = ({ vendor, items }: { vendor: Vendor | null; items: string[] }) => (vendor?.phone ? <Reach phone={vendor.phone} name={vendor.name} text={vendorWords(items)} /> : null);
const Day = ({ value, onChange, name, disabled }: { value: string; onChange: (v: string) => void; name: string; disabled: boolean }) => <Named name={name}><input className="of-field" type="date" min={studioToday()} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} /></Named>;

/** One product of the order. One main button for the next step, and the rare things as small links. */
function Item({ item, vendor, title, act, spent }: { item: OrderItem; vendor: Vendor | null; title: string; act: (m: OrderMove) => Promise<unknown>; spent: (b: VendorBill) => Promise<unknown> }) {
  const [bill, setBill] = useState(""), [via, setVia] = useState<ExpensePaidVia>("UPI");
  const [day, setDay] = useState(item.expectedDate ?? expectedFrom(vendor, studioToday()));
  const [more, setMore] = useState<"new_day" | "problem" | "unavailable" | null>(null);
  const { busy, said, run } = useSaving();
  const go = (m: OrderMove, done: string) => { if (!busy) void run(() => act(m), done).then((ok) => { if (ok) setMore(null); }); };
  const billPaise = bill.trim() ? rupeesInput(bill) : null, billOk = !bill.trim() || billPaise !== null;
  const received = () => {
    if (busy) return;
    void run(async () => {
      if (billPaise) await spent({ amountPaise: billPaise, paidVia: via, vendor: vendor?.name ?? "", notes: title });
      try { await act({ step: "received" }); }
      catch (e) { if (billPaise) { setBill(""); throw new Error("The bill is in Spending, but the product is not marked received. Tap Product received again."); } throw e; }
    }, "Received. The customer is told.");
  };
  const waits = item.state === "to_order" || item.state === "unavailable", late = orderIsLate(item, Date.now());
  const sub = item.state === "to_order" ? "Paid, to order" : item.state === "unavailable" ? "Not available, the customer was told" : item.state === "here" ? "At the studio" : item.expectedDate ? `${late ? "Was expected" : "Expected"} ${formatDate(item.expectedDate)}` : "Ordered, no day yet";
  const link = (kind: NonNullable<typeof more>, label: string) => <button type="button" className="of-link" aria-pressed={more === kind} disabled={busy} onClick={() => setMore(more === kind ? null : kind)}>{label}</button>;
  return (
    <Sec title={title}>
      <div className="of-card of-answer">
        <p className={late ? "of-error" : "of-soft"}>{[sub, vendor?.name ?? ""].filter(Boolean).join(", ")}</p>
        {waits ? <VendorReach vendor={vendor} items={[title]} /> : null}
        {waits ? <Day name="Expected here" value={day} onChange={setDay} disabled={busy} /> : null}
        {waits ? <button type="button" className="of-go" disabled={busy} onClick={() => go({ step: "ordered", ...(day ? { expectedDate: day } : {}) }, "Ordered. The customer is told.")}>{busy ? "Saving" : "Ordered"}</button> : null}
        {item.state === "ordered" ? <>
          <div className={bill.trim() ? "of-pair" : undefined}>
            <Named name="Vendor's bill, ₹"><input className="of-field" inputMode="decimal" disabled={busy} value={bill} onChange={(e) => setBill(e.target.value)} placeholder="Optional, goes to Spending" /></Named>
            {bill.trim() ? <Named name="Paid by"><select className="of-field" disabled={busy} value={via} onChange={(e) => setVia(e.target.value as ExpensePaidVia)}>{Object.entries(SPENT_WITH).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Named> : null}
          </div>
          <button type="button" className="of-go" disabled={busy || !billOk} onClick={received}>{busy ? "Saving" : "Product received"}</button>
        </> : null}
        <div className="of-btns">
          {item.state === "ordered" ? link("new_day", "Change the day") : null}
          {item.state === "ordered" || item.state === "here" ? link("problem", "Problem with this") : null}
          {item.state === "to_order" || item.state === "ordered" ? link("unavailable", "Not available") : null}
        </div>
        {more === "new_day" || more === "problem" ? <>
          {more === "problem" ? <p className="of-soft">Damaged, wrong or half. Times close until the new one is here, and the customer is told.</p> : null}
          <Day name={more === "problem" ? "The new one comes on" : "New day"} value={day} onChange={setDay} disabled={busy} />
          <button type="button" className="of-btn" disabled={busy || !day} onClick={() => go({ step: more, expectedDate: day }, "Saved. The customer is told.")}>Save the day</button>
        </> : null}
        {more === "unavailable" ? <>
          <p className="of-soft">They can pick another product, wait, or get everything back.</p>
          <button type="button" className="of-btn" disabled={busy} onClick={() => go({ step: "unavailable" }, "Saved. The customer is told.")}>Tell them it is not available</button>
        </> : null}
        <Said said={said} />
      </div>
    </Sec>
  );
}

export type VendorBill = { amountPaise: number; paidVia: ExpensePaidVia; vendor: string; notes: string };
const carName = (v: Vehicle): string => [v.make, v.model].filter(Boolean).join(" ") || "Car";

/** The customer changed their car: the same product, for another of their cars. The server checks that it fits. */
function OtherCar({ order, cars, move }: { order: DeskOrder; cars: (customerId: string) => Promise<Vehicle[]>; move: (vehicleId: string) => Promise<unknown> }) {
  const [open, setOpen] = useState(false), [list, setList] = useState<Vehicle[] | null>(null);
  const { busy, said, run } = useSaving();
  useEffect(() => { if (open) cars(order.customerId).then(setList, () => setList([])); }, [open, order.customerId]);
  const others = (list ?? []).filter((v) => v.registrationNumber !== order.plate);
  return <>
    <Rows>
      <Row onPress={() => setOpen(!open)} title="Another car" sub="They changed their car. The product stays the same" end={open ? "Close" : "Change"} />
      {open ? others.map((v) => <Row key={v.id} onPress={() => { if (!busy) void run(() => move(v.id), "Moved. The customer is told.").then((ok) => { if (ok) setOpen(false); }); }} title={carName(v)} sub={v.registrationNumber ?? ""} end="Move here" tone="act" />) : null}
    </Rows>
    {open && list && !others.length ? <p className="of-soft">They have no other car saved. Add it on the customer's page first.</p> : null}
    <Said said={said} />
  </>;
}

export function OrderPanel({ order, desk, services, open, onClose, act, spent, cars, move }: Shelf & { order: DeskOrder | null; open: boolean; onClose: () => void; spent: (b: VendorBill) => Promise<unknown>; cars: (customerId: string) => Promise<Vehicle[]>; move: (o: DeskOrder, vehicleId: string) => Promise<unknown>; act: (o: DeskOrder, serviceId: string, m: OrderMove) => Promise<unknown> }) {
  if (!order) return null;
  const by = order.order.step === "here" ? pickBy(order) : null;
  return (
    <SidePanel open={open} title={carLine(order)} sub={`${formatPaise(order.paidPaise)} of ${formatPaise(order.totalPaise)} paid`} onClose={onClose}>
      {by ? <Note title="They pick a time now">{`Until ${by}. You can pick it for them in the booking.`}</Note> : null}
      <TellHere key={order.order.items.map((i) => i.state).join()} about={[order.bookingId]} onApp={order.hasApp} />
      {order.order.items.map((i) => <Item key={`${i.serviceId}:${i.state}:${i.expectedDate ?? ""}`} item={i} vendor={vendorFor(i.serviceId, desk, services)} title={productName(i.name, brandOf(services.find((s) => s.id === i.serviceId)))} act={(m) => act(order, i.serviceId, m)} spent={spent} />)}
      <Sec title="Customer"><Reach phone={order.phone} name={order.customerName} {...(order.hasApp ? { messages: `/customers/${encodeURIComponent(order.customerId)}#messages` } : {})} /></Sec>
      <OtherCar order={order} cars={cars} move={(id) => move(order, id)} />
      <Rows><Row href={`/bookings/${order.bookingId}`} title="Booking" sub="Time, bill, cancel and refund" end="Open" /></Rows>
    </SidePanel>
  );
}

const whole = (t: string): number | null => (/^\d{1,3}$/.test(t.trim()) ? Number(t) : null);

export function ProductPanel({ service, desk, services, open, onClose, save, onVendors }: Shelf & { service: ProductService | null; open: boolean; onClose: () => void; save: (id: string, c: StockChange) => Promise<unknown>; onVendors: () => void }) {
  const s: ProductStock | null = desk.stock.find((x) => x.id === service?.id) ?? null, vendor = service ? vendorFor(service.id, desk, services) : null;
  const [cars, setCars] = useState(s ? String(s.cars) : "");
  const [tell, setTell] = useState(String(s?.tellMeAt ?? 1));
  const [seller, setSeller] = useState(s?.vendorId ?? "");
  const [cost, setCost] = useState(s?.costPaise ? String(s.costPaise / 100) : "");
  const [last, setLast] = useState(s?.lastDate ?? "");
  const [more, setMore] = useState(s?.onTheWay ? String(s.onTheWay.cars) : "1");
  const [day, setDay] = useState(expectedFrom(vendor, studioToday()));
  const [sure, setSure] = useState(false);
  const { busy, said, run } = useSaving();
  if (!service) return null;
  const title = productName(service.name, brandOf(service)), count = whole(cars), at = whole(tell), costPaise = cost.trim() ? rupeesInput(cost, true) : null, n = whole(more);
  const go = (c: StockChange, done: string) => { if (!busy) void run(() => save(service.id, c), done); };
  return (
    <SidePanel open={open} title={title} sub={s ? stockWords(s) : "Not counted yet"} onClose={onClose}>
      <form className="of-write of-write--wide" onSubmit={(e) => { e.preventDefault(); if (count !== null && at !== null) go({ do: "save", cars: count, tellMeAt: at, vendorId: seller || null, costPaise, lastDate: last || null }, "Saved."); }}>
        <div className="of-pair">
          <Named name="On the shelf, cars"><input className="of-field" inputMode="numeric" disabled={busy} value={cars} onChange={(e) => setCars(e.target.value)} placeholder="0" /></Named>
          <Named name="Tell me at"><input className="of-field" inputMode="numeric" disabled={busy} value={tell} onChange={(e) => setTell(e.target.value)} /></Named>
        </div>
        {s ? null : <p className="of-soft">How many cars you can do with what is on the shelf. Customers then see In stock, or that you order it. Never the number.</p>}
        <Fold title="Vendor and cost">
          <Named name="Vendor" {...(!seller && vendor ? { hint: `${vendor.name} supplies this brand` } : {})}><select className="of-field" disabled={busy} value={seller} onChange={(e) => setSeller(e.target.value)}><option value="">By its brand</option>{desk.vendors.filter((v) => v.active || v.id === seller).map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></Named>
          <div className="of-pair of-pair--dates">
            <Named name="It costs us, ₹" hint="Only you see this"><input className="of-field" inputMode="decimal" disabled={busy} value={cost} onChange={(e) => setCost(e.target.value)} placeholder="For one car" /></Named>
            <Named name="Use before" hint="If it has a last date"><input className="of-field" type="date" disabled={busy} value={last} onChange={(e) => setLast(e.target.value)} /></Named>
          </div>
        </Fold>
        <button type="submit" className="of-go" disabled={busy || count === null || at === null || (Boolean(cost.trim()) && costPaise === null)}>{busy ? "Saving" : s ? "Save" : "Start counting"}</button>
      </form>
      <Said said={said} />
      {s ? (
        <Sec title={s.onTheWay ? "On the way" : "Buy more"}>
          <div className="of-card of-answer">
            {s.onTheWay ? <p className="of-soft">{[`For ${s.onTheWay.cars} ${s.onTheWay.cars === 1 ? "car" : "cars"}`, s.onTheWay.expectedDate ? `expected ${formatDate(s.onTheWay.expectedDate)}` : ""].filter(Boolean).join(", ")}</p> : vendor ? <VendorReach vendor={vendor} items={Array.from({ length: n || 1 }, () => title)} /> : <button type="button" className="of-btn" onClick={onVendors}>Add its vendor</button>}
            <div className="of-pair of-pair--dates">
              <Named name="Cars"><input className="of-field" inputMode="numeric" disabled={busy} value={more} onChange={(e) => setMore(e.target.value)} /></Named>
              {s.onTheWay ? null : <Day name="Expected here" value={day} onChange={setDay} disabled={busy} />}
            </div>
            <button type="button" className="of-btn" disabled={busy || !n} onClick={() => { if (n) go(s.onTheWay ? { do: "received", cars: n } : { do: "ordered", cars: n, ...(day ? { expectedDate: day } : {}) }, s.onTheWay ? "Received. It is on the shelf." : "Saved."); }}>{s.onTheWay ? "Received" : "Ordered"}</button>
          </div>
        </Sec>
      ) : null}
      {s ? <Rows>{sure
        ? <Row onPress={() => go({ do: "stop" }, "Not counted any more.")} title="Stop counting this?" sub="Customers book it without a stock line." end="Yes, stop" tone="late" />
        : <Row onPress={() => setSure(true)} title="Not counted any more" end="Stop" />}</Rows> : null}
    </SidePanel>
  );
}

export function VendorPanel({ vendor, brands, open, onClose, save }: { vendor: Vendor | null; /** Every brand on the menu. */ brands: string[]; open: boolean; onClose: () => void; save: (v: VendorInput) => Promise<unknown> }) {
  const [name, setName] = useState(vendor?.name ?? "");
  const [phone, setPhone] = useState(vendor?.phone ?? "");
  const [days, setDays] = useState(vendor?.usualDays ? String(vendor.usualDays) : "");
  const [picked, setPicked] = useState<string[]>(vendor?.brands ?? []);
  const [active, setActive] = useState(vendor?.active ?? true);
  const { busy, said, run } = useSaving();
  const digits = phone.replace(/[^\d+]/g, ""), full = /^\d{10}$/.test(digits) ? `+91${digits}` : digits;
  const phoneOk = !full || /^\+?\d{10,14}$/.test(full), daysOk = !days.trim() || (whole(days) !== null && Number(days) >= 1 && Number(days) <= 90);
  const all = [...brands, ...picked.filter((b) => !brands.some((x) => sameBrand(x, b)))];
  return (
    <SidePanel open={open} title={vendor?.name ?? "New vendor"} sub="Only the Office sees this" onClose={onClose}>
      {vendor?.phone ? <Reach phone={vendor.phone} name={vendor.name} /> : null}
      <form className="of-write of-write--wide" onSubmit={(e) => { e.preventDefault(); if (busy || !name.trim() || !phoneOk || !daysOk) return; void run(() => save({ ...(vendor ? { vendorId: vendor.id } : {}), name: name.trim(), phone: full || null, brands: picked, usualDays: days.trim() ? Number(days) : null, active }), "Saved.").then((ok) => { if (ok) onClose(); }); }}>
        <Named name="Name"><input className="of-field" maxLength={80} disabled={busy} value={name} onChange={(e) => setName(e.target.value)} /></Named>
        <div className="of-pair">
          <Named name="WhatsApp number"><input className="of-field" type="tel" disabled={busy} value={phone} onChange={(e) => setPhone(e.target.value)} /></Named>
          <Named name="Usual days"><input className="of-field" inputMode="numeric" disabled={busy} value={days} onChange={(e) => setDays(e.target.value)} placeholder="6" /></Named>
        </div>
        <Sec title="Brands they supply"><div className="of-picks of-picks--wrap" role="group" aria-label="Brands they supply">{all.map((b) => { const on = picked.some((x) => sameBrand(x, b)); return <button key={b} type="button" className="of-chip" disabled={busy} aria-pressed={on} onClick={() => setPicked(on ? picked.filter((x) => !sameBrand(x, b)) : [...picked, b])}>{b}</button>; })}</div></Sec>
        {vendor ? <Tick on={active} label="We still buy from them" disabled={busy} onChange={setActive} /> : null}
        <Said said={said} />
        <button type="submit" className="of-go" disabled={busy || !name.trim() || !phoneOk || !daysOk}>{busy ? "Saving" : vendor ? "Save" : "Add vendor"}</button>
      </form>
    </SidePanel>
  );
}
