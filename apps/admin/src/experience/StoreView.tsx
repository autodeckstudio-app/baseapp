"use client";

// The store in one page: orders to hand over, what is on the shelf, and what the workshop uses. Each opens in the side panel.
// Prices are typed in rupees and saved as paise by the server. Hidden items stay on record.
import { useState } from "react";
import { STORE_DEPARTMENTS, storeOrderHeadline, storeOrderNeedsFitting, storeOrderNextSteps } from "@autodeck/core";
import type { InventoryItem, StoreDepartment, StoreProduct } from "@autodeck/core";
import { formatPaise } from "../lib/format";
import { rupeesInput, variantIdFrom } from "../lib/store-admin";
import type { AdminStoreOrder, StoreProductInput, StoreSettingsView } from "../lib/store-service";
import { Chips } from "./floor-view";
import { Fold, Named, Note, Row, Rows, Sec, Tick } from "./office-kit";
import { SidePanel } from "./SidePanel";
import { amountOf, isLow } from "./StockPanel";
import { Said, useSaving } from "./use-saving";

type Size = { id: string | null; label: string; stock: string; sku: string; barcode: string };
const newRow = (): Size => ({ id: null, label: "", stock: "", sku: "", barcode: "" });
type Draft = { productId?: string; name: string; department: StoreDepartment; blurb: string; price: string; active: boolean; fittedAtStudio: boolean; limited: string; rows: Size[] };

const blank = (): Draft => ({ name: "", department: "Scent", blurb: "", price: "", active: true, fittedAtStudio: false, limited: "", rows: [newRow()] });
const fromProduct = (p: StoreProduct): Draft => ({
  productId: p.id, name: p.name, department: p.department, blurb: p.blurb, price: String(p.pricePaise / 100), active: p.active,
  fittedAtStudio: p.fittedAtStudio === true, limited: p.limitedCount ? String(p.limitedCount) : "",
  rows: p.variants.map((v) => ({ id: v.id, label: v.label, stock: String(v.stock), sku: v.sku ?? "", barcode: v.barcode ?? "" })),
});
/** Free to sell now, over every size. */
export const stockOf = (p: StoreProduct) => p.variants.reduce((n, v) => n + v.stock, 0);

/** The draft as the server expects it, or the first thing to fix. Stock is typed only for a new size; after that it changes in Stock. */
export function storeDraftToInput(d: Draft, keep?: StoreProduct): { input: StoreProductInput } | { error: string } {
  if (d.name.trim().length < 2) return { error: "Add a name." };
  const pricePaise = rupeesInput(d.price);
  if (pricePaise === null || pricePaise < 100) return { error: "Add a price of at least ₹1." };
  if (d.limited.trim() && !/^[1-9]\d{0,5}$/.test(d.limited.trim())) return { error: "How many were made must be a whole number." };
  const rows = d.rows.filter((r) => r.label.trim() || r.stock.trim());
  if (rows.length === 0) return { error: "Add at least one size, colour or type, with its stock." };
  const taken: string[] = rows.flatMap((r) => (r.id ? [r.id] : []));
  const variants: StoreProductInput["variants"] = [];
  for (const r of rows) {
    if (!r.label.trim()) return { error: "Each row needs a name, like Vent clip or Large." };
    if (!r.id && !/^\d+$/.test(r.stock.trim())) return { error: `Stock for ${r.label.trim()} must be a whole number.` };
    const id = r.id ?? variantIdFrom(r.label, taken);
    taken.push(id);
    if (![r.sku, r.barcode].every((c) => /^[A-Za-z0-9._/-]*$/.test(c.trim()))) return { error: `Codes for ${r.label.trim()} can use letters, digits, dot, dash or slash.` };
    variants.push({ id, label: r.label.trim(), ...(r.id ? {} : { openingStock: Number(r.stock.trim()) }), ...(r.sku.trim() ? { sku: r.sku.trim() } : {}), barcode: r.barcode.trim() });
  }
  return {
    input: {
      ...(d.productId ? { productId: d.productId } : {}), name: d.name.trim(), department: d.department, blurb: d.blurb.trim(),
      pricePaise, active: d.active, variants, fittedAtStudio: d.department === "Mods" && d.fittedAtStudio,
      ...(d.limited.trim() ? { limitedCount: Number(d.limited.trim()) } : {}),
      ...(keep?.facts ? { facts: keep.facts } : {}), ...(keep?.sortOrder !== undefined ? { sortOrder: keep.sortOrder } : {}),
    },
  };
}

