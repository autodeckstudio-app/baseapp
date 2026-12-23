/**
 * QA rule E: roles and security, as a matrix.
 *
 * For every collection the three apps touch, each role (customer, staff,
 * admin, signed out) is checked for an allowed or denied read, and every
 * direct client write is denied (all writes go through Cloud Functions).
 * security-rules.emulator.test.ts covers many single cases; this suite adds the
 * admin-only areas (Price changes log, staff alerts, employees, quote drafts,
 * studio settings) and the staff vs admin lines.
 */
import { describe, it, beforeAll, afterAll } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { initializeTestEnvironment, assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { TEST_PROJECT_ID } from "../emulator-setup";

const T = "ZZ-QA-rules-tenant";
const S = "ZZ-QA-rules-studio";
const S2 = "ZZ-QA-rules-studio-2";
const CUST_A = "ZZ-QA-rules-cust-A";
const CUST_B = "ZZ-QA-rules-cust-B";
const STAFF = "ZZ-QA-rules-staff";
const ADMIN = "ZZ-QA-rules-admin";

let env: RulesTestEnvironment;
type Role = "customerA" | "customerB" | "staff" | "otherStaff" | "admin" | "signedOut";

// One context per role: creating a second context for the same uid re-initialises
// an already started Firestore client and throws.
const cache = new Map<Role, ReturnType<ReturnType<RulesTestEnvironment["unauthenticatedContext"]>["firestore"]>>();
const ctx = (r: Role) => {
  if (!cache.has(r)) cache.set(r, make(r));
  return cache.get(r)!;
};
const make = (r: Role) => {
  switch (r) {
    case "customerA": return env.authenticatedContext(CUST_A, { role: "customer", tenantId: T, studioId: null }).firestore();
    case "customerB": return env.authenticatedContext(CUST_B, { role: "customer", tenantId: T, studioId: null }).firestore();
    case "staff": return env.authenticatedContext(STAFF, { role: "studio", tenantId: T, studioId: S }).firestore();
    case "otherStaff": return env.authenticatedContext("ZZ-QA-rules-staff-2", { role: "studio", tenantId: T, studioId: S2 }).firestore();
    case "admin": return env.authenticatedContext(ADMIN, { role: "admin", tenantId: T, studioId: null }).firestore();
    case "signedOut": return env.unauthenticatedContext().firestore();
  }
};

const now = "2026-12-08T10:00:00.000Z";
const SEED: Record<string, Record<string, unknown>> = {
  [`customers/${CUST_A}`]: { id: CUST_A, tenantId: T, authUid: CUST_A, name: "ZZ-QA A", deletedAt: null },
  [`customers/${CUST_B}`]: { id: CUST_B, tenantId: T, authUid: CUST_B, name: "ZZ-QA B", deletedAt: null },
  "bookings/bk-A": { id: "bk-A", tenantId: T, studioId: S, customerId: CUST_A, totalAmount: 100000 },
  "jobs/job-A": { id: "job-A", tenantId: T, studioId: S, customerId: CUST_A, studioNotes: "ZZ-QA internal", totalAmount: 100000 },
  "invoices/inv-A": { id: "inv-A", tenantId: T, studioId: S, customerId: CUST_A, total: 100000 },
  "payments/pay-A": { id: "pay-A", tenantId: T, studioId: S, customerId: CUST_A, amount: 100000 },
  "customerBookings/bk-A": { id: "bk-A", tenantId: T, studioId: S, customerId: CUST_A, totalAmount: 100000 },
  "customerPayments/pay-A": { id: "pay-A", tenantId: T, studioId: S, customerId: CUST_A, amount: 100000 },
  "customerApprovals/apr-A": { id: "apr-A", tenantId: T, studioId: S, customerId: CUST_A, jobId: "job-A", status: "pending" },
  "customerPapers/pap-A": { id: "pap-A", tenantId: T, studioId: S, customerId: CUST_A, vehicleId: "veh-A", kind: "INSURANCE" },
  "notifications/n-cust-A": { id: "n-cust-A", tenantId: T, userId: CUST_A, type: "price_changed", title: "Price updated" },
  "notifications/n-admin": { id: "n-admin", tenantId: T, userId: ADMIN, type: "price_alert_staff", title: "Price changed: Rs 1,000 to Rs 1,200" },
  "auditLog/log-price": { id: "log-price", tenantId: T, action: "job.price_overridden", entityId: "job-A", metadata: { reason: "ZZ-QA" }, createdAt: now },
  "staffAlerts/alert-S": { id: "alert-S", tenantId: T, studioId: S, title: "ZZ-QA alert" },
  "employees/emp-admin": { id: "emp-admin", tenantId: T, authUid: ADMIN, role: "admin", active: true },
  "employees/emp-staff": { id: "emp-staff", tenantId: T, authUid: STAFF, role: "studio", active: true },
  "quoteDrafts/bk-A": { bookingId: "bk-A", tenantId: T, studioId: S, lines: [] },
  "studioConfig/ZZ-QA-rules-studio": { id: S, tenantId: T, studioId: S },
  "services/svc-A": { id: "svc-A", tenantId: T, name: "ZZ-QA Wash", basePrice: 50000, active: true },
  "services/svc-retired": { id: "svc-retired", tenantId: T, name: "ZZ-QA Old wash", basePrice: 50000, active: false },
  "inspections/job-A": { id: "job-A", tenantId: T, studioId: S, customerId: CUST_A, vehicleId: "veh-A" },
  "vehicles/veh-A": { id: "veh-A", tenantId: T, ownerId: CUST_A },
  "adminApprovalRequests/req-S": { id: "req-S", tenantId: T, studioId: S },
  "dailyClosings/close-1": { id: "close-1", tenantId: T, studioId: S },
  "jobMessages/msg-A": { id: "msg-A", tenantId: T, studioId: S, customerId: CUST_A, body: "ZZ-QA" },
  "expenses/exp-rent": { id: "exp-rent", tenantId: T, studioId: S, category: "RENT", amount: 100000 },
  "expenses/exp-advance": { id: "exp-advance", tenantId: T, studioId: S, category: "SALARY_ADVANCE", amount: 500000 },
  "gallery/img-own": { id: "img-own", tenantId: "automodz", studioId: "studio-ahmedabad", active: true },
  "gallery/img-hidden": { id: "img-hidden", tenantId: "automodz", studioId: "studio-ahmedabad", active: false },
  "gallery/img-elsewhere": { id: "img-elsewhere", tenantId: "someone-else", studioId: "their-studio", active: true },
  "gallery/img-tenant-draft": { id: "img-tenant-draft", tenantId: T, studioId: S, active: false },
};

// allowed readers per document. Anything not listed must be denied.
const READ: Array<[string, Role[]]> = [
  [`customers/${CUST_A}`, ["customerA", "staff", "otherStaff", "admin"]],
  // Launch plan Phase 2: customers read customerBookings / customerPayments / customerApprovals instead.
  ["bookings/bk-A", ["staff", "otherStaff", "admin"]],
  ["jobs/job-A", ["staff", "otherStaff", "admin"]],
  ["invoices/inv-A", ["customerA", "staff", "otherStaff", "admin"]],
  ["payments/pay-A", ["staff", "otherStaff", "admin"]],
  // Customer copies: only the customer they belong to; staff read the staff record.
  ["customerBookings/bk-A", ["customerA"]],
  ["customerPayments/pay-A", ["customerA"]],
  ["customerApprovals/apr-A", ["customerA"]],
  ["customerPapers/pap-A", ["customerA"]],
  // Each person reads only their own alerts; the office uses getCustomerNotifications.
  ["notifications/n-cust-A", ["customerA"]],
  ["auditLog/log-price", ["admin"]],
  ["staffAlerts/alert-S", ["staff", "admin"]],
  ["employees/emp-admin", ["admin"]],
  ["quoteDrafts/bk-A", ["staff", "admin"]],
  ["studioConfig/ZZ-QA-rules-studio", ["staff", "otherStaff", "admin"]],
  ["services/svc-A", ["customerA", "customerB", "staff", "otherStaff", "admin"]],
  // Customers see only services on the menu.
  ["services/svc-retired", ["staff", "otherStaff", "admin"]],
  ["inspections/job-A", ["customerA", "staff", "otherStaff", "admin"]],
  ["adminApprovalRequests/req-S", ["staff", "admin"]],
  // Launch plan Phase 2: the retired message thread is unreadable; salary advances are office only;
  // the public gallery shows only AutoDeck's own studio's active images.
  ["jobMessages/msg-A", []],
  ["expenses/exp-rent", ["staff", "otherStaff", "admin"]],
  ["expenses/exp-advance", ["admin"]],
  ["gallery/img-own", ["customerA", "customerB", "staff", "otherStaff", "admin", "signedOut"]],
  ["gallery/img-elsewhere", []],
  ["gallery/img-hidden", []],
  ["gallery/img-tenant-draft", ["staff", "otherStaff", "admin"]],
];
const ROLES: Role[] = ["customerA", "customerB", "staff", "otherStaff", "admin", "signedOut"];

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: TEST_PROJECT_ID,
    firestore: {
      rules: readFileSync(resolve(__dirname, "../../../../firestore.rules"), "utf8"),
      host: "localhost",
      port: Number(process.env["FIRESTORE_EMULATOR_TEST_PORT"] ?? (process.env["FIRESTORE_EMULATOR_HOST"]?.split(":")[1] ?? "8080")),
    },
  });
  await env.withSecurityRulesDisabled(async (admin) => {
    const fs = admin.firestore(); // once: a second firestore() call re-applies settings and throws
    for (const [path, data] of Object.entries(SEED)) await fs.doc(path).set(data);
  });
});
afterAll(async () => { await env.cleanup(); });

