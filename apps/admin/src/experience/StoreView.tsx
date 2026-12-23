"use client";

// Store items and the store switch (owner, 16 Dec 2026). Customers see items only while the store is open.
// Prices are typed in rupees and saved as paise by the server. Hidden items stay on record.
import { useEffect, useState } from "react";
import { STORE_DEPARTMENTS } from "@autodeck/core";
import type { StoreDepartment, StoreProduct } from "@autodeck/core";
import { PageHead } from "./Office";
import { formatPaise } from "../lib/format";
import { rupeesInput, variantIdFrom } from "../lib/store-admin";
import type { StoreProductInput, StoreSettingsView } from "../lib/store-service";

type Row = { id: string | null; label: string; stock: string; sku: string; barcode: string };
const newRow = (): Row => ({ id: null, label: "", stock: "", sku: "", barcode: "" });
type Draft = { productId?: string; name: string; department: StoreDepartment; blurb: string; price: string; active: boolean; fittedAtStudio: boolean; limited: string; rows: Row[] };

const blank = (): Draft => ({ name: "", department: "Scent", blurb: "", price: "", active: true, fittedAtStudio: false, limited: "", rows: [newRow()] });
const fromProduct = (p: StoreProduct): Draft => ({
  productId: p.id, name: p.name, department: p.department, blurb: p.blurb, price: String(p.pricePaise / 100), active: p.active,
  fittedAtStudio: p.fittedAtStudio === true, limited: p.limitedCount ? String(p.limitedCount) : "",
  rows: p.variants.map((v) => ({ id: v.id, label: v.label, stock: String(v.stock), sku: v.sku ?? "", barcode: v.barcode ?? "" })),
});
const stockOf = (p: StoreProduct) => p.variants.reduce((n, v) => n + v.stock, 0);

/** A plain text link. Inline so list and form button styles do not turn it into a box. */
const LINK = { background: "none", border: 0, boxShadow: "none", width: "auto", minHeight: 0, height: "auto", padding: "11px 0", whiteSpace: "nowrap" } as const;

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

/** A plain checkbox with its words. Inline sizes so the admin's form styles do not stretch it. */
function Check({ on, label, disabled, onChange }: { on: boolean; label: string; disabled: boolean; onChange: (v: boolean) => void }) {
  return (
    <label style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 44, cursor: "pointer" }}>
      <input type="checkbox" checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)}
        style={{ appearance: "auto", width: 20, height: 20, minHeight: 0, padding: 0, margin: 0, flex: "none", accentColor: "var(--ad-accent)" }} />
      <span>{label}</span>
    </label>
  );
}

