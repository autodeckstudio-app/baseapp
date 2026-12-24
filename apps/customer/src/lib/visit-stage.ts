// What the scene of a visit shows, from the visit's own status. Pure: the list and the visit page share it.
export type VisitPicture = "none" | "booked" | "live" | "covered" | "lit";

/** How far the light has moved along the car: only as far as the studio has recorded. */
const REACHED: Record<string, number> = { PENDING_VEHICLE: 0, STANDBY: 0.06, VEHICLE_RECEIVED: 0.14, IN_PROGRESS: 0.5, QUALITY_CHECK: 0.82, READY_FOR_DELIVERY: 1, DELIVERED: 1 };
export const lightReached = (status: string): number => REACHED[status] ?? 0;

/** Whole minutes until the time the studio set, or null when there is none, it has passed, or it is over two hours away. */
export function minutesLeft(estimatedEndAt: string | null | undefined, now = Date.now()): number | null {
  if (!estimatedEndAt) return null;
  const m = Math.ceil((Date.parse(estimatedEndAt) - now) / 60_000);
  return Number.isFinite(m) && m > 0 && m <= 120 ? m : null;
}

/** The short names under the tube. */
export const VISIT_STEPS = ["Arrived", "Working", "Checking", "Ready"] as const;

const KEY = "autodeck.unveiled.";
type Store = { getItem(k: string): string | null; setItem(k: string, v: string): void };
const store = (): Store | undefined => (globalThis as { localStorage?: Store }).localStorage;
/** The cover comes off once per visit; after that the car is shown as it is. */
export function wasUnveiled(id: string): boolean { try { return store()?.getItem(KEY + id) === "1"; } catch { return false; } }
export function rememberUnveiled(id: string): void { try { store()?.setItem(KEY + id, "1"); } catch { /* private mode: it can be pulled again */ } }
