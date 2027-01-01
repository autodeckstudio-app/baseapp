// What the studio world behind the app should show right now. Pages say what they want while they are open; the world
// itself (world.ts) arrives a moment later and catches up. Nothing here needs a screen, so it can be tested.
import type { Scene, World } from "./world";

type Wish = { rank: number; scene: Partial<Scene> };
const wishes = new Map<symbol, Wish>();
let world: World | null = null, queued = false, car: string | null = null, side: 1 | -1 | 0 = 0, sideAt = 0, scrolled = 0;
let ahead: Partial<Scene> | null = null;
const REST: Scene = { spot: "quiet", park: "stage", light: 1, hour: null, reached: 0, dim: 0.82 };
const CAR_KEY = "autodeck.world.car";
type Box = { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void };
const box = (): Box | null => { try { return (globalThis as { localStorage?: Box }).localStorage ?? null; } catch { return null; } };

/** The last page to speak wins, but a page's own wish always beats the plain frame it stands in. */
export function wantedScene(): Scene {
  const sorted = [...wishes.values()].map((w, i) => ({ ...w, i })).sort((a, b) => a.rank - b.rank || a.i - b.i);
  return { ...sorted.reduce<Scene>((s, w) => ({ ...s, ...w.scene }), REST), ...ahead };
}
function flush(): void {
  queued = false;
  // Between two pages nobody speaks for a moment: stay where we are.
  if (!world || !wishes.size) return;
  const s = wantedScene();
  world.go({ ...s, dim: Math.min(0.86, (s.dim ?? 0) + Math.min(0.62, scrolled / 620)) });
  world.lift(Math.min(scrolled * 0.7, 900));
}
const soon = () => { if (!queued) { queued = true; queueMicrotask(flush); } };

/** A tap is answered at once: the camera sets off while the next page is still being made. That page's own wish takes over. */
export function headFor(spot: Scene["spot"]): void {
  const mine = ahead = { spot }; soon();
  setTimeout(() => { if (ahead === mine) { ahead = null; soon(); } }, 1500);
}
/** Returns how to take the wish back. */
export function wish(scene: Partial<Scene>, rank = 1): () => void {
  const key = Symbol("page"); wishes.set(key, { rank, scene }); ahead = null; soon();
  return () => { wishes.delete(key); soon(); };
}
export function pageScrolled(y: number): void { const to = Math.max(0, y); if (Math.abs(to - scrolled) < 1) return; scrolled = to; soon(); }
export const scrolledNow = (): number => scrolled;
/** The next car comes in from the side the finger pulled it from. */
export function turnTo(step: 1 | -1): void { side = step; sideAt = Date.now(); }

export const lastCar = (): string | null => { const s = box()?.getItem(CAR_KEY) ?? null; return s?.startsWith("/cars/") ? s : null; };
export function showCar(src: string | null): void {
  if (src === car) return;
  car = src;
  // Only our own pictures are remembered, never a customer's photo.
  try { if (src?.startsWith("/cars/")) box()?.setItem(CAR_KEY, src); } catch { /* storage full */ }
  world?.car(src ? { src, from: Date.now() - sideAt < 1500 ? side : 0 } : null);
}
export function forgetCar(): void { box()?.removeItem(CAR_KEY); showCar(null); }
export const hasCar = (): boolean => car !== null;
export const sweepCar = (): void => world?.sweep();
/** Something on the page that stands at a place in the hall. */
export function pinTo(el: HTMLElement, at: readonly [number, number, number] | "car", scroll: () => number): () => void {
  let off = world?.pin(el, at, scroll) ?? null, gone = false;
  const late = () => { if (!gone) off ??= world?.pin(el, at, scroll) ?? null; };
  waiting.add(late);
  return () => { gone = true; waiting.delete(late); off?.(); };
}
const waiting = new Set<() => void>();

export function joinWorld(w: World | null): void {
  world = w;
  if (!w) return;
  if (car) w.car({ src: car, from: 0 });
  flush(); for (const f of waiting) f();
}
