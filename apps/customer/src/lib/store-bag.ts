// The bag lives on this phone until the order is placed. Prices are never stored here:
// the bag keeps ids and quantities, and every screen prices them from the latest catalogue.
import { STORE_MAX_LINES, STORE_MAX_QTY, type StoreFulfilment, type StoreOrderLine } from "@autodeck/core";
import { phoneList } from "./phone-list";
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

/** What can be bought again from an old order: items still in the store and in stock, not the fitted parts. */
export function buyAgainLines(lines: Pick<StoreOrderLine, "productId" | "variantId" | "quantity">[], products: StoreItemView[]): BagLine[] {
  return bagRows(lines.map(({ productId, variantId, quantity }) => ({ productId, variantId, quantity })), products).filter((r) => !r.soldOut && !r.item?.fittedAtStudio).map((r) => r.line);
}

/** The newest first, each item once. */
export function noteViewed(seen: string[], id: string): string[] {
  return [id, ...seen.filter((x) => x !== id)];
}

const isLine = (l: unknown): l is BagLine => {
  const x = l as Partial<BagLine> | null;
  return !!x && typeof x.productId === "string" && typeof x.variantId === "string" && Number.isInteger(x.quantity) && x.quantity! > 0;
};
const bagList = phoneList<BagLine>("autodeck.storeBag", isLine, STORE_MAX_LINES);
export const updateBag = bagList.update;
export const useBag = bagList.useList;

/** Items last opened in the store, kept on this phone only. */
const viewedList = phoneList<string>("autodeck.storeViewed", (x): x is string => typeof x === "string", 6);
export const useViewed = viewedList.useList;
export const clearViewed = () => viewedList.update(() => []);
/** Reads what is saved first, so opening an item straight from a link does not wipe the list. */
export const addViewed = (id: string) => viewedList.load().then(() => viewedList.update((l) => noteViewed(l, id)));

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
