// QA 3 Dec 2026 (D9): a walk-in customer can be added with a name only, or a name and phone.
import { describe, it, expect } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import { COLLECTIONS } from "@autodeck/database";
import { createWalkinCustomer } from "../../functions/auth/createWalkinCustomer.js";

const db = getFirestore();
const T = "wnc-tenant";
const staff = { uid: "wnc-staff", token: { role: "studio", tenantId: T, studioId: "wnc-studio" } };
const call = (data: unknown) => createWalkinCustomer.run({ data, auth: staff } as never) as Promise<{ customerId: string; created: boolean; existingAccount: boolean }>;

describe("createWalkinCustomer without email", () => {
  it("creates an unclaimed record with no login and no notifications for a name-only walk-in", async () => {
    const r = await call({ name: "Counter Guest" });
    expect(r.existingAccount).toBe(false);
    expect(r.created).toBe(true);
    const c = (await db.collection(COLLECTIONS.customers()).doc(r.customerId).get()).data()!;
    expect(c).toMatchObject({ tenantId: T, authUid: "", email: "", phone: "", name: "Counter Guest", notificationPrefs: { push: false } });
  });

  it("returns the same record when the same phone comes back", async () => {
    const a = await call({ name: "Phone Guest", phone: "9876500011" });
    const b = await call({ name: "Phone Guest", phone: "+919876500011" });
    expect(b.customerId).toBe(a.customerId);
    expect(b.created).toBe(false);
  });

  it("a deleted record with the same phone never hides the one in use", async () => {
    const phone = "+919876500022";
    await db.collection(COLLECTIONS.customers()).doc("0-left").set({ id: "0-left", tenantId: T, phone, name: "Left", deletedAt: "2026-12-01T00:00:00Z" });
    const a = await call({ name: "Back Again", phone });
    expect(a.created).toBe(true);
    expect((await call({ name: "Back Again", phone })).customerId).toBe(a.customerId);
  });
});
