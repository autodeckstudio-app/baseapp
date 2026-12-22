"use client";
// Store, staff side. Every change goes through a Cloud Function (audit-logged); the app only shows and sends.
import { httpsCallable } from "firebase/functions";
import type { StoreDepartment, StoreFulfilment, StoreOrderLine, StoreOrderStatus, StoreProduct } from "@autodeck/core";
import { functions } from "./firebase";
import { skipIfOff } from "./backend-info";

export interface AdminStoreOrder {
  id: string; number: string; lines: StoreOrderLine[]; subtotalPaise: number; deliveryPaise: number; totalPaise: number;
  fulfilment: StoreFulfilment; address: string | null; fittingDay: string | null; note: string | null;
  status: StoreOrderStatus; paid: boolean; collectionCode: string; history: { status: StoreOrderStatus; at: string }[];
  createdAt: string; updatedAt: string; customerId: string; customerName: string | null; customerPhone: string | null;
}
export interface StoreSettingsView { open: boolean; deliveryPaise: number }
export interface StoreProductInput {
  productId?: string; name: string; department: StoreDepartment; blurb: string; pricePaise: number; active: boolean;
  variants: { id: string; label: string; stock: number }[]; fittedAtStudio?: boolean; facts?: { label: string; value: string }[]; sortOrder?: number;
}

export async function listStoreProducts(): Promise<{ settings: StoreSettingsView; products: StoreProduct[] }> {
  await skipIfOff("store");
  return (await httpsCallable<Record<string, never>, { settings: StoreSettingsView; products: StoreProduct[] }>(functions, "listStoreProducts")({})).data;
}
export async function saveStoreProduct(input: StoreProductInput): Promise<StoreProduct> {
  return (await httpsCallable<StoreProductInput, { product: StoreProduct }>(functions, "saveStoreProduct")(input)).data.product;
}
export async function saveStoreSettings(input: StoreSettingsView): Promise<StoreSettingsView> {
  return (await httpsCallable<StoreSettingsView, StoreSettingsView>(functions, "saveStoreSettings")(input)).data;
}
export async function listStoreOrders(): Promise<AdminStoreOrder[]> {
  await skipIfOff("store");
  return (await httpsCallable<Record<string, never>, { orders: AdminStoreOrder[] }>(functions, "listStoreOrders")({})).data.orders;
}
export async function updateStoreOrder(input: { orderId: string; status?: Exclude<StoreOrderStatus, "placed">; paid?: true; reason?: string }): Promise<void> {
  await httpsCallable(functions, "updateStoreOrder")(input);
}

/** True when the Store's server functions are not on this Firebase project yet: a callable that
 *  does not exist answers "not-found". The screen then says the Store is not open, not an error. */
export function storeNotLive(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  return code === "functions/not-found" || code === "functions/unimplemented";
}
export const STORE_NOT_OPEN = "The Store is not open yet. Items and orders will show here once it is switched on.";