export type StoreFilter = "all" | "orders" | "shelf" | "workshop";
export const STORE_FILTERS: readonly (readonly [StoreFilter, string])[] = [["all", "All"], ["orders", "Orders"], ["shelf", "Shelf"], ["workshop", "Workshop"]];
export type StoreOpen = { kind: "item" | "stock" | "order"; id: string } | { kind: "new-item" | "new-material" | "settings" };

/** What an order needs next, in one or two words. Finished ones say how they ended. */
export function orderNext(o: AdminStoreOrder): { word: string; tone: "go" | "plain" } {
  const next = storeOrderNextSteps(o).find((s) => s !== "cancelled");
  if (!next) return { word: o.refundedPaise > 0 ? "Refunded" : storeOrderHeadline(o), tone: "plain" };
  if (next === "packed") return { word: "Pack", tone: "go" };
  if (next === "completed" && !o.paid) return { word: `Take ${formatPaise(o.totalPaise)}`, tone: "go" };
  return { word: next === "out_for_delivery" ? "Send" : next === "ready" ? "Ready" : storeOrderNeedsFitting(o) ? "Fitted" : "Hand over", tone: "go" };
}
const itemsIn = (o: AdminStoreOrder) => o.lines.map((l) => (l.quantity > 1 ? `${l.quantity} ${l.name}` : l.name)).join(", ");

export function StoreView(p: {
  products: StoreProduct[] | null; orders: AdminStoreOrder[] | null; stock: InventoryItem[] | null; settings: StoreSettingsView | null;
  isAdmin: boolean; error: string | null; /** The store is not switched on yet. */ closed: string | null;
  filter: StoreFilter; onFilter: (f: StoreFilter) => void; onOpen: (o: StoreOpen) => void; onSell: () => void;
}) {
  const [search, setSearch] = useState("");
  const [past, setPast] = useState(false);
  const q = search.trim().toLowerCase();
  const has = (...words: (string | null | undefined)[]) => !q || words.some((w) => w?.toLowerCase().includes(q));
  const show = (f: StoreFilter) => p.filter === "all" || p.filter === f;
  const open = (o: AdminStoreOrder) => storeOrderNextSteps(o).length > 0;
  const orders = (p.orders ?? []).filter((o) => (past || q ? true : open(o)) && has(o.number, o.customerName, o.customerPhone, itemsIn(o)));
  const shelf = (p.products ?? []).filter((x) => has(x.name, x.department, ...x.variants.flatMap((v) => [v.sku, v.barcode])));
  const used = (p.stock ?? []).filter((i) => i.category !== "RETAIL" && has(i.name)).sort((a, b) => Number(isLow(b)) - Number(isLow(a)) || a.name.localeCompare(b.name));
  // The reason a read failed is said once on top; a part without data must not say "Loading" for ever.
  const wait = p.error ? null : <p className="of-soft" role="status">Loading</p>;
  const add = (label: string, kind: "new-item" | "new-material") => (p.isAdmin ? <button type="button" className="of-link" aria-label={label} onClick={() => p.onOpen({ kind })}>Add</button> : null);
  return (
    <div className="of-page">
      <h1 className="of-only-read">Store</h1>
      <div className="of-tools-row">
        <Chips label="Show" value={p.filter} options={STORE_FILTERS} onPick={p.onFilter} />
        <input className="of-field" type="search" aria-label="Find an item, order or material" placeholder="Item, order or code" value={search} onChange={(e) => setSearch(e.target.value)} />
        {p.isAdmin ? <button type="button" className="of-go of-go--small" disabled={!!p.closed} onClick={p.onSell}>Sell</button> : null}
      </div>
      {p.error ? <p className="of-error" role="alert">{p.error}</p> : null}
      {p.closed ? <Note title="Not switched on yet">{p.closed}</Note> : null}
      <div className="of-pages">
        {show("orders") && !p.closed ? (
          <Sec title="Orders" end={<button type="button" className="of-link" aria-pressed={past} onClick={() => setPast(!past)}>{past ? "Only open" : "Past orders"}</button>}>
            {!p.orders ? wait : orders.length ? <Rows>{orders.map((o) => {
              const n = orderNext(o);
              return <Row key={o.id} onPress={() => p.onOpen({ kind: "order", id: o.id })} title={o.customerName ?? (o.channel === "counter" ? "Counter sale" : "Customer")}
                sub={[itemsIn(o), o.channel === "counter" ? "" : o.fulfilment === "deliver" ? "deliver" : "collects here"].filter(Boolean).join(", ")} end={n.word} tone={n.tone} />;
            })}</Rows> : <Note title={q ? "No order found" : "No orders waiting"}>{q ? "" : "New ones show up here."}</Note>}
          </Sec>
        ) : null}
        {show("shelf") && !p.closed ? (
          <Sec title="On the shelf" end={add("Add an item", "new-item")}>
            {!p.products ? wait : shelf.length ? <Rows>{shelf.map((x) => {
              const left = stockOf(x);
              return <Row key={x.id} onPress={() => p.onOpen({ kind: "item", id: x.id })} title={x.name} sub={[formatPaise(x.pricePaise), x.fittedAtStudio ? "fitted here" : "", x.active ? "" : "hidden"].filter(Boolean).join(", ")} end={left ? `${left} left` : "Sold out"} tone={left ? "plain" : "late"} />;
            })}</Rows> : <Note title={q ? "No item found" : "Nothing on the shelf"}>{q ? "" : "Add what you sell."}</Note>}
            {p.isAdmin && p.settings ? <div className="of-under"><Rows><Row onPress={() => p.onOpen({ kind: "settings" })} title={p.settings.open ? "Open to customers" : "Closed to customers"} sub={p.settings.deliveryPaise ? `Delivery ${formatPaise(p.settings.deliveryPaise)}` : "Free delivery"} end="Change" /></Rows></div> : null}
          </Sec>
        ) : null}
        {show("workshop") ? (
          <Sec title="Used in the workshop" end={add("Add a material", "new-material")}>
            {!p.stock ? wait : used.length ? <Rows>{used.map((i) => <Row key={i.id} onPress={() => p.onOpen({ kind: "stock", id: i.id })} title={i.name} {...(isLow(i) ? { sub: "Running low" } : {})} end={amountOf(i)} tone={isLow(i) ? "late" : "plain"} />)}</Rows>
              : <Note title={q ? "Nothing found" : "Nothing here yet"}>{q ? "" : "Add film, coating, foam and the rest."}</Note>}
          </Sec>
        ) : null}
      </div>
    </div>
  );
}

