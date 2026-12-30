/**
 * TEST. A month of bills: dated by the bill, in Indian time, for this studio only, without drafts. The report splits
 * the same bills by kind of service and the parts add up. Real Firestore emulator, fixtures only.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import { getMonthBills } from "../../functions/office/getMonthBills.js";
import { getOfficeReport } from "../../functions/office/getOfficeReport.js";
import { splitBill } from "../../lib/month-bills.js";

const db = getFirestore();
const T = "mb-tenant", S = "mb-studio";
const call = (fn: unknown, role: string, month = "2026-10") =>
  (fn as { run: (r: unknown) => Promise<Record<string, any>> }).run({ auth: { uid: "u", token: { role, tenantId: T, studioId: role === "studio" ? S : null }, rawToken: "x" }, data: { studioId: S, month } });
const line = (total: number, serviceId?: string) => ({ description: "Work", quantity: 1, unitPrice: total, total, ...(serviceId ? { serviceId } : {}) });
const bill = (id: string, extra: Record<string, unknown>) => db.collection("invoices").doc(id).set({
  id, tenantId: T, studioId: S, invoiceNumber: id.toUpperCase(), status: "issued", jobId: null, customerId: "mb-cust", vehicleId: "mb-car", paymentId: null, publicToken: "never-send-this",
  lineItems: [line(100_00)], subtotal: 100_00, discount: 0, tax: 0, total: 100_00, issuedAt: "2026-10-10T06:00:00.000Z", createdAt: "2026-10-10T06:00:00.000Z", ...extra,
});

beforeAll(async () => {
  await db.collection("studioConfig").doc(S).set({ tenantId: T });
  await db.collection("customers").doc("mb-cust").set({ id: "mb-cust", tenantId: T, name: "Asha" });
  await db.collection("vehicles").doc("mb-car").set({ id: "mb-car", tenantId: T, make: "Tata", model: "Nexon", registrationNumber: "GJ01AB1234" });
  for (const [id, category] of [["mb-wash", "washing"], ["mb-ppf", "ppf"]]) await db.collection("services").doc(id!).set({ id, tenantId: T, category });
  await db.collection("jobs").doc("mb-job").set({ id: "mb-job", tenantId: T, studioId: S, serviceId: "mb-ppf", createdAt: "2026-10-10T06:00:00.000Z", updatedAt: "2026-10-10T06:00:00.000Z", status: "DELIVERED", statusHistory: [] });
  await bill("mb-1", { lineItems: [line(100_00, "mb-wash"), line(300_00, "mb-ppf")], subtotal: 400_00, discount: 40_01, total: 359_99 });
  await bill("mb-2", { jobId: "mb-job", total: 100_00 });
  await bill("mb-3", { storeOrderId: "o", vehicleId: null, total: 100_00, refundedPaise: 25_00 });
  await bill("mb-4", { membershipId: "mb-plan", vehicleId: null, total: 999_00 });
  await bill("mb-void", { status: "void" });
  await bill("mb-draft", { status: "draft" });
  await bill("mb-else", { studioId: "mb-other" });
  // Entered later for past work: the date on the bill decides, not the day it was typed in.
  await bill("mb-past", { issuedAt: "2026-10-01T00:00:00.000Z", createdAt: "2026-12-01T00:00:00.000Z" });
  // 31 October 20:00 UTC is already November in Ahmedabad.
  await bill("mb-nov", { issuedAt: "2026-10-31T20:00:00.000Z" });
});

describe("a month of bills", () => {
  it("lists every bill dated in the month with who and which car, and nothing private", async () => {
    const r = await call(getMonthBills, "admin");
    expect(r["bills"].map((b: any) => b.invoice.id)).toEqual(["mb-past", "mb-1", "mb-2", "mb-3", "mb-4", "mb-void"]);
    expect(r["bills"][1]).toMatchObject({ customerName: "Asha", vehicle: { registrationNumber: "GJ01AB1234" } });
    expect(JSON.stringify(r)).not.toContain("never-send-this");
    expect((await call(getMonthBills, "admin", "2026-11"))["bills"].map((b: any) => b.invoice.id)).toEqual(["mb-nov"]);
    await expect(call(getMonthBills, "studio")).rejects.toThrow();
  });
  it("the report shows the same bills by kind of service", async () => {
    const kinds = (await call(getOfficeReport, "admin"))["billedByKindPaise"];
    expect(kinds).toEqual({ washing: 90_00, ppf: 269_99 + 100_00, store: 75_00, club: 999_00, other: 100_00 });
  });
  it("the parts always add up to the bill", () => {
    const parts = splitBill(100, [{ kind: "washing", paise: 1 }, { kind: "ppf", paise: 1 }, { kind: "garage", paise: 1 }]);
    expect(Object.values(parts).reduce((a, b) => a + b, 0)).toBe(100);
    expect(splitBill(0, [{ kind: "washing", paise: 0 }])).toEqual({ washing: 0 });
  });
});
