import { httpsCallable } from "firebase/functions";
import { collection, query, where, getDocs, doc, getDoc } from "firebase/firestore";
import { db, functions } from "./firebase";
import { COLLECTIONS } from "@autodeck/database";
import type { Customer, Vehicle, VehicleCategory, PriceBreakdown, PriceSnapshot } from "@autodeck/core";

export async function getVehiclesForCustomer(tenantId: string, ownerId: string): Promise<Vehicle[]> {
  const q = query(
    collection(db, COLLECTIONS.vehicles()),
    where("ownerId", "==", ownerId),
    where("tenantId", "==", tenantId),
  );
  const snap = await getDocs(q);
  // Client-side filter: null-equality would hide legacy cars predating the field.
  return snap.docs.map((d) => d.data() as Vehicle).filter((v) => !v.deletedAt);
}

interface CreateVehicleForCustomerInput {
  ownerId: string;
  registrationNumber: string;
  make: string;
  model: string;
  year: number;
  color: string;
  category?: VehicleCategory;
}
type CreateVehicleOutput = { vehicle: Vehicle };

export async function createVehicleForCustomer(input: CreateVehicleForCustomerInput): Promise<Vehicle> {
  const fn = httpsCallable<CreateVehicleForCustomerInput, CreateVehicleOutput>(functions, "createVehicle");
  const result = await fn(input);
  return result.data.vehicle;
}

/** A saved car with no size cannot be priced for several services: the size staff pick is saved on the car first. */
export async function saveCarSize(vehicleId: string, category: VehicleCategory): Promise<void> {
  await httpsCallable<{ vehicleId: string; category: VehicleCategory }, unknown>(functions, "updateVehicle")({ vehicleId, category });
}

type CalculateServicePriceInput = { serviceId: string; vehicleCategory: VehicleCategory; extraServiceIds?: string[] };
type CalculateServicePriceOutput = { breakdown: PriceBreakdown; snapshot: PriceSnapshot };

// Reuses the exact same pricing engine as bookings — never computed client-side.
export async function previewServicePrice(
  serviceId: string,
  vehicleCategory: VehicleCategory,
  extraServiceIds: string[] = [],
): Promise<CalculateServicePriceOutput> {
  const fn = httpsCallable<CalculateServicePriceInput, CalculateServicePriceOutput>(
    functions,
    "calculateServicePrice",
  );
  const result = await fn({ serviceId, vehicleCategory, ...(extraServiceIds.length ? { extraServiceIds } : {}) });
  return result.data;
}

/** None on the shelf: half is paid in cash now and it goes on the Office's list to order. The time is picked once it is here. */
export async function orderForWalkin(input: { serviceId: string; extraServiceIds?: string[]; vehicleId: string; vehicleCategory: VehicleCategory; studioId: string; idempotencyKey: string; notes?: string; expectedTotalPaise: number; expectedPayNowPaise: number; rulesVersion: number; counter: { customerId: string; method: "cash" } }): Promise<void> {
  await httpsCallable(functions, "orderProduct")(input);
}

// createWalkinJob already exists in studio-service.ts — reused from there,
// not duplicated here.

/** New walk-in customer by email. Returns the existing customer if that email already has a login. */
type WalkinIntakeResult =
  | { existingAccount: true }
  | { existingAccount: false; customerId: string; alreadyRegistered: boolean };

export async function registerWalkinCustomer(input: { name: string; email?: string; phone?: string }): Promise<{ customer: Customer; created: boolean }> {
  const fn = httpsCallable<typeof input, WalkinIntakeResult>(functions, "createWalkinCustomer");
  const result = (await fn(input)).data;
  if (result.existingAccount) {
    // Flat by design: the counter learns only that this email already has an app account.
    throw new Error("This email already has an AutoDeck account. Find them by name, phone or plate instead.");
  }
  const snap = await getDoc(doc(db, COLLECTIONS.customers(), result.customerId));
  if (!snap.exists()) throw new Error("Registration did not complete. Please try again.");
  return { customer: snap.data() as Customer, created: !result.alreadyRegistered };
}

/**
 * Issues the one-time counter claim code for an UNCLAIMED staged record.
 * The code is returned ONCE here and never stored client-side; show it to
 * the customer in person. Reissues revoke the previous code and are capped.
 */
export async function issueClaimCode(customerId: string): Promise<{ code: string; expiresAt: string }> {
  const fn = httpsCallable<{ customerId: string }, { code: string; expiresAt: string }>(functions, "issueClaimCode");
  return (await fn({ customerId })).data;
}

