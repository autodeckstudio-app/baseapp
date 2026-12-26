"use client";

// Products we order for a car, the shelf and the vendors. The server decides; nothing here is written directly.
import { httpsCallable } from "firebase/functions";
import { orderPayment, rulesInForce } from "@autodeck/core";
import type { Booking, BookingOrder, ProductStock, VehicleCategory, Vendor } from "@autodeck/core";
import { getVehicle } from "./bookings-service";
import { functions } from "./firebase";
import type { ServiceQuote } from "./quotes-service";
import { getStudioConfig } from "./studio-service";

/** Mirrors DeskOrder in functions/src/functions/order/ordersDesk.ts. */
export type DeskOrder = { bookingId: string; customerId: string; customerName: string; phone: string | null; hasApp: boolean; car: string; plate: string | null; order: BookingOrder; since: string; totalPaise: number; paidPaise: number };
export type OrdersDesk = { orders: DeskOrder[]; stock: ProductStock[]; vendors: Vendor[] };
export type OrderMove = { step: "ordered" | "received" | "unavailable"; expectedDate?: string } | { step: "new_day" | "problem"; expectedDate: string };
export type StockChange =
  | { do: "save"; cars?: number; tellMeAt?: number; vendorId?: string | null; costPaise?: number | null; lastDate?: string | null }
  | { do: "ordered"; cars: number; expectedDate?: string } | { do: "received"; cars: number } | { do: "stop" };
export type VendorInput = Pick<Vendor, "name" | "phone" | "brands" | "usualDays" | "active"> & { vendorId?: string };

export const getOrdersDesk = async (): Promise<OrdersDesk> => (await httpsCallable<object, OrdersDesk>(functions, "getOrdersDesk")({})).data;
export const moveOrderToCar = async (bookingId: string, vehicleId: string): Promise<void> => { await httpsCallable(functions, "updateProductOrder")({ bookingId, step: "car", vehicleId }); };
export const updateProductOrder = async (bookingId: string, serviceId: string, move: OrderMove): Promise<void> => { await httpsCallable(functions, "updateProductOrder")({ bookingId, serviceId, ...move }); };
/** An accepted price for work we must order: the customer pays half here, and it goes on the list to order. */
export async function orderAcceptedPrice(q: ServiceQuote, method: HalfPaid): Promise<string> {
  const [config, car] = await Promise.all([getStudioConfig(q.studioId), getVehicle(q.scope.vehicleId)]);
  if (!q.offer || !q.scope.serviceId || !config || !car?.category) throw new Error("This car has no size yet. Set it on the customer's page first.");
  const rules = rulesInForce(config), pay = orderPayment(q.offer.totalPaise, rules);
  return orderForCustomer({ serviceId: q.scope.serviceId, vehicleId: q.scope.vehicleId, vehicleCategory: car.category, studioId: q.studioId, idempotencyKey: `quote-order-${q.id}-${q.offer.revision}`, expectedTotalPaise: pay.totalPaise, expectedPayNowPaise: pay.payNowPaise, rulesVersion: rules.version, quote: { id: q.id, revision: q.offer.revision, termsVersion: q.offer.termsVersion }, counter: { customerId: q.customerId, method } });
}
/** The Office orders for a customer: half is taken now, in cash or by UPI. */
export type HalfPaid = "cash" | "upi_manual";
export type CounterOrder = { serviceId: string; extraServiceIds?: string[]; vehicleId: string; vehicleCategory: VehicleCategory; studioId: string; idempotencyKey: string; notes?: string; expectedTotalPaise: number; expectedPayNowPaise: number; rulesVersion: number; quote?: { id: string; revision: number; termsVersion: string }; counter: { customerId: string; method: HalfPaid } };
export const orderForCustomer = async (o: CounterOrder): Promise<string> => (await httpsCallable<CounterOrder, { booking: Booking }>(functions, "orderProduct")(o)).data.booking.id;
export const saveProductStock = async (serviceId: string, change: StockChange): Promise<void> => { await httpsCallable(functions, "saveProductStock")({ serviceId, ...change }); };
export const saveVendor = async (v: VendorInput): Promise<void> => { await httpsCallable(functions, "saveVendor")(v); };