export function StoreView(p: {
  settings: StoreSettingsView | null;
  products: StoreProduct[];
  isAdmin: boolean;
  loading: boolean;
  busy: boolean;
  error: string | null;
  message: string | null;
  onSaveSettings: (s: StoreSettingsView) => void;
  onSaveProduct: (input: StoreProductInput) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [open, setOpen] = useState(false);
  const [delivery, setDelivery] = useState("");
  useEffect(() => { if (p.settings) { setOpen(p.settings.open); setDelivery(String(p.settings.deliveryPaise / 100)); } }, [p.settings]);
  const deliveryPaise = rupeesInput(delivery, true);
  const editing = draft?.productId ? p.products.find((x) => x.id === draft.productId) : undefined;
  const checked = draft ? storeDraftToInput(draft, editing) : null;
  const live = p.products.filter((x) => x.active);
  const set = (patch: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...patch } : d));
  const setRow = (i: number, patch: Partial<Row>) => setDraft((d) => (d ? { ...d, rows: d.rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) } : d));

  return (
    <div className="ax-page">
      <PageHead eyebrow="Set up" title="Store" kpis={[{ value: p.settings?.open ? "Open" : "Closed", label: "Customers" }, { value: live.length, label: "Items on sale" }]} />
      {p.error && <p className="ax-status-msg ax-status-msg--warn" role="alert">{p.error}</p>}
      {p.message && <p className="ax-status-msg">{p.message}</p>}
      <div className="ax-detail">
        <div className="ax-detail-main">
          <section className="ax-panel">
            <span className="ax-label">Items</span>
            <p className="ax-note" style={{ marginTop: 4 }}>Customers pay at the studio or on delivery. Sold-out sizes show as sold out.</p>
            {p.loading ? [0, 1, 2].map((i) => <div key={i} className="ax-skel ax-skel--row" />) : p.products.length === 0 ? (
              <p className="ax-note">No items yet. Add the first one.</p>
            ) : (
              <ul className="ax-list">
                {p.products.map((x) => (
                  <li key={x.id} className="ax-list-row">
                    <span className="ax-slot-main">
                      <span className="ax-person-name">{x.name}</span>
                      <span className="ax-sub">{x.department} · {stockOf(x)} in stock{x.fittedAtStudio ? " · fitted at the studio" : ""}{x.active ? "" : " · hidden"}</span>
                      {p.isAdmin ? <span><button type="button" className="ax-linkbtn" style={{ ...LINK, minWidth: 44, textAlign: "left" }} disabled={p.busy} aria-label={`Edit ${x.name}`} onClick={() => setDraft(fromProduct(x))}>Edit</button></span> : null}
                    </span>
                    <span className="ax-slot-amt">{formatPaise(x.pricePaise)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
        <div className="ax-detail-side">
          {p.isAdmin ? (
            <section className="ax-panel">
              <span className="ax-label">Store for customers</span>
              <div className="ax-form-section">
                <Check on={open} label="Open to customers" disabled={p.busy || !p.settings} onChange={setOpen} />
                <label className="ax-note">Delivery charge in Ahmedabad (₹)
                  <input value={delivery} onChange={(e) => setDelivery(e.target.value)} inputMode="decimal" aria-label="Delivery charge" disabled={p.busy || !p.settings} />
                </label>
                {deliveryPaise === null ? <p className="ax-note" role="status">Type the charge in rupees. Use 0 for free delivery.</p> : null}
                <button type="button" className="ax-button" disabled={p.busy || !p.settings || deliveryPaise === null} onClick={() => deliveryPaise !== null && p.onSaveSettings({ open, deliveryPaise })}>Save store</button>
                {open && live.length === 0 ? <p className="ax-note">Add at least one item before opening, or customers see an empty store.</p> : null}
              </div>
            </section>
          ) : null}
          {p.isAdmin ? (
            <section className="ax-panel">
              <span className="ax-label">{draft?.productId ? "Edit item" : "Add an item"}</span>
              {!draft ? (
                <div className="ax-form-section"><button type="button" className="ax-button ax-button--primary" disabled={p.busy} onClick={() => setDraft(blank())}>Add item</button></div>
              ) : (
                <div className="ax-form-section">
                  <input value={draft.name} onChange={(e) => set({ name: e.target.value })} placeholder="Name" aria-label="Item name" maxLength={80} disabled={p.busy} />
                  <select value={draft.department} onChange={(e) => set({ department: e.target.value as StoreDepartment })} aria-label="Department" disabled={p.busy}>
                    {STORE_DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                  <textarea value={draft.blurb} onChange={(e) => set({ blurb: e.target.value })} placeholder="One or two lines about it" aria-label="About the item" maxLength={300} rows={3} disabled={p.busy} />
                  <label className="ax-note">Price (₹, includes GST{draft.department === "Mods" ? " and fitting" : ""})
                    <input value={draft.price} onChange={(e) => set({ price: e.target.value })} inputMode="decimal" aria-label="Price in rupees" disabled={p.busy} />
                  </label>
                  <span className="ax-note">Sizes, colours or types, with stock</span>
                  {draft.rows.map((r, i) => (
                    <div key={r.id ?? `new-${i}`} className="ax-form-section">
                    <div className="ax-form-pair">
                      <input value={r.label} onChange={(e) => setRow(i, { label: e.target.value })} placeholder="e.g. Vent clip" aria-label={`Option ${i + 1} name`} maxLength={40} disabled={p.busy} />
                      {r.id ? <span className="ax-note" style={{ alignSelf: "center" }}>{r.stock} free to sell</span>
                        : <input value={r.stock} onChange={(e) => setRow(i, { stock: e.target.value })} placeholder="Stock" inputMode="numeric" aria-label={`Option ${i + 1} stock`} disabled={p.busy} />}
                    </div>
                    <div className="ax-form-pair">
                      <input value={r.sku} onChange={(e) => setRow(i, { sku: e.target.value })} placeholder="Code (made for you if blank)" aria-label={`Option ${i + 1} code`} maxLength={40} disabled={p.busy} />
                      <input value={r.barcode} onChange={(e) => setRow(i, { barcode: e.target.value })} placeholder="Barcode (scan or type)" aria-label={`Option ${i + 1} barcode`} maxLength={40} disabled={p.busy} />
                    </div>
                    </div>
                  ))}
                  {draft.rows.length < 20 ? <button type="button" className="ax-linkbtn" style={LINK} disabled={p.busy} onClick={() => set({ rows: [...draft.rows, newRow()] })}>Add another option</button> : null}
                  {draft.productId ? <p className="ax-note">Change the count of a size in Stock.</p> : null}
                  <input value={draft.limited} onChange={(e) => set({ limited: e.target.value })} placeholder="Limited drop: how many were made" aria-label="Limited drop, how many were made" inputMode="numeric" disabled={p.busy} />
                  {draft.department === "Mods" ? <Check on={draft.fittedAtStudio} label="Fitted at the studio" disabled={p.busy} onChange={(v) => set({ fittedAtStudio: v })} /> : null}
                  <Check on={draft.active} label="On sale (untick to hide)" disabled={p.busy} onChange={(v) => set({ active: v })} />
                  {checked && "error" in checked ? <p className="ax-note" role="status">{checked.error}</p> : null}
                  <button type="button" className="ax-button ax-button--primary" disabled={p.busy || !checked || "error" in checked}
                    onClick={() => { if (checked && "input" in checked) void p.onSaveProduct(checked.input).then((ok) => { if (ok) setDraft(null); }); }}>
                    {draft.productId ? "Save item" : "Add to store"}
                  </button>
                  <button type="button" className="ax-linkbtn" style={LINK} disabled={p.busy} onClick={() => setDraft(null)}>Cancel</button>
                </div>
              )}
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
