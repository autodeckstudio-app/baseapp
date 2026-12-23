// Plain words and small helpers for the staff store screens.
import type { StoreProduct } from "@autodeck/core";
export { storeStepAction } from "@autodeck/core";

/** A short, stable id for a size or colour, from its label ("Vent clip" becomes "vent-clip"). */
export function variantIdFrom(label: string, taken: string[]): string {
  const base = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "option";
  let id = base;
  for (let n = 2; taken.includes(id); n++) id = `${base}-${n}`;
  return id;
}

/** Rupees typed by staff into whole paise. "0" is allowed (free delivery). */
export function rupeesInput(text: string, allowZero = false): number | null {
  const clean = text.replace(/[,\s₹]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  const [whole = "0", frac = ""] = clean.split(".");
  const paise = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  if (!Number.isSafeInteger(paise)) return null;
  return paise > 0 || (allowZero && paise === 0) ? paise : null;
}

/** One size or colour on the shelf, as the counter sells it. */
export interface ShelfItem { key: string; productId: string; variantId: string; name: string; pricePaise: number; stock: number; fitted: boolean; sku: string; barcode: string }

/** Items on sale whose name or code holds every typed word. `fitted: false` leaves out parts the studio fits. */
export function findStoreItems(products: StoreProduct[], text: string, fitted = true): ShelfItem[] {
  const words = text.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return products.filter((p) => p.active && (fitted || !p.fittedAtStudio)).flatMap((p) => p.variants.map((v) => ({
    key: `${p.id}:${v.id}`, productId: p.id, variantId: v.id, name: p.variants.length > 1 ? `${p.name}, ${v.label}` : p.name,
    pricePaise: p.pricePaise, stock: v.stock, fitted: p.fittedAtStudio === true, sku: v.sku ?? "", barcode: v.barcode ?? "",
  }))).filter((i) => { const hay = `${i.name} ${i.sku} ${i.barcode}`.toLowerCase(); return words.every((w) => hay.includes(w)); });
}

/** The item with exactly this printed code. */
export function itemByCode(items: ShelfItem[], code: string): ShelfItem | undefined {
  const c = code.trim().toUpperCase();
  return c ? items.find((i) => i.barcode.toUpperCase() === c || i.sku.toUpperCase() === c) : undefined;
}