/** One thing on the shelf: a new one, or one to change. Mount with a new key for each. */
export function ItemPanel(p: { product: StoreProduct | null; stockOfSize: (variantId: string) => InventoryItem | undefined; isAdmin: boolean; open: boolean; onClose: () => void; onStock: (id: string) => void; save: (input: StoreProductInput) => Promise<unknown> }) {
  const [draft, setDraft] = useState<Draft>(() => (p.product ? fromProduct(p.product) : blank()));
  const { busy, said, run } = useSaving();
  const checked = storeDraftToInput(draft, p.product ?? undefined);
  const off = busy || !p.isAdmin;
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const setRow = (i: number, patch: Partial<Size>) => setDraft((d) => ({ ...d, rows: d.rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) }));
  const save = () => { if ("input" in checked && !off) void run(() => p.save(checked.input), "Saved.").then((ok) => { if (ok) p.onClose(); }); };
  return (
    <SidePanel open={p.open} title={draft.name || "New item"} sub={p.product ? `${stockOf(p.product)} left` : "For the shelf"} onClose={p.onClose}
      foot={p.isAdmin ? <button type="submit" form="shelf-item" className="of-go" disabled={off || "error" in checked}>{busy ? "Saving" : p.product ? "Save changes" : "Put on the shelf"}</button> : null}>
      <form id="shelf-item" className="of-write of-write--wide" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <Named name="Name"><input className="of-field" value={draft.name} maxLength={80} disabled={off} onChange={(e) => set({ name: e.target.value })} placeholder="Shine spray" /></Named>
        <div className="of-pair">
          <Named name="Price, ₹" hint={draft.department === "Mods" ? "Tax and fitting included" : "Tax included"}><input className="of-field" inputMode="decimal" value={draft.price} disabled={off} onChange={(e) => set({ price: e.target.value })} /></Named>
          <Named name="Part of the store"><select className="of-field" value={draft.department} disabled={off} onChange={(e) => set({ department: e.target.value as StoreDepartment })}>{STORE_DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}</select></Named>
        </div>
        <Named name="About it"><textarea className="of-field" rows={3} value={draft.blurb} maxLength={300} disabled={off} onChange={(e) => set({ blurb: e.target.value })} placeholder="One or two lines" /></Named>
        <Sec title="Sizes, colours or types" end={p.isAdmin && draft.rows.length < 20 ? <button type="button" className="of-link" disabled={busy} onClick={() => set({ rows: [...draft.rows, newRow()] })}>Add one more</button> : null}>
          <div className="of-answer">
            {draft.rows.map((r, i) => {
              const kept = r.id ? p.stockOfSize(r.id) : undefined;
              return (
                <div key={r.id ?? `new-${i}`} className="of-card of-answer">
                  <div className="of-price-time">
                    <input className="of-field" value={r.label} maxLength={40} disabled={off} aria-label={`Name of option ${i + 1}`} placeholder="Large, or 250 ml" onChange={(e) => setRow(i, { label: e.target.value })} />
                    {r.id ? <button type="button" className="of-btn" disabled={!kept} onClick={() => kept && p.onStock(kept.id)}>{`${r.stock} left`}</button>
                      : <input className="of-field" value={r.stock} inputMode="numeric" disabled={off} aria-label={`How many of option ${i + 1}`} placeholder="How many" onChange={(e) => setRow(i, { stock: e.target.value })} />}
                  </div>
                  <div className="of-price-time">
                    <input className="of-field" value={r.barcode} maxLength={40} disabled={off} aria-label={`Barcode of option ${i + 1}`} placeholder="Barcode" onChange={(e) => setRow(i, { barcode: e.target.value })} />
                    <input className="of-field" value={r.sku} maxLength={40} disabled={off} aria-label={`Code of option ${i + 1}`} placeholder="Code, or blank" onChange={(e) => setRow(i, { sku: e.target.value })} />
                  </div>
                </div>
              );
            })}
          </div>
        </Sec>
        <Fold title="More">
          <Named name="Limited drop, how many were made"><input className="of-field" inputMode="numeric" value={draft.limited} disabled={off} onChange={(e) => set({ limited: e.target.value })} placeholder="Leave blank if not limited" /></Named>
          {draft.department === "Mods" ? <Tick on={draft.fittedAtStudio} label="We fit it at the studio" disabled={off} onChange={(v) => set({ fittedAtStudio: v })} /> : null}
        </Fold>
        <Tick on={draft.active} label="Show in the app" disabled={off} onChange={(v) => set({ active: v })} />
        {"error" in checked && draft.name ? <p className="of-soft" role="status">{checked.error}</p> : null}
        <Said said={said} />
      </form>
    </SidePanel>
  );
}

