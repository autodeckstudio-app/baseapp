// Full payment (owner, 13 Dec 2026): washes and detailing are paid in full online.
// Other services and staff bookings at the counter may still reserve with the 20% advance.
import { it, expect } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import { createBooking } from "../../functions/booking/createBooking.js";

const db = getFirestore();
let sequence = 0;

async function fixture(category: string, bayType: "wash" | "protection" | "general") {
  if (!process.env["FIRESTORE_EMULATOR_HOST"]?.startsWith("127.0.0.1:") || !process.env["GCLOUD_PROJECT"]?.startsWith("demo-")) throw Error("Local demo emulator required");
  const id = `fp-${Date.now()}-${sequence++}`, tenantId = id, studioId = `s-${id}`, serviceId = `svc-${id}`;
  const customer = { customerId: `c-${id}`, uid: `u-${id}`, vehicleId: `v-${id}` };
  await db.collection("customers").doc(customer.customerId).set({ id: customer.customerId, authUid: customer.uid, tenantId, deletedAt: null });
  await db.collection("vehicles").doc(customer.vehicleId).set({ id: customer.vehicleId, tenantId, ownerId: customer.customerId, registrationNumber: "SYNTHETIC", make: "Fixture", model: "Fixture", year: 2026, color: "White", photoUrl: null });
  await db.collection("services").doc(serviceId).set({ id: serviceId, tenantId, active: true, name: "Synthetic service", category, basePrice: 100000, vehicleCategoryPricing: [], estimatedDurationMinutes: 60, requiredBayType: bayType, priceOnRequest: false });
  await db.collection("studioConfig").doc(studioId).set({ studioId, tenantId, timezone: "Asia/Kolkata", currency: "INR", taxRatePercent: 0, holidays: [], bays: [{ id: `bay-${id}`, active: true, bayType }], operatingHours: Array.from({ length: 7 }, (_, dayOfWeek) => ({ dayOfWeek, open: "09:00", close: "19:00", closed: false })) });
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const book = (payMode: "studio" | "online", time = "12:00") =>
    createBooking.run({ auth: { uid: customer.uid, token: { role: "customer", tenantId, studioId: null } }, data: { serviceId, studioId, vehicleId: customer.vehicleId, vehicleCategory: "sedan", scheduledDate: tomorrow, scheduledTime: time, idempotencyKey: `k-${id}-${payMode}-${time}`, payMode, advanceFlowVersion: 1 } } as never) as Promise<{ booking: { id: string } }>;
  return { tenantId, book };
}

it("a customer cannot reserve a wash with the 20% advance, and nothing is written", async () => {
  const s = await fixture("washing", "wash");
  await expect(s.book("studio")).rejects.toThrow(/paid in full/);
  expect((await db.collection("bookings").where("tenantId", "==", s.tenantId).get()).size).toBe(0);
});

it("a customer can pay a wash in full online", async () => {
  const s = await fixture("washing", "wash");
  const r = await s.book("online");
  expect(r.booking.id).toBeTruthy();
});

it.each([["coating", "protection"], ["garage", "general"]] as const)("%s can be reserved with the 20%% advance", async (category, bay) => {
  const s = await fixture(category, bay);
  const r = await s.book("studio");
  expect(r.booking.id).toBeTruthy();
});
