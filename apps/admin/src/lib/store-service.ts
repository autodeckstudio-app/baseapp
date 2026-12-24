"use client";
// Store, staff side. Every change goes through a Cloud Function (audit-logged); the app only shows and sends.
import { httpsCallable } from "firebase/functions";
import type { StoreLineInput, StoreOrder, StoreOrderStatus, StorePayMethod, StoreProduct, StoreRefundReason } from "@autodeck/core";
import { functions } from "./firebase";
import { skipIfOff } from "./backend-info";

/** An order as listStoreOrders sends it: the stored record less its internal ids, plus who bought it. */
export interface AdminStoreOrder extends Pick<StoreOrder,
  "id" | "number" | "channel" | "lines" | "subtotalPaise" | "discountPaise" | "discountReason" | "deliveryPaise" | "totalPaise" | "fulfilment" | "address" | "fittingDay" | "note" | "status" | "paid" | "collectionCode" | "history" | "createdAt" | "updatedAt" | "customerId"> {
  exchangeOf: NonNullable<StoreOrder["exchangeOf"]> | null; giftNote: string | null; fittingJobId: string | null;
  invoiceId: string | null; invoiceNumber: string | null; refundedPaise: number; refunds: NonNullable<StoreOrder["refunds"]>;
  exchangeUntil: string | null; cancelsAt: string | null; customerName: string | null; customerPhone: string | null;
}
/** A car booked in or on the floor that could have the part fitted. */
export interface FittingVisit { jobId: string; customerId: string; label: string }
export interface StoreSettingsView { open: boolean; deliveryPaise: number }
export interface StoreProductInput extends Pick<StoreProduct, "name" | "department" | "blurb" | "pricePaise" | "active" | "fittedAtStudio" | "facts" | "limitedCount" | "sortOrder"> {
  productId?: string;
  variants: { id: string; label: string; openingStock?: number; sku?: string; barcode?: string }[];
}
export interface StorePayInput { method: StorePayMethod; reference?: string }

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
export async function listStoreOrders(): Promise<{ orders: AdminStoreOrder[]; visits: FittingVisit[] }> {
  await skipIfOff("store");
  return (await httpsCallable<Record<string, never>, { orders: AdminStoreOrder[]; visits: FittingVisit[] }>(functions, "listStoreOrders")({})).data;
}
const send = async <I>(name: string, input: I): Promise<AdminStoreOrder> => (await httpsCallable<I, { order: AdminStoreOrder }>(functions, name)(input)).data.order;

export const updateStoreOrder = (input: { orderId: string; status?: Exclude<StoreOrderStatus, "placed">; payment?: StorePayInput; reason?: string }) => send("updateStoreOrder", input);
export const linkStoreOrderToJob = (input: { orderId: string; jobId: string | null }) => send("linkStoreOrderToJob", input);
export const createCounterSale = (input: {
  lines: StoreLineInput[]; customerId?: string; buyerName?: string; buyerPhone?: string; discountPaise?: number; discountReason?: string; payment?: StorePayInput; clientKey: string;
}) => send("createCounterSale", input);
export const exchangeStoreItem = (input: StoreLineInput & { orderId: string; unused: true; lines: StoreLineInput[]; payment?: StorePayInput; clientKey: string }) => send("exchangeStoreItem", input);
export const refundStoreOrder = (input: { orderId: string; reason: StoreRefundReason; note: string; lines?: StoreLineInput[]; clientKey: string }) => send("refundStoreOrder", input);

/** One key per form, kept across retries, so a lost answer never sells or refunds twice. */
export const newClientKey = () => crypto.randomUUID();

/** True when the Store is switched off: its server functions answer "not open yet", or are not on this
 *  Firebase project at all. The screen then says the Store is not open, not an error. */
export function storeNotLive(e: unknown): boolean {
  const { code, message } = (e ?? {}) as { code?: unknown; message?: unknown };
  if (code === "functions/failed-precondition") return typeof message === "string" && message.includes("store is not open");
  return code === "functions/not-found" || code === "functions/unimplemented";
}
export const STORE_NOT_OPEN = "The Store is not open yet. Items and orders will show here once it is switched on.";
