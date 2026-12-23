import type { Booking, ServiceJob } from "@autodeck/core";

/**
 * Visits already on the phone.
 *
 * Home and Bookings keep live lists of the customer's bookings and visits. When
 * the customer taps "Track", the visit page used to wait for two network reads
 * in a row (the booking, then its visit) before it could say where the car is.
 * Those lists already hold that answer, so they leave a copy here and the visit
 * page shows the stage at once while its own live reads catch up.
 *
 * Memory only: nothing is written to disk, and a different signed-in customer
 * never sees another customer's copy (the owner key must match).
 */
type Store = { owner: string; bookings: Map<string, Booking>; jobs: Map<string, ServiceJob> };

let store: Store | null = null;

export function visitOwner(tenantId: string | null | undefined, customerKey: string | null | undefined): string | null {
  return tenantId && customerKey ? `${tenantId}|${customerKey}` : null;
}

function storeFor(owner: string): Store {
  if (!store || store.owner !== owner) store = { owner, bookings: new Map(), jobs: new Map() };
  return store;
}

export function rememberVisits(owner: string | null, rows: { bookings?: readonly Booking[] | null; jobs?: readonly ServiceJob[] | null }): void {
  if (!owner) return;
  const s = storeFor(owner);
  for (const b of rows.bookings ?? []) if (b?.id) s.bookings.set(b.id, b);
  for (const j of rows.jobs ?? []) if (j?.id) s.jobs.set(j.id, j);
}

export type VisitPeek = { booking: Booking; job: ServiceJob | null };

/**
 * The last known booking and visit for a link id (a booking id, or a walk-in's job id).
 * `fromJob` turns a walk-in visit into its booking view (the page passes job-service's bookingFromJob;
 * it is passed in so this file stays free of Firebase and loads in any test).
 */
export function peekVisit(owner: string | null, routeId: string | null | undefined, fromJob: (job: ServiceJob) => Booking): VisitPeek | null {
  if (!owner || !routeId || !store || store.owner !== owner) return null;
  let job: ServiceJob | null = null;
  for (const j of store.jobs.values()) if (j.bookingId === routeId) { job = j; break; }
  const booking = store.bookings.get(routeId) ?? null;
  if (booking) return { booking, job };
  const walkIn = store.jobs.get(routeId);
  if (walkIn) return { booking: fromJob(walkIn), job: walkIn };
  return null;
}

/** Everything remembered for this customer, for screens that only suggest and must not add reads of their own. */
export function rememberedVisits(owner: string | null): { bookings: Booking[]; jobs: ServiceJob[] } {
  if (!owner || store?.owner !== owner) return { bookings: [], jobs: [] };
  return { bookings: [...store.bookings.values()], jobs: [...store.jobs.values()] };
}

/** Sign-out, or a test: drop every copy. */
export function forgetVisits(): void {
  store = null;
}
