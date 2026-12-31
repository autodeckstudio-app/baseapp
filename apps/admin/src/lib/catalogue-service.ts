"use client";
import { alignedCustomerServices } from "@autodeck/core";

import { httpsCallable } from "firebase/functions";
import type { PriceBreakdown, PriceSnapshot, Service, ServiceCategory, Supply, VehicleCategory } from "@autodeck/core";
import { functions } from "./firebase";

export async function getServiceCatalogue(category?: ServiceCategory): Promise<Service[]> {
  const fn = httpsCallable<{ category?: ServiceCategory }, { services: Service[] }>(
    functions,
    "getServiceCatalogue",
  );
  const result = await fn(category !== undefined ? { category } : {});
  return alignedCustomerServices(result.data.services).filter(s=>s.catalogueEntryKind!=='enquiry');
}

/** What must be ordered first: counted products with none free. Everything else is booked for a time. */
export async function mustOrderIds(): Promise<string[]> {
  const { supply } = (await httpsCallable<object, { supply?: Record<string, Supply> }>(functions, "getServiceCatalogue")({})).data;
  return Object.keys(supply ?? {}).filter((id) => supply?.[id] === "order");
}

// The callable returns active services only. Hidden ones are read directly so the
// owner can bring them back (Firestore rules allow tenant-scoped reads).
export async function getServicesIncludingHidden(): Promise<Service[]> {
  const fn = httpsCallable<{includeInactive:boolean},{services:Service[]}>(functions,"getServiceCatalogue");
  return (await fn({includeInactive:true})).data.services;
}

// Reuses the server-side pricing engine - the admin app never computes prices itself.
export async function calculateServicePrice(
  serviceId: string,
  vehicleCategory: VehicleCategory,
): Promise<{ breakdown: PriceBreakdown; snapshot: PriceSnapshot }> {
  const fn = httpsCallable<
    { serviceId: string; vehicleCategory: VehicleCategory },
    { breakdown: PriceBreakdown; snapshot: PriceSnapshot }
  >(functions, "calculateServicePrice");
  const result = await fn({ serviceId, vehicleCategory });
  return result.data;
}

