"use client";

// Stock of one thing: how much is left, what came in and went out, and a new line for it. Every change is a recorded movement.
import { useState } from "react";
import type { InventoryCategory, InventoryItem, InventoryTxn, InventoryTxnType, InventoryUnit } from "@autodeck/core";
import { formatDateTime, formatPaise } from "../lib/format";
import { rupeesInput } from "../lib/store-admin";
import { Named, Note, Row, Rows, Sec } from "./office-kit";
import { SidePanel } from "./SidePanel";
import { Said, useSaving } from "./use-saving";

const UNIT: Record<InventoryUnit, string> = { ML: "ml", FT: "feet", PCS: "pieces", GM: "grams" };
/** Store items are added on the shelf, not here. */
type MaterialCategory = Exclude<InventoryCategory, "RETAIL">;
const KIND: Record<MaterialCategory, string> = { WASH: "Wash", CERAMIC: "Ceramic", PPF_FILM: "Paint film", INTERIOR: "Interior", OTHER: "Other" };
const MOVED: Record<InventoryTxnType, string> = { PURCHASE: "Bought", USAGE: "Used", ADJUSTMENT: "Counted", WASTAGE: "Wasted", SALE: "Sold", RETURN: "Came back" };

export const amountOf = (i: Pick<InventoryItem, "stockQty" | "unit">) => `${i.stockQty} ${i.unit === "PCS" && i.stockQty === 1 ? "piece" : UNIT[i.unit]}`;
export const isLow = (i: Pick<InventoryItem, "stockQty" | "lowStockThreshold">) => i.stockQty <= i.lowStockThreshold;

/** What the server is told: used and wasted go down, bought goes up, and a count sends only the difference. */
export function movement(type: InventoryTxnType, typed: string, left: number): number | null {
  const qty = Number(typed);
  if (typed.trim() === "" || !Number.isFinite(qty)) return null;
  if (type === "ADJUSTMENT") return qty >= 0 && qty !== left ? Math.round((qty - left) * 1000) / 1000 : null;
  return qty > 0 ? (type === "PURCHASE" ? qty : -qty) : null;
}

export function StockPanel(p: { item: InventoryItem | null; txns: InventoryTxn[] | null; isAdmin: boolean; open: boolean; onClose: () => void; record: (item: InventoryItem, type: InventoryTxnType, delta: number, note: string) => Promise<unknown>; stop: (item: InventoryItem) => Promise<unknown> }) {
  const [type, setType] = useState<InventoryTxnType>("PURCHASE");
  const [qty, setQty] = useState("");
  const [note, setNote] = useState("");
  const [sure, setSure] = useState(false);
  const { busy, said, run } = useSaving();
  if (!p.item) return null;
  const item = p.item, retail = item.category === "RETAIL";
  const delta = movement(type, qty, item.stockQty);
  const ways: [InventoryTxnType, string][] = [["PURCHASE", "Bought"], ["USAGE", "Used"], ["WASTAGE", "Wasted"], ...(p.isAdmin ? [["ADJUSTMENT", "Counted"] as [InventoryTxnType, string]] : [])];
  return (
    <SidePanel open={p.open} title={item.name} sub={`${amountOf(item)} left${isLow(item) ? ", running low" : ""}`} onClose={p.onClose}>
      {retail ? <Note title={item.heldQty ? `${item.heldQty} kept for orders` : "On the shelf"}>{[item.sku ? `Code ${item.sku}` : "", item.barcode ? `barcode ${item.barcode}` : ""].filter(Boolean).join(", ")}</Note> : null}
      <Sec title="What changed?">
        <form className="of-answer" onSubmit={(e) => { e.preventDefault(); if (!busy && delta !== null) void run(() => p.record(item, type, delta, note.trim()), "Saved.").then((ok) => { if (ok) { setQty(""); setNote(""); } }); }}>
          <div className="of-seg of-seg--wide" role="group" aria-label="What changed">{ways.map(([v, l]) => <button key={v} type="button" disabled={busy} aria-pressed={type === v} onClick={() => setType(v)}>{l}</button>)}</div>
          <div className="of-price-time">
            <input className="of-field" inputMode="decimal" aria-label={type === "ADJUSTMENT" ? "How many are there" : "How many"} placeholder={type === "ADJUSTMENT" ? "How many are there" : `How many ${UNIT[item.unit]}`} disabled={busy} value={qty} onChange={(e) => setQty(e.target.value)} />
            <input className="of-field" aria-label="Note" placeholder="Note, if any" maxLength={200} disabled={busy} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <Said said={said} />
          <button type="submit" className="of-go" disabled={busy || delta === null}>{busy ? "Saving" : "Save"}</button>
        </form>
      </Sec>
      <Sec title="Before this">
        {!p.txns ? <p className="of-soft" role="status">Loading</p> : p.txns.length ? <Rows>{p.txns.map((t) => <Row key={t.id} title={MOVED[t.type]} sub={[formatDateTime(t.createdAt), t.notes ?? ""].filter(Boolean).join(", ")} end={`${t.qtyDelta > 0 ? "+" : ""}${t.qtyDelta}`} tone={t.qtyDelta < 0 ? "plain" : "ok"} />)}</Rows> : <Note title="Nothing yet" />}
      </Sec>
      <Rows>
        {item.costPerUnit ? <Row title="Costs you" end={`${formatPaise(item.costPerUnit)} for one`} tone="plain" /> : null}
        {p.isAdmin && !retail ? (sure
          ? <Row onPress={() => { if (!busy) void run(() => p.stop(item), "Stopped.").then((ok) => { if (ok) p.onClose(); }); }} title="Stop keeping this?" sub="It leaves the list. Its history stays." end="Yes, stop" tone="late" />
          : <Row onPress={() => setSure(true)} title="Not used any more" end="Stop" />) : null}
      </Rows>
    </SidePanel>
  );
}

