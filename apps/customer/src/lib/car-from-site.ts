/**
 * The car somebody picked on autodeck.in. The website adds it to its links (?carMake=&carModel=&carColour=), so
 * "Add a car" can start with it filled in and nobody types it twice. It is a hint only: the customer still checks
 * it and saves. Kept in this browser for TTL_MS.
 */
const KEY = "autodeck.carFromSite.v1";
const TTL_MS = 7 * 24 * 60 * 60 * 1000;
const PARAMS = ["carMake", "carModel", "carColour"] as const;

export type CarFromSite = { make: string; model: string; colour: string };
type Win = { location?: { search: string }; localStorage?: Storage };

const win = (): Win | null => (globalThis as { window?: Win }).window ?? null;
function store(): Storage | null { try { return win()?.localStorage ?? null; } catch { return null; } }
/** Letters, digits and the few signs car names use. Anything else is not a car name. */
const name = (v: unknown): string => (typeof v === "string" && /^[\p{L}\p{N}][\p{L}\p{N} .+&'()/-]{0,39}$/u.test(v.trim()) ? v.trim() : "");

/** The query without the picked car: "?home=paint&carMake=Tata" gives "?home=paint". */
export function withoutCar(search: string): string {
  const params = new URLSearchParams(search);
  for (const p of PARAMS) params.delete(p);
  const rest = params.toString();
  return rest ? `?${rest}` : "";
}

export function captureCarFromSite(now: number = Date.now()): void {
  const params = new URLSearchParams(win()?.location?.search ?? "");
  const car: CarFromSite = { make: name(params.get("carMake")), model: name(params.get("carModel")), colour: name(params.get("carColour")) };
  if (car.make && car.model) { try { store()?.setItem(KEY, JSON.stringify({ ...car, at: now })); } catch { /* storage blocked: they pick it again */ } }
}

export function carFromSite(now: number = Date.now()): CarFromSite | null {
  try {
    const v = JSON.parse(store()?.getItem(KEY) ?? "null") as (CarFromSite & { at?: unknown }) | null;
    if (!v || typeof v.at !== "number" || v.at > now + 60_000 || now - v.at > TTL_MS) return null;
    const car = { make: name(v.make), model: name(v.model), colour: name(v.colour) };
    return car.make && car.model ? car : null;
  } catch { return null; }
}

/** After a car is saved the hint has done its work. */
export function clearCarFromSite(): void { try { store()?.removeItem(KEY); } catch { /* ignore */ } }

// Runs when the root layout imports this module, before the router and the sign-in guard read the address.
captureCarFromSite();
