import { it, expect } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import type { AuditLog } from "@autodeck/core";
import { buildStaffAlerts } from "../../lib/notification-events.js";

const db = getFirestore();
let n = 0;

async function fixture() {
  if (!process.env["FIRESTORE_EMULATOR_HOST"] || !process.env["GCLOUD_PROJECT"]?.startsWith("demo-")) throw Error("Local demo emulator required");
  const id = `fa-${Date.now()}-${n++}`, tenantId = id;
  await db.collection("employees").doc(`staff-${id}`).set({ id: `staff-${id}`, tenantId, role: "studio", studioId: "studio-ahmedabad", authUid: `us-${id}`, active: true });
  await db.collection("vehicles").doc(`v-${id}`).set({ id: `v-${id}`, tenantId, make: "Tata", model: "Nexon", registrationNumber: "GJ01AB1234" });
  await db.collection("bookings").doc(`b-${id}`).set({ id: `b-${id}`, tenantId, studioId: "studio-ahmedabad", vehicleId: `v-${id}`, status: "CONFIRMED", scheduledAt: "2026-12-20T05:30:00.000Z" });
  await db.collection("storeOrders").doc(`o-${id}`).set({ id: `o-${id}`, tenantId, number: "AD-S-7", fulfilment: "collect" });
  const log = (action: string, entityId: string, extra: Partial<AuditLog> = {}) =>
    ({ id: `log-${id}-${action}`, tenantId, action, entityType: "Booking", entityId, performedBy: `cust-${id}`, performedByRole: "customer", studioId: null, before: null, after: null, createdAt: new Date().toISOString(), ...extra }) as unknown as AuditLog;
  return { id, log };
}

it("the floor hears when a booking moves, but not when a new time is declined", async () => {
  const s = await fixture();
  const moved = await buildStaffAlerts(db, s.log("booking.rescheduled", `b-${s.id}`));
  expect(moved).toMatchObject([{ userId: `us-${s.id}`, type: "floor_alert_staff", title: "Booking moved", entityType: "Booking" }]);
  const approved = await buildStaffAlerts(db, s.log("booking.reschedule_decided", `b-${s.id}`, { after: { rescheduleRequest: { status: "approved" } } } as never));
  expect(approved.map((a) => a.title)).toEqual(["Booking moved"]);
  const declined = await buildStaffAlerts(db, s.log("booking.reschedule_decided", `b-${s.id}`, { after: { rescheduleRequest: { status: "declined" } } } as never));
  expect(declined).toEqual([]);
});

it("the floor hears about a new store order and the tap opens Store orders", async () => {
  const s = await fixture();
  const alerts = await buildStaffAlerts(db, s.log("store.order_placed", `o-${s.id}`, { entityType: "StoreOrder" } as never));
  expect(alerts).toMatchObject([{ userId: `us-${s.id}`, title: "New store order", body: "Order AD-S-7: pack it for the customer to collect.", entityType: "StoreOrder", entityId: `o-${s.id}` }]);
});

it("a yes or no to a waiting car's price reaches the floor and the office", async () => {
  const s = await fixture();
  await db.collection("employees").doc(`adm-${s.id}`).set({ id: `adm-${s.id}`, tenantId: s.id, role: "admin", studioId: null, authUid: `ad-${s.id}`, active: true });
  const yes = await buildStaffAlerts(db, s.log("booking.quote_approved", `b-${s.id}`));
  expect(yes).toEqual(expect.arrayContaining([
    expect.objectContaining({ userId: `us-${s.id}`, title: "Price agreed", entityType: "Booking" }),
    expect.objectContaining({ userId: `ad-${s.id}`, title: "Customer said yes" }),
  ]));
  const no = await buildStaffAlerts(db, s.log("booking.quote_declined", `b-${s.id}`));
  expect(no.find((a) => a.userId === `us-${s.id}`)?.title).toBe("Customer said no");
  // When the office records the answer itself, only the floor needs to hear it.
  const byOffice = await buildStaffAlerts(db, s.log("booking.quote_approved_by_office", `b-${s.id}`, { performedBy: `ad-${s.id}`, performedByRole: "admin" }));
  expect(byOffice.map((a) => a.userId)).toEqual([`us-${s.id}`]);
});

it("a store order the customer cancels is not packed", async () => {
  const s = await fixture();
  const alerts = await buildStaffAlerts(db, s.log("store.order_cancelled", `o-${s.id}`, { metadata: { number: "AD-S-7" } }));
  expect(alerts.find((a) => a.userId === `us-${s.id}`)).toMatchObject({ title: "Store order cancelled", body: "Do not pack order AD-S-7. The customer cancelled it.", entityType: "StoreOrder" });
  expect((await buildStaffAlerts(db, s.log("store.order_cancelled", `o-${s.id}`, { performedByRole: "studio" }))).filter((a) => a.userId === `us-${s.id}`)).toEqual([]);
});
