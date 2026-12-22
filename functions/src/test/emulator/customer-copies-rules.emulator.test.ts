/**
 * TEST. Customer copies (launch plan Phase 2): only the booking's or payment's own customer reads
 * customerBookings/{id} and customerPayments/{id}; nobody writes them from a client.
 * Real firestore.rules via the rules-unit-testing harness, fixtures only.
 */
import { describe, it, beforeAll, afterAll } from "vitest";
import { initializeTestEnvironment, assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { TEST_PROJECT_ID } from "../emulator-setup";

const T = "cc-tenant";
let env: RulesTestEnvironment;
const FS_PORT = Number(process.env["FIRESTORE_EMULATOR_TEST_PORT"] ?? 8085);
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: TEST_PROJECT_ID, firestore: { rules: readFileSync(resolve(__dirname, "../../../../firestore.rules"), "utf8"), host: "localhost", port: FS_PORT } });
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    await db.doc("customers/cc-c1").set({ id: "cc-c1", authUid: "cc-u1", tenantId: T, deletedAt: null });
    await db.doc("customers/cc-c2").set({ id: "cc-c2", authUid: "cc-u2", tenantId: T, deletedAt: null });
    await db.doc("customerBookings/cc-b1").set({ id: "cc-b1", tenantId: T, studioId: "s1", customerId: "cc-c1", status: "CONFIRMED" });
    await db.doc("customerPayments/cc-p1").set({ id: "cc-p1", tenantId: T, customerId: "cc-c1", amount: 100, status: "COMPLETED" });
    await db.doc("customerApprovals/cc-a1").set({ id: "cc-a1", tenantId: T, customerId: "cc-c1", jobId: "j1", status: "pending" });
    await db.doc("vehicles/cc-v1").set({ id: "cc-v1", tenantId: T, ownerId: "cc-c1", deletedAt: null });
    await db.doc("vehicles/cc-v-sold").set({ id: "cc-v-sold", tenantId: T, ownerId: "cc-c2", deletedAt: null });
    await db.doc("customerPapers/cc-pa1").set({ id: "cc-pa1", tenantId: T, customerId: "cc-c1", vehicleId: "cc-v1", kind: "INSURANCE" });
    await db.doc("customerPapers/cc-pa-sold").set({ id: "cc-pa-sold", tenantId: T, customerId: "cc-c1", vehicleId: "cc-v-sold", kind: "RC" });
  });
});
afterAll(async () => { await env.cleanup(); });

const owner = () => env.authenticatedContext("cc-u1", { role: "customer", tenantId: T, studioId: null }).firestore();
const other = () => env.authenticatedContext("cc-u2", { role: "customer", tenantId: T, studioId: null }).firestore();
const otherTenant = () => env.authenticatedContext("cc-u1", { role: "customer", tenantId: "elsewhere", studioId: null }).firestore();
const studio = () => env.authenticatedContext("cc-st", { role: "studio", tenantId: T, studioId: "s1" }).firestore();

for (const path of ["customerBookings/cc-b1", "customerPayments/cc-p1", "customerApprovals/cc-a1", "customerPapers/cc-pa1"]) {
  describe(path, () => {
    it("its own customer can read it", async () => { await assertSucceeds(owner().doc(path).get()); });
    it("another customer, another tenant and a signed-out visitor cannot", async () => {
      await assertFails(other().doc(path).get());
      await assertFails(otherTenant().doc(path).get());
      await assertFails(env.unauthenticatedContext().firestore().doc(path).get());
    });
    it("staff use the staff record, not the copy", async () => { await assertFails(studio().doc(path).get()); });
    it("nobody writes it from an app", async () => {
      await assertFails(owner().doc(path).update({ status: "x" }));
      await assertFails(studio().doc(path).set({ customerId: "cc-c1", tenantId: T }));
      await assertFails(owner().doc(path).delete());
    });
  });
}

describe("lists", () => {
  it("a customer can list their own booking copies", async () => {
    await assertSucceeds(owner().collection("customerBookings").where("customerId", "==", "cc-c1").where("tenantId", "==", T).get());
  });
});

describe("customerPapers after the car changes hands", () => {
  it("the old owner can no longer read the paper copy of a car they sold", async () => {
    await assertFails(owner().doc("customerPapers/cc-pa-sold").get());
  });
  it("a customer can list their own car's paper copies", async () => {
    await assertSucceeds(owner().collection("customerPapers").where("vehicleId", "==", "cc-v1").where("tenantId", "==", T).where("customerId", "==", "cc-c1").get());
  });
});
