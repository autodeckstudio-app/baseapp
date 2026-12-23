/**
 * TEST. booking.manualRefundDuePaise is SERVER ONLY: every client role is denied create / update / delete on bookings, including a write
 * that sets or edits that field, and the field survives untouched. Real firestore.rules via the rules-unit-testing harness, fixtures only.
 * Reads: a customer can read only their own booking; another customer, another tenant and an unauthenticated caller cannot.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { initializeTestEnvironment, assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { TEST_PROJECT_ID } from "../emulator-setup";

const T = "bo-tenant", ID = "bo-booking";
let env: RulesTestEnvironment;
const FS_PORT = Number(process.env["FIRESTORE_EMULATOR_TEST_PORT"] ?? 8085);
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: TEST_PROJECT_ID, firestore: { rules: readFileSync(resolve(__dirname, "../../../../firestore.rules"), "utf8"), host: "localhost", port: FS_PORT } });
  await env.withSecurityRulesDisabled(async (c) => {
    const seedDb = c.firestore();
    await seedDb.doc("customers/cust1").set({id:"cust1",authUid:"cust1",tenantId:T,deletedAt:null});
    await seedDb.doc(`jobs/${ID}`).set({id:ID,tenantId:T,studioId:"s1",customerId:"cust1",membershipWashUsed:true});
    await seedDb.doc(`bookings/${ID}`).set({ id: ID, tenantId: T, studioId: "s1", customerId: "cust1", status: "CANCELLED", manualRefundDuePaise: 10000, cancelIntent: { state: "waiting", requestedAt: "2026-10-24T00:00:00Z" } });
    await seedDb.doc(`bookingCancelIntents/${ID}`).set({ tenantId: T, customerId: "cust1", paymentId: "p", reason: "private fixture", requestedBy: "cust1", reviewAt: "2026-10-24T00:15:00Z", state: "waiting" });
  });
});
afterAll(async () => { await env.cleanup(); });

const roles: Record<string, { uid: string; claims: Record<string, unknown> }> = {
  customer: { uid: "cust1", claims: { role: "customer", tenantId: T, studioId: null } },
  studio: { uid: "st1", claims: { role: "studio", tenantId: T, studioId: "s1" } },
  admin: { uid: "ad1", claims: { role: "admin", tenantId: T, studioId: null } },
  superadmin: { uid: "su1", claims: { role: "superadmin", tenantId: T, studioId: null } },
  accountant: { uid: "ca1", claims: { role: "accountant", tenantId: T, studioId: null } },
};

describe("manualRefundDuePaise is server only", () => {
  for (const [name, r] of Object.entries(roles)) {
    it(`${name}: cannot set/edit/clear the field, create, or delete a booking`, async () => {
      const d = env.authenticatedContext(r.uid, r.claims).firestore().doc(`bookings/${ID}`);
      await assertFails(d.update({ manualRefundDuePaise: 0 }));
      await assertFails(d.update({ manualRefundDuePaise: 999999 }));
      await assertFails(d.set({ id: ID, tenantId: T, studioId: "s1", customerId: "cust1", status: "CANCELLED", manualRefundDuePaise: 1 }));
      await assertFails(env.authenticatedContext(r.uid, r.claims).firestore().doc("bookings/new-one").set({ id: "new-one", tenantId: T, manualRefundDuePaise: 5 }));
      await assertFails(d.delete());
    });
  }
  it("field is unchanged after all denied writes", async () => {
    await env.withSecurityRulesDisabled(async (c) => {
      expect((await c.firestore().doc(`bookings/${ID}`).get()).data()).toMatchObject({ manualRefundDuePaise: 10000, status: "CANCELLED" });
    });
  });
  it("reads: studio, admin yes; any customer (they read the customer copy), other tenant, accountant, unauthenticated no", async () => {
    const rd = (ctx: ReturnType<RulesTestEnvironment["authenticatedContext"]>) => ctx.firestore().doc(`bookings/${ID}`).get();
    await assertFails(rd(env.authenticatedContext("cust1", roles["customer"]!.claims)));
    await assertSucceeds(rd(env.authenticatedContext("st1", roles["studio"]!.claims)));
    await assertSucceeds(rd(env.authenticatedContext("ad1", roles["admin"]!.claims)));
    await assertFails(rd(env.authenticatedContext("cust2", { role: "customer", tenantId: T, studioId: null })));
    await assertFails(rd(env.authenticatedContext("x", { role: "admin", tenantId: "other", studioId: null })));
    await assertFails(rd(env.authenticatedContext("ca1", roles["accountant"]!.claims)));
    await assertFails(rd(env.unauthenticatedContext()));
  });
});

describe("waiting cancellation privacy (real rules)", () => {
  for (const [name, uid, claims] of [
    ["own customer", "cust1", { role: "customer", tenantId: T, studioId: null }],
    ["other customer", "cust2", { role: "customer", tenantId: T, studioId: null }],
    ["other tenant", "ad2", { role: "admin", tenantId: "other", studioId: null }],
    ["studio", "st1", { role: "studio", tenantId: T, studioId: "s1" }],
    ["admin", "ad1", { role: "admin", tenantId: T, studioId: null }],
  ] as const) it(`${name}: private intent read/write denied; public intent write denied`, async () => {
    const fs = env.authenticatedContext(uid, claims).firestore();
    await assertFails(fs.doc(`bookingCancelIntents/${ID}`).get());
    await assertFails(fs.doc(`bookingCancelIntents/${ID}`).set({ state: "resolved" }));
    await assertFails(fs.doc(`bookingCancelIntents/${ID}`).update({ state: "resolved" }));
    await assertFails(fs.doc(`bookingCancelIntents/${ID}`).delete());
    await assertFails(fs.doc(`bookings/${ID}`).update({ cancelIntent: { state: "resolved", requestedAt: "fake" } }));
    if (name === "other customer" || name === "other tenant") await assertFails(fs.doc(`bookings/${ID}`).get());
  });
});

describe("membership snapshot client write denial",()=>{
 for(const [role,{uid,claims}] of Object.entries(roles))it(`${role}: cannot forge or remove job consumed-wash snapshot`,async()=>{const fs=env.authenticatedContext(uid,claims).firestore();await assertFails(fs.doc(`jobs/${ID}`).update({membershipWashUsed:false}));await assertFails(fs.doc(`jobs/${ID}`).set({membershipWashUsed:true}));});
});
