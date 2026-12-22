// Store orders at the studio counter. Every change goes through a Cloud Function (audit-logged).
import { httpsCallable } from "firebase/functions";
import type { StoreFulfilment, StoreOrderLine, StoreOrderStatus } from "@autodeck/core";
import { functions } from "./firebase";
import { skipIfOff } from "./backend-info";

export interface CounterOrder {
  id: string; number: string; lines: StoreOrderLine[]; totalPaise: number;
  fulfilment: StoreFulfilment; address: string | null; fittingDay: string | null; note: string | null;
  status: StoreOrderStatus; paid: boolean; collectionCode: string; createdAt: string;
  customerName: string | null; customerPhone: string | null;
}

export type CounterStep = Exclude<StoreOrderStatus, "placed">;

const OPEN: ReadonlySet<StoreOrderStatus> = new Set(["placed", "packed", "ready", "out_for_delivery"]);

export async function listCounterOrders(): Promise<CounterOrder[]> {
  await skipIfOff("store");
  return (await httpsCallable<Record<string, never>, { orders: CounterOrder[] }>(functions, "listStoreOrders")({})).data.orders;
}

export async function moveCounterOrder(input: { orderId: string; status?: CounterStep; paid?: true }): Promise<void> {
  await httpsCallable(functions, "updateStoreOrder")(input);
}

/** Open orders, oldest first so the counter serves them in turn. A typed code, order number, name or phone narrows the list. */
export function counterQueue(orders: CounterOrder[], search: string): CounterOrder[] {
  const q = search.trim().toLowerCase().replace(/^ad-s-/, "");
  const digits = q.replace(/\D/g, "");
  const matches = (o: CounterOrder) => !q
    || o.collectionCode === q
    || o.number.toLowerCase().endsWith(q)
    || (o.customerName ?? "").toLowerCase().includes(q)
    || (digits.length >= 4 && (o.customerPhone ?? "").replace(/\D/g, "").endsWith(digits));
  return orders.filter((o) => OPEN.has(o.status) && matches(o)).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/** Plain words for a failed counter action. */
export function counterErrorText(err: unknown): string {
  const m = err instanceof Error ? err.message : "";
  if (/Take the payment first|is cancelled|is paid|cannot move/i.test(m)) return m.replace(/^.*?: /, "");
  return "That did not go through. Refresh and try again.";
}

/** True when the Store's server functions are not on this Firebase project yet: a callable that
 *  does not exist answers "not-found". The screen then says the Store is not open, not an error. */
export function storeNotLive(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  return code === "functions/not-found" || code === "functions/unimplemented";
}
export const STORE_NOT_OPEN = "The Store is not open yet. Items and orders will show here once it is switched on.";
