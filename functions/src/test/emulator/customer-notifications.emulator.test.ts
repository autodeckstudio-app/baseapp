/** getCustomerNotifications (launch plan Phase 2): office reads one customer's alerts through the server. */
import { describe, it, expect, beforeAll } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import { getCustomerNotifications } from "../../functions/notification/getCustomerNotifications";

const db = getFirestore();
const T = "cust-notif-tenant";
const auth = (role: string, tenantId = T) => ({ uid: `${role}-cn`, token: { role, tenantId, studioId: role === "studio" ? "s1" : null }, rawToken: "test" });
const call = (a: unknown, data: unknown) => getCustomerNotifications.run({ auth: a, data } as never) as Promise<{ notifications: Array<{ id: string; title: string }> }>;
const n = (id: string, userId: string, createdAt: string, extra: Record<string, unknown> = {}) =>
  db.doc(`notifications/${id}`).set({ id, tenantId: T, userId, auditLogId: id, type: "booking_confirmed", title: `T ${id}`, body: "b", entityType: "Booking", entityId: "b1", createdAt, readAt: null, ...extra });

beforeAll(async () => {
  await db.doc("customers/cn-c1").set({ id: "cn-c1", tenantId: T, authUid: "cn-uid1", deletedAt: null });
  await n("cn-1", "cn-c1", "2026-12-20T10:00:00Z", { pushToken: "secret-ish" });
  await n("cn-2", "cn-uid1", "2026-12-21T10:00:00Z");
  await n("cn-3", "cn-other", "2026-12-22T10:00:00Z");
});

describe("getCustomerNotifications", () => {
  it("gives the office this customer's alerts, newest first, under either id, customer fields only", async () => {
    const r = await call(auth("admin"), { customerId: "cn-c1" });
    expect(r.notifications.map((x) => x.id)).toEqual(["cn-2", "cn-1"]);
    expect(Object.keys(r.notifications[1]!)).not.toContain("pushToken");
  });
  it("refuses studio staff, customers, and other tenants", async () => {
    await expect(call(auth("studio"), { customerId: "cn-c1" })).rejects.toMatchObject({ code: "permission-denied" });
    await expect(call(auth("customer"), { customerId: "cn-c1" })).rejects.toMatchObject({ code: "permission-denied" });
    await expect(call(auth("admin", "elsewhere"), { customerId: "cn-c1" })).rejects.toMatchObject({ code: "not-found" });
  });
});
