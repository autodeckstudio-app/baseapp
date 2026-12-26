// What the studio sells right now, read from the studio itself. Nothing here is typed into the website, so a change in
// Office shows on the next visit. Every answer is checked before it is shown and only ever written as plain text.
import { FUNCTIONS_ORIGIN } from "../data/functions-origin.mjs";
import { reviewedPhotoUrl } from "../data/reviewed-photo.mjs";
import { isQuickVacuum } from "../../../../packages/core/src/service-words";
import { serviceBrand } from "../../../../packages/core/src/paint-protection";
import { serviceKind, type MapService, type ServiceKind } from "../../../../packages/core/src/service-map";

export interface LiveService { id: string; name: string; /** Who makes it, or null when the menu does not say. */ brand: string | null; points: string[]; price: string; amount: number | null; kind: ServiceKind; /** We have the product, or we order it. Null when the studio does not count it. */ supply: "stock" | "order" | null }
export interface LiveCar { id: string; name: string; year: string; facts: string[]; photo?: string; reserved: boolean }
export interface ShelfItem { id: string; name: string; department: string; blurb: string; price: string; fitted: boolean; limited: number | null; soldOut: boolean; facts: Array<{ label: string; value: string }>; variants: Array<{ label: string; soldOut: boolean }> }
export interface Shelf { open: boolean; items: ShelfItem[] }

// The only two shapes a price may have. Anything else is left out instead of guessed.
const PRICE_LABEL = /^(?:From )?₹\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?$|^Studio inspection$/;
export const priceText = (value: unknown): string => (typeof value === "string" && PRICE_LABEL.test(value) ? value : "");
const amountOf = (label: string): number | null => (/₹/.test(label) ? Number(label.replace(/[^\d.]/g, "")) : null);
const ID = /^[A-Za-z0-9_-]{1,128}$/;
const words = (v: unknown, max = 160): string => (typeof v === "string" ? v.trim().slice(0, max) : "");
const pointsOf = (text: unknown): string[] => words(text, 2000).split(/\r?\n+/).map((l) => l.replace(/^[\s\u2022\u00b7\-\u2013]+/, "").trim()).filter(Boolean);

async function read(path: string, init: RequestInit = {}): Promise<any> {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 12000);
  try {
    const r = await fetch(`${FUNCTIONS_ORIGIN}/${path}`, { ...init, signal: stop.signal });
    if (!r.ok) throw new Error("not available");
    return await r.json();
  } finally { clearTimeout(timer); }
}

let menu: Promise<LiveService[]> | null = null;
/** One read for the whole page. A failed read is tried again the next time somebody asks. */
export function liveServices(fresh = false): Promise<LiveService[]> {
  if (fresh) menu = null;
  return (menu ??= read("getPublicCatalogue", { cache: "no-store" }).then((d) => {
    if (!Array.isArray(d?.services)) throw new Error("not a menu");
    return d.services.flatMap((r: any): LiveService[] => {
      const name = words(r?.name), place = r?.customerMenu;
      if (!ID.test(r?.id ?? "") || !name || !words(place?.home) || !words(place?.family)) return [];
      const row = { id: r.id, name, description: words(r.description, 2000), customerMenu: { home: place.home, family: place.family } } as unknown as MapService;
      const price = priceText(r.priceLabel);
      return [{ id: r.id, name, brand: serviceBrand({ ...row, brand: words(r.brand, 60) }), points: pointsOf(r.description), price, amount: amountOf(price), kind: isQuickVacuum(row) ? "wash" : serviceKind(row), supply: d.supply?.[r.id] === "stock" || d.supply?.[r.id] === "order" ? d.supply[r.id] : null }];
    });
  }).catch((e) => { menu = null; throw e; }));
}
/** Where a kind of work starts, in the words the menu uses. For a whole area: its lowest price. */
export function startsAt(list: readonly LiveService[], ...kinds: ServiceKind[]): string {
  const rows = list.filter((s) => kinds.includes(s.kind)), priced = rows.filter((s) => s.amount !== null).sort((a, b) => a.amount! - b.amount!);
  if (!rows.length) return "";
  if (!priced.length) return "Price after a look";
  const low = priced[0]!.price;
  return priced.length > 1 && !low.startsWith("From ") ? `From ${low}` : low;
}

export async function liveCars(): Promise<LiveCar[]> {
  const d = await read("listPublicCarListings", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ data: {} }) });
  if (!Array.isArray(d?.result?.listings)) throw new Error("not a list");
  return d.result.listings.flatMap((c: any): LiveCar[] => {
    const make = words(c?.make, 40), model = [words(c?.model, 60), words(c?.variant, 60)].filter(Boolean).join(" ");
    // A number plate never belongs on a public page, whichever box it was typed into.
    const plate = /\b[A-Z]{2}[\s-]?\d{1,2}[\s-]?[A-Z]{1,3}[\s-]?\d{3,4}\b/i;
    if (!ID.test(c?.id ?? "") || !["live", "reserved"].includes(c.status) || !make || !model || plate.test(`${make} ${model}`)) return [];
    const km = Number.isFinite(c.kmDriven) && c.kmDriven > 0 ? `${Math.round(c.kmDriven).toLocaleString("en-IN")} km` : "";
    const facts = [km, words(c.fuel, 24), words(c.gearbox, 24)].filter((f) => f && !plate.test(f)).map((f) => f[0]!.toUpperCase() + f.slice(1));
    const photo = reviewedPhotoUrl(c.photoUrl, c.id);
    return [{ id: c.id, name: `${make} ${model}`, year: Number.isInteger(c.year) ? String(c.year) : "", facts, reserved: c.status === "reserved", ...(photo ? { photo } : {}) }];
  });
}

export async function liveShelf(): Promise<Shelf> {
  const d = await read("getPublicStore");
  if (typeof d?.open !== "boolean" || !Array.isArray(d.products)) throw new Error("not a shelf");
  const items = d.products.flatMap((p: any): ShelfItem[] => {
    const name = words(p?.name, 120), price = priceText(p?.priceLabel);
    if (!ID.test(p?.id ?? "") || !name || !price) return [];
    const list = (v: unknown): any[] => (Array.isArray(v) ? v : []);
    return [{ id: p.id, name, price, department: words(p.department, 40), blurb: words(p.blurb, 400), fitted: p.fittedAtStudio === true, limited: Number.isInteger(p.limitedCount) ? p.limitedCount : null, soldOut: p.soldOut === true,
      facts: list(p.facts).map((f) => ({ label: words(f?.label, 60), value: words(f?.value) })).filter((f) => f.label && f.value),
      variants: list(p.variants).map((v) => ({ label: words(v?.label, 60), soldOut: v?.soldOut === true })).filter((v) => v.label) }];
  });
  return { open: d.open, items: d.open ? items : [] };
}
