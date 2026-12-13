// Referral (owner, 10 Dec 2026): a friend's first wash booked with a sharer's code is free; every rule is server side.
import { it, expect } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import { referralCodeFor } from "@autodeck/core";
import { createBooking } from "../../functions/booking/createBooking.js";
import { getMyReferralCode } from "../../functions/customer/referral.js";

const db = getFirestore();
let sequence = 0;

async function fixture(category = "washing") {
  if (!process.env["FIRESTORE_EMULATOR_HOST"]?.startsWith("127.0.0.1:") || !process.env["GCLOUD_PROJECT"]?.startsWith("demo-")) throw Error("Local demo emulator required");
  const id = `ref-${Date.now()}-${sequence++}`, tenantId = id, studioId = `s-${id}`, serviceId = `svc-${id}`;
  const sharer = { customerId: `cs-${id}`, uid: `us-${id}` }, friend = { customerId: `cf-${id}`, uid: `uf-${id}`, vehicleId: `vf-${id}` };
  for (const p of [sharer, friend]) await db.collection("customers").doc(p.customerId).set({ id: p.customerId, authUid: p.uid, tenantId, deletedAt: null });
  await db.collection("vehicles").doc(friend.vehicleId).set({ id: friend.vehicleId, tenantId, ownerId: friend.customerId, registrationNumber: "SYNTHETIC", make: "Fixture", model: "Fixture", year: 2026, color: "White", photoUrl: null });
  await db.collection("services").doc(serviceId).set({ id: serviceId, tenantId, active: true, name: "Synthetic wash", category, basePrice: 100000, vehicleCategoryPricing: [], estimatedDurationMinutes: 60, requiredBayType: "wash", priceOnRequest: false });
  await db.collection("studioConfig").doc(studioId).set({ studioId, tenantId, timezone: "Asia/Kolkata", currency: "INR", taxRatePercent: 0, holidays: [], bays: [{ id: `bay-${id}`, active: true, bayType: "wash" }], operatingHours: Array.from({ length: 7 }, (_, dayOfWeek) => ({ dayOfWeek, open: "09:00", close: "19:00", closed: false })) });
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const auth = (uid: string) => ({ uid, token: { role: "customer", tenantId, studioId: null } });
  const code = referralCodeFor(sharer.uid);
  const book = (referralCode: string | undefined, time = "12:00", key = `k-${id}-${time}`, payMode: "studio" | "online" = "studio") => createBooking.run({ auth: auth(friend.uid), data: { serviceId, studioId, vehicleId: friend.vehicleId, vehicleCategory: "sedan", scheduledDate: tomorrow, scheduledTime: time, idempotencyKey: key, payMode, advanceFlowVersion: 1, ...(referralCode ? { referralCode } : {}) } } as never) as Promise<{ booking: { id: string } }>;
  return { id, tenantId, sharer, friend, code, book, register: () => getMyReferralCode.run({ auth: auth(sharer.uid), data: {} } as never) as Promise<{ code: string }> };
}

const bookingIdOf = (r: { booking: { id: string } }) => r.booking.id;

it("a registered friend's code makes the friend's first wash free, once, with an audit record", async () => {
  const s = await fixture();
  expect((await s.register()).code).toBe(s.code);
  expect((await s.register()).code).toBe(s.code); // repeat safe
  const r = await s.book(s.code);
  const booking = (await db.collection("bookings").doc(bookingIdOf(r)).get()).data()!;
  expect(booking["totalAmount"]).toBe(0);
  expect(booking["referral"]).toMatchObject({ referrerId: s.sharer.customerId });
  const redemption = (await db.collection("referralRedemptions").doc(`${s.tenantId}__${s.friend.customerId}`).get()).data()!;
  expect(redemption).toMatchObject({ code: s.code, referrerId: s.sharer.customerId, friendId: s.friend.customerId, status: "redeemed" });
  const audit = await db.collection("auditLog").where("action", "==", "referral.redeemed").where("entityId", "==", bookingIdOf(r)).get();
  expect(audit.size).toBe(1);
  // A second booking with the code is refused: first booking only.
  await expect(s.book(s.code, "15:00")).rejects.toMatchObject({ code: "failed-precondition" });
});

it("an unregistered code, the sharer's own code and a non-wash service are refused with nothing written", async () => {
  const s = await fixture();
  await expect(s.book(s.code)).rejects.toMatchObject({ code: "not-found" });
  const own = await fixture();
  await own.register();
  await expect(createBooking.run({ auth: { uid: own.sharer.uid, token: { role: "customer", tenantId: own.tenantId, studioId: null } }, data: { referralCode: own.code } } as never)).rejects.toBeTruthy();
  const coat = await fixture("ceramic");
  await coat.register();
  await expect(coat.book(coat.code)).rejects.toMatchObject({ code: "failed-precondition" });
  for (const f of [s, coat]) expect((await db.collection("referralRedemptions").doc(`${f.tenantId}__${f.friend.customerId}`).get()).exists).toBe(false);
});

it("a customer who already booked before cannot use a friend's code", async () => {
  const s = await fixture();
  await s.register();
  // Washes are paid in full online (13 Dec 2026), so the earlier booking pays online.
  await s.book(undefined, "10:00", undefined, "online");
  await expect(s.book(s.code, "15:00")).rejects.toMatchObject({ code: "failed-precondition" });
});

it("after the free booking is cancelled the friend can use the code again", async () => {
  const s = await fixture();
  await s.register();
  const first = bookingIdOf(await s.book(s.code));
  await db.collection("bookings").doc(first).update({ status: "CANCELLED" });
  const again = bookingIdOf(await s.book(s.code, "15:00"));
  expect((await db.collection("bookings").doc(again).get()).data()!["totalAmount"]).toBe(0);
  expect((await db.collection("referralRedemptions").doc(`${s.tenantId}__${s.friend.customerId}`).get()).data()!["bookingId"]).toBe(again);
});