export type NewMaterial = { name: string; category: MaterialCategory; unit: InventoryUnit; stockQty: number; lowStockThreshold: number; costPerUnitPaise: number };
export function AddMaterialPanel({ open, onClose, add }: { open: boolean; onClose: () => void; add: (m: NewMaterial) => Promise<unknown> }) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState<MaterialCategory>("WASH");
  const [unit, setUnit] = useState<InventoryUnit>("ML");
  const [have, setHave] = useState("");
  const [low, setLow] = useState("");
  const [cost, setCost] = useState("");
  const { busy, said, run } = useSaving();
  const number = (t: string) => (t.trim() === "" ? 0 : Number(t));
  const paise = cost.trim() === "" ? 0 : rupeesInput(cost, true);
  const ready = name.trim().length > 0 && [number(have), number(low)].every((n) => Number.isFinite(n) && n >= 0) && paise !== null;
  return (
    <SidePanel open={open} title="New material" sub="Used in the workshop" onClose={onClose}>
      <form className="of-write of-write--wide" onSubmit={(e) => { e.preventDefault(); if (busy || !ready || paise === null) return; void run(() => add({ name: name.trim(), category, unit, stockQty: number(have), lowStockThreshold: number(low), costPerUnitPaise: paise }), "Added.").then((ok) => { if (ok) { setName(""); setHave(""); setLow(""); setCost(""); } }); }}>
        <Named name="Name"><input className="of-field" disabled={busy} value={name} onChange={(e) => setName(e.target.value)} placeholder="Wash foam" /></Named>
        <Sec title="Used for"><div className="of-picks of-picks--wrap" role="group" aria-label="Used for">{(Object.keys(KIND) as MaterialCategory[]).map((c) => <button key={c} type="button" className="of-chip" disabled={busy} aria-pressed={c === category} onClick={() => setCategory(c)}>{KIND[c]}</button>)}</div></Sec>
        <Sec title="Counted in"><div className="of-picks of-picks--wrap" role="group" aria-label="Counted in">{(Object.keys(UNIT) as InventoryUnit[]).map((u) => <button key={u} type="button" className="of-chip" disabled={busy} aria-pressed={u === unit} onClick={() => setUnit(u)}>{UNIT[u]}</button>)}</div></Sec>
        <div className="of-pair">
          <Named name="You have"><input className="of-field" inputMode="decimal" disabled={busy} value={have} onChange={(e) => setHave(e.target.value)} placeholder="0" /></Named>
          <Named name="Tell me at"><input className="of-field" inputMode="decimal" disabled={busy} value={low} onChange={(e) => setLow(e.target.value)} placeholder="0" /></Named>
        </div>
        <Named name="Price for one, ₹"><input className="of-field" inputMode="decimal" disabled={busy} value={cost} onChange={(e) => setCost(e.target.value)} placeholder="If you know it" /></Named>
        <Said said={said} />
        <button type="submit" className="of-go" disabled={busy || !ready}>{busy ? "Saving" : "Add"}</button>
      </form>
    </SidePanel>
  );
}
