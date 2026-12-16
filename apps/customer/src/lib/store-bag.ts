// The bag lives on this phone until the order is placed. Prices are never stored here:
// the bag keeps ids and quantities, and every screen prices them from the latest catalogue.
import { useEffect, useSyncExternalStore } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { STORE_MAX_LINES, STORE_MAX_QTY, type StoreFulfilment } from "@autodeck/core";
import type { StoreItemView } from "./store-service";

export interface BagLine { productId: string; variantId: string; quantity: number }

export function addToBag(bag: BagLine[], line: BagLine): BagLine[] {
  const i = bag.findIndex((l) => l.productId === line.productId && l.variantId === line.variantId);
  if (i >= 0) return bag.map((l, j) => (j === i ? { ...l, quantity: Math.min(STORE_MAX_QTY, l.quantity + line.quantity) } : l));
  if (bag.length >= STORE_MAX_LINES) return bag;
  return [...bag, { ...line, quantity: Math.min(STORE_MAX_QTY, Math.max(1, line.quantity)) }];
}

export function setBagQuantity(bag: BagLine[], productId: string, variantId: string, quantity: number): BagLine[] {
  if (quantity <= 0) return bag.filter((l) => !(l.productId === productId && l.variantId === variantId));
  return bag.map((l) => (l.productId === productId && l.variantId === variantId ? { ...l, quantity: Math.min(STORE_MAX_QTY, quantity) } : l));
}

export interface BagRow { line: BagLine; item: StoreItemView | null; variantLabel: string; soldOut: boolean; linePaise: number }

/** Join the bag with the latest catalogue. A missing or sold-out item shows, so the customer can remove it. */
export function bagRows(bag: BagLine[], products: StoreItemView[]): BagRow[] {
  return bag.map((line) => {
    const item = products.find((p) => p.id === line.productId) ?? null;
    const v = item?.variants.find((x) => x.id === line.variantId);
    return { line, item, variantLabel: v?.label ?? "", soldOut: !item || !v || v.soldOut, linePaise: item ? item.pricePaise * line.quantity : 0 };
  });
}

export function bagTotals(rows: BagRow[], fulfilment: StoreFulfilment, deliveryPaise: number | null) {
  const itemsPaise = rows.reduce((s, r) => s + r.linePaise, 0);
  const delivery = fulfilment === "deliver" ? deliveryPaise ?? 0 : 0;
  return { count: rows.reduce((s, r) => s + r.line.quantity, 0), itemsPaise, deliveryPaise: delivery, totalPaise: itemsPaise + delivery, needsFitting: rows.some((r) => r.item?.fittedAtStudio) };
}

export function newClientKey(): string {
  return `bag-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`.padEnd(16, "0").slice(0, 64);
}

// One bag per phone, kept across app restarts.
const KEY = "autodeck.storeBag";
let bag: BagLine[] = [];
let loaded = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

function valid(x: unknown): x is BagLine[] {
  return Array.isArray(x) && x.every((l) => l && typeof l.productId === "string" && typeof l.variantId === "string" && Number.isInteger(l.quantity) && l.quantity > 0);
}

async function load() {
  if (loaded) return;
  loaded = true;
  try { const raw = await AsyncStorage.getItem(KEY); const parsed = raw ? JSON.parse(raw) : []; if (valid(parsed) && !bag.length) { bag = parsed.slice(0, STORE_MAX_LINES); emit(); } } catch { /* empty bag */ }
}

export function updateBag(next: (b: BagLine[]) => BagLine[]) {
  bag = next(bag);
  emit();
  AsyncStorage.setItem(KEY, JSON.stringify(bag)).catch(() => undefined);
}

export function useBag(): BagLine[] {
  useEffect(() => { void load(); }, []);
  return useSyncExternalStore((fn) => { listeners.add(fn); return () => { listeners.delete(fn); }; }, () => bag, () => bag);
}

/** The next six days from tomorrow (India time) for a preferred fitting day. The studio confirms the day. */
export function fittingDayOptions(nowMs: number): { value: string; label: string }[] {
  const ist = new Date(nowMs + 5.5 * 3600_000);
  const out: { value: string; label: string }[] = [];
  for (let i = 1; i <= 6; i++) {
    const d = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + i));
    const value = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
    out.push({ value, label });
  }
  return out;
}
