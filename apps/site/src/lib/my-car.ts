// The one thing the website remembers: which car you drive and its colour. It stays in this browser.
import { carLook, type CarLook } from "../../../../packages/core/src/car-shapes";
import { CAR_PAINTS, type CarPaint } from "../../../../packages/core/src/car-colours";
import type { PickedCar } from "./links";

export interface MyCar { make: string; model: string; year?: number; paint: CarPaint; /** False while we only show an example. */ picked: boolean }
const KEY = "autodeck.myCar.v1";
export const EXAMPLE: MyCar = { make: "Hyundai", model: "Creta", paint: "red", picked: false };
const listeners = new Set<(car: MyCar, before: MyCar) => void>();

function saved(): MyCar | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<MyCar> | null;
    const word = (x: unknown): x is string => typeof x === "string" && x.length > 0 && x.length < 40;
    if (!v || !word(v.make) || !word(v.model) || !CAR_PAINTS.includes(v.paint as CarPaint)) return null;
    return { make: v.make, model: v.model, paint: v.paint as CarPaint, picked: v.picked === true, ...(Number.isInteger(v.year) ? { year: v.year as number } : {}) };
  } catch { return null; }
}
let now: MyCar = saved() ?? EXAMPLE;
export const myCar = (): MyCar => now;
export function setMyCar(next: Partial<MyCar>): void {
  const before = now;
  now = { ...now, ...next };
  if (next.model && next.year === undefined) delete now.year;
  try { localStorage.setItem(KEY, JSON.stringify(now)); } catch { /* private window: the car lasts for this page */ }
  for (const f of listeners) f(now, before);
}
export const onMyCar = (f: (car: MyCar, before: MyCar) => void): void => { listeners.add(f); };
export const lookOf = (car: MyCar): CarLook => carLook({ make: car.make, model: car.model, year: car.year ?? null, color: car.paint });
export const paintName = (paint: CarPaint): string => paint[0]!.toUpperCase() + paint.slice(1);
/** Only a car the visitor picked goes to the app, never our example. */
export const carForApp = (car: MyCar): PickedCar | null => (car.picked ? { make: car.make, model: car.model, colour: paintName(car.paint) } : null);
