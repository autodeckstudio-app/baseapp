import { expect, it, vi } from "vitest";
vi.mock("./firebase", () => ({ functions: {} }));
import type { Invoice } from "@autodeck/core";
import { monthBillsCsv, monthBillsHtml, type MonthBills } from "./month-bills";

const invoice = (n: number, extra: Partial<Invoice> = {}) => ({
  id: `i${n}`, invoiceNumber: `INV-${n}`, status: "issued", issuedAt: `2026-10-0${n}T20:00:00.000Z`, paymentId: "p", lineItems: [{ description: "Wash", quantity: 1, unitPrice: 50050, total: 50050 }],
  subtotal: 50050, discount: 50, discountDescription: null, tax: 0, taxRatePercent: 0, taxDescription: "", total: 50000, ...extra,
}) as Invoice;
const month: MonthBills = {
  month: "2026-10", visitBills: [], separateBills: 0,
  bills: [
    { invoice: invoice(2), customerName: "=HYPERLINK(1)", vehicle: { make: "Tata", model: "Nexon", registrationNumber: "GJ01AB1234" }, method: "cash" },
    { invoice: invoice(1, { status: "void" }), customerName: null, vehicle: null, method: null },
  ],
};
it("the spreadsheet has one row a bill in date order, amounts as numbers in rupees and Indian dates", () => {
  const rows = monthBillsCsv(month, {}).split("\r\n");
  expect(rows[1]).toBe("INV-1,2026-10-02,,,,Wash,500.5,0.5,0,0,500,0,Void,");
  expect(rows[2]).toBe("INV-2,2026-10-03,'=HYPERLINK(1),Tata Nexon,GJ01AB1234,Wash,500.5,0.5,0,0,500,0,Paid,Cash");
});
it("the PDF has every bill once, each on its own page", () => {
  const html = monthBillsHtml(month, {});
  expect(html.match(/<article class="sheet">/g)).toHaveLength(2);
  expect(html.indexOf("INV-1")).toBeLessThan(html.indexOf("INV-2"));
  expect(html).toContain("break-before:page");
  expect(html.match(/<style>/g)).toHaveLength(2);
});
