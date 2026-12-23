// Store calls. Prices, stock and the delivery charge come from the server; the app only shows them.
import { httpsCallable } from "firebase/functions";
import type { StoreDepartment, StoreFulfilment, StoreOrder } from "@autodeck/core";
import { functions } from "./firebase";

export interface StoreItemView {
  id: string; name: string; department: StoreDepartment; blurb: string; pricePaise: number; fittedAtStudio: boolean;
  facts: { label: string; value: string }[]; limitedCount: number | null;
  variants: { id: string; label: string; soldOut: boolean }[];
}
export interface StoreCatalogueView { open: boolean; deliveryPaise: number | null; products: StoreItemView[] }
export interface StoreOrderView extends Pick<StoreOrder,
  "id" | "number" | "channel" | "lines" | "subtotalPaise" | "discountPaise" | "deliveryPaise" | "totalPaise" | "fulfilment" | "address" | "fittingDay" | "note" | "status" | "paid" | "collectionCode" | "history" | "createdAt" | "updatedAt"> {
  exchangeOf: NonNullable<StoreOrder["exchangeOf"]> | null; giftNote: string | null; invoiceId: string | null; invoiceNumber: string | null;
  refundedPaise: number; exchangeUntil: string | null; cancelsAt: string | null;
}
export interface PlaceStoreOrderInput {
  lines: { productId: string; variantId: string; quantity: number }[];
  fulfilment: StoreFulfilment; address?: string; fittingDay?: string; note?: string; giftNote?: string; clientKey: string;
}

export async function getStoreCatalogue(): Promise<StoreCatalogueView> {
  return (await httpsCallable<Record<string, never>, StoreCatalogueView>(functions, "getStoreCatalogue")({})).data;
}
export async function placeStoreOrder(input: PlaceStoreOrderInput): Promise<StoreOrderView> {
  return (await httpsCallable<PlaceStoreOrderInput, { order: StoreOrderView }>(functions, "placeStoreOrder")(input)).data.order;
}
export async function listMyStoreOrders(): Promise<StoreOrderView[]> {
  return (await httpsCallable<Record<string, never>, { orders: StoreOrderView[] }>(functions, "listMyStoreOrders")({})).data.orders;
}
export async function cancelStoreOrder(orderId: string): Promise<StoreOrderView> {
  return (await httpsCallable<{ orderId: string }, { order: StoreOrderView }>(functions, "cancelStoreOrder")({ orderId })).data.order;
}

/** The server's message when it has one in plain words, else a general line. */
export function storeErrorText(e: unknown): string {
  const m = e instanceof Error ? e.message.replace(/^[A-Za-z-]+\/[a-z-]+:?\s*/, "") : "";
  return m && m.length < 160 && !/internal|INTERNAL/.test(m) ? m : "Couldn't reach the studio. Check your connection and try again.";
}