describe("QA E: who can read what", () => {
  for (const [path, allowed] of READ) {
    for (const role of ROLES) {
      const ok = allowed.includes(role);
      it(`${role} ${ok ? "can" : "cannot"} read ${path}`, async () => {
        const ref = ctx(role).doc(path);
        await (ok ? assertSucceeds(ref.get()) : assertFails(ref.get()));
      });
    }
  }
});

describe("QA E: nobody writes operational data directly", () => {
  const targets = ["bookings/bk-A", "jobs/job-A", "invoices/inv-A", "payments/pay-A", "customerBookings/bk-A", "customerPayments/pay-A", "customerApprovals/apr-A", "customerPapers/pap-A", "auditLog/log-price", "services/svc-A", "notifications/n-cust-A", "employees/emp-staff", "studioConfig/ZZ-QA-rules-studio"];
  for (const path of targets) {
    for (const role of ROLES) {
      it(`${role} cannot write ${path}`, async () => {
        await assertFails(ctx(role).doc(path).set({ tenantId: T, totalAmount: 1, hacked: true }, { merge: true }));
      });
    }
  }
});

describe("QA E: admin-only data stays admin-only", () => {
  it("staff cannot list the Price changes log", async () => {
    await assertFails(ctx("staff").collection("auditLog").where("tenantId", "==", T).where("action", "==", "job.price_overridden").get());
  });
  it("a customer cannot list the Price changes log", async () => {
    await assertFails(ctx("customerA").collection("auditLog").where("tenantId", "==", T).get());
  });
  it("admin can list the Price changes log", async () => {
    await assertSucceeds(ctx("admin").collection("auditLog").where("tenantId", "==", T).where("action", "==", "job.price_overridden").get());
  });
  it("a customer cannot read the other customer's notifications", async () => {
    await assertFails(ctx("customerB").doc("notifications/n-cust-A").get());
  });

  it("staff cannot read an admin's price alert", async () => {
    await assertFails(ctx("staff").doc("notifications/n-admin").get());
  });
  it("staff cannot read a customer's notification directly: the Customer page uses getCustomerNotifications", async () => {
    await assertFails(ctx("staff").doc("notifications/n-cust-A").get());
  });
  it("admin can read the admin price alert", async () => {
    await assertSucceeds(ctx("admin").doc("notifications/n-admin").get());
  });
});
