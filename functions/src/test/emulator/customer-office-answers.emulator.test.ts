import { it, expect } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import type { AuditLog } from "@autodeck/core";
import { buildNotification } from "../../lib/notification-events.js";

// Every office answer reaches the customer: papers, new times, prices, store orders, listings, protections.
const db = getFirestore();
let n = 0;

async function fixture() {
  if (!process.env["FIRESTORE_EMULATOR_HOST"] || !process.env["GCLOUD_PROJECT"]?.startsWith("demo-")) throw Error("Local demo emulator required");
  const id = `coa-${Date.now()}-${n++}`, tenantId = id, cust = `cust-${id}`;
  await db.collection("vehicles").doc(`v-${id}`).set({ id: `v-${id}`, tenantId, ownerId: cust, make: "Tata", model: "Nexon", registrationNumber: "GJ01AB1234" });
  await db.collection("bookings").doc(`b-${id}`).set({ id: `b-${id}`, tenantId, customerId: cust, studioId: "studio-ahmedabad", vehicleId: `v-${id}`, status: "CONFIRMED", scheduledAt: "2026-12-20T05:30:00.000Z" });
  await db.collection("papers").doc(`p-${id}`).set({ id: `p-${id}`, tenantId, customerId: cust, vehicleId: `v-${id}`, kind: "RC" });
  await db.collection("storeOrders").doc(`o-${id}`).set({ id: `o-${id}`, tenantId, number: "AD-S-9", fulfilment: "deliver", lines: [] });
  await db.collection("carListings").doc(`l-${id}`).set({ id: `l-${id}`, tenantId, sellerId: cust, rejectionReason: "Add a clear front photo." });
  const log = (action: string, entityType: string, entityId: string, extra: Record<string, unknown> = {}) =>
    ({ id: `log-${id}-${action}`, tenantId, action, entityType, entityId, performedBy: "admin", performedByRole: "admin", studioId: null, before: null, after: null, metadata: {}, createdAt: new Date().toISOString(), ...extra }) as unknown as AuditLog;
  return { id, cust, log };
}

it("tells the customer when a document is checked or not accepted, and opens the car", async () => {
  const s = await fixture();
  const ok = await buildNotification(db, s.log("paper.reviewed", "paper", `p-${s.id}`, { after: { status: "VERIFIED" } }));
  expect(ok).toMatchObject({ userId: s.cust, type: "paper_verified", title: "RC book checked", entityType: "Vehicle", entityId: `v-${s.id}` });
  const no = await buildNotification(db, s.log("paper.reviewed", "paper", `p-${s.id}`, { after: { status: "REJECTED", rejectionReason: "Photo is blurred." } }));
  expect(no).toMatchObject({ type: "paper_rejected", title: "RC book not accepted" });
  expect(no?.body).toContain("Photo is blurred.");
});

it("tells the customer whether a new time was accepted", async () => {
  const s = await fixture();
  const yes = await buildNotification(db, s.log("booking.reschedule_decided", "Booking", `b-${s.id}`, { after: { rescheduleRequest: { status: "approved" } } }));
  expect(yes).toMatchObject({ type: "booking_rescheduled", title: "New time confirmed", entityType: "Booking" });
  const no = await buildNotification(db, s.log("booking.reschedule_decided", "Booking", `b-${s.id}`, { after: { rescheduleRequest: { status: "declined", decisionNote: "That day is full." } } }));
  expect(no).toMatchObject({ userId: s.cust, type: "reschedule_declined", title: "Time not changed" });
  expect(no?.body).toContain("That day is full.");
});

it("tells the customer a price is ready on a price-on-request booking", async () => {
  const s = await fixture();
  expect(await buildNotification(db, s.log("booking.quoted", "Booking", `b-${s.id}`))).toMatchObject({ userId: s.cust, type: "quote_ready", entityId: `b-${s.id}` });
});

it("tells the customer each store order step, and skips no-op updates", async () => {
  const s = await fixture();
  const step = (from: string, to: string) => buildNotification(db, s.log("store.order_updated", "StoreOrder", `o-${s.id}`, { before: { status: from }, after: { status: to }, metadata: { customerId: s.cust, number: "AD-S-9" } }));
  expect(await step("placed", "packed")).toMatchObject({ type: "store_order_update", title: "Order packed", entityType: "StoreOrder" });
  expect(await step("packed", "out_for_delivery")).toMatchObject({ title: "On the way" });
  expect(await step("ready", "ready")).toBeNull();
});

it("tells the seller whether the listing went live", async () => {
  const s = await fixture();
  expect(await buildNotification(db, s.log("carListing.reviewed", "carListing", `l-${s.id}`, { after: { decision: "approve" } }))).toMatchObject({ userId: s.cust, type: "listing_approved", entityType: "Listing" });
  const no = await buildNotification(db, s.log("carListing.reviewed", "carListing", `l-${s.id}`, { after: { decision: "reject" } }));
  expect(no?.body).toContain("Add a clear front photo.");
});

it("tells the owner a protection record was checked", async () => {
  const s = await fixture();
  expect(await buildNotification(db, s.log("protection.verified", "Protection", "prot-1", { metadata: { vehicleId: `v-${s.id}` } }))).toMatchObject({ userId: s.cust, type: "protection_verified", entityType: "Vehicle", entityId: `v-${s.id}` });
});