export function StoreOpenPanel(p: { settings: StoreSettingsView; onSale: number; open: boolean; onClose: () => void; save: (s: StoreSettingsView) => Promise<unknown> }) {
  const [open, setOpen] = useState(p.settings.open);
  const [delivery, setDelivery] = useState(String(p.settings.deliveryPaise / 100));
  const { busy, said, run } = useSaving();
  const deliveryPaise = rupeesInput(delivery, true);
  return (
    <SidePanel open={p.open} title="Store for customers" onClose={p.onClose}>
      <form className="of-write of-write--wide" onSubmit={(e) => { e.preventDefault(); if (!busy && deliveryPaise !== null) void run(() => p.save({ open, deliveryPaise }), open ? "Saved. Customers can shop now." : "Saved. Customers can't shop for now."); }}>
        <div className="of-seg of-seg--wide" role="group" aria-label="Store for customers"><button type="button" disabled={busy} aria-pressed={open} onClick={() => setOpen(true)}>Open</button><button type="button" disabled={busy} aria-pressed={!open} onClick={() => setOpen(false)}>Closed</button></div>
        <Named name="Delivery in Ahmedabad, ₹" hint="0 makes it free"><input className="of-field" inputMode="decimal" disabled={busy} value={delivery} onChange={(e) => setDelivery(e.target.value)} /></Named>
        {open && p.onSale === 0 ? <p className="of-soft">Put something on the shelf first, or customers see an empty store.</p> : null}
        <Said said={said} />
        <button type="submit" className="of-go" disabled={busy || deliveryPaise === null}>{busy ? "Saving" : "Save"}</button>
      </form>
    </SidePanel>
  );
}
