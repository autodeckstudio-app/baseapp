/** findMyInvoice: a customer finds their own invoice by number, job or visit invoice; never anyone else's. */
import { describe, it, expect, beforeAll } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import { findMyInvoice } from "../../functions/invoice/findMyInvoice";

const db = getFirestore();
const T = "fmi-tenant";
const auth = (uid: string, role = "customer", tenantId = T) => ({ uid, token: { role, tenantId, studioId: null }, rawToken: "test" });
const find = (a: unknown, data: unknown) => findMyInvoice.run({ auth: a, data } as never) as Promise<{ kind: string; invoiceId: string }>;

beforeAll(async () => {
  await db.doc("customers/fmi-ketan").set({ id: "fmi-ketan", tenantId: T, authUid: "fmi-ketan" });
  await db.doc("customers/fmi-other").set({ id: "fmi-other", tenantId: T, authUid: "fmi-other" });
  await db.doc("visitInvoices/fmi-visit").set({ id: "fmi-visit", kind: "shared_visit_invoice", status: "issued", tenantId: T, customerId: "fmi-ketan", invoiceNumber: "INV-2026-90025" });
  await db.doc("invoices/fmi-job").set({ id: "fmi-job", status: "paid", tenantId: T, customerId: "fmi-ketan", invoiceNumber: "INV-2026-90011" });
  await db.doc("invoices/fmi-draft").set({ id: "fmi-draft", status: "draft", tenantId: T, customerId: "fmi-ketan", invoiceNumber: "INV-2026-90012" });
  await db.doc("invoices/fmi-elsewhere").set({ id: "fmi-elsewhere", status: "paid", tenantId: "other-tenant", customerId: "fmi-ketan", invoiceNumber: "INV-2026-90013" });
});

describe("findMyInvoice", () => {
  it("finds the customer's visit invoice and job invoice by number, in any letter case", async () => {
    await expect(find(auth("fmi-ketan"), { invoiceNumber: "INV-2026-90025" })).resolves.toEqual({ kind: "visit", invoiceId: "fmi-visit" });
    await expect(find(auth("fmi-ketan"), { invoiceNumber: "inv-2026-90011" })).resolves.toEqual({ kind: "job", invoiceId: "fmi-job" });
  });

  it("answers not found for another customer's invoice, a draft, another tenant or an unknown number", async () => {
    await expect(find(auth("fmi-other"), { invoiceNumber: "INV-2026-90025" })).rejects.toMatchObject({ code: "not-found" });
    await expect(find(auth("fmi-ketan"), { invoiceNumber: "INV-2026-90012" })).rejects.toMatchObject({ code: "not-found" });
    await expect(find(auth("fmi-ketan"), { invoiceNumber: "INV-2026-90013" })).rejects.toMatchObject({ code: "not-found" });
    await expect(find(auth("fmi-ketan"), { invoiceNumber: "INV-2026-99999" })).rejects.toMatchObject({ code: "not-found" });
  });

  it("is for customers only and rejects anything that is not an invoice number", async () => {
    for (const role of ["admin", "studio", "superadmin"]) await expect(find(auth(`fmi-${role}`, role), { invoiceNumber: "INV-2026-90025" })).rejects.toMatchObject({ code: "permission-denied" });
    await expect(find(auth("fmi-ketan"), { invoiceNumber: "../fmi-visit" })).rejects.toMatchObject({ code: "invalid-argument" });
    await expect(find(auth("fmi-ketan"), { invoiceNumber: "INV-2026-90025", customerId: "fmi-other" })).rejects.toMatchObject({ code: "invalid-argument" });
  });
});
