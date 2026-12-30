// Pure helpers for invoice display: customer-facing service names, the
// navigation target, and the print-only A4 document. No React, no Firebase.
import { invoiceServiceLabel as serviceLabel, isClubSale, type Invoice, type VisitInvoiceRead } from "@autodeck/core";
import { renderInvoiceDoc, type InvoiceDoc } from "./doc.js";

/**
 * Line-item shape. `serviceId` and `serviceName` are OPTIONAL snapshot fields
 * the backend may add (contract assumed, see report). Older invoices only have
 * `description`, which can hold a raw id such as "Service svc-brand-garware-x".
 */
export type InvoiceLine = Invoice["lineItems"][number] & { serviceId?: string | null; serviceName?: string | null };

export { invoiceServiceLabel as serviceLabel } from "@autodeck/core";

export function gstSplit(inv: Pick<Invoice, "taxRatePercent" | "taxDescription" | "tax">) {
  const split = inv.taxRatePercent === 18 && /gst/i.test(inv.taxDescription) && inv.tax > 0;
  const cgst = split ? Math.floor(inv.tax / 2) : 0;
  return { split, cgst, sgst: split ? inv.tax - cgst : 0 };
}

export { inr, invoiceWords, renderInvoiceDoc, type InvoiceDoc, type InvoiceDocStatus } from "./doc.js";

/** Printed on older bills that carry no copy of the studio details. */
export const AUTODECK_ISSUER = { name: "AutoDeck", address: "Sunbeam Complex, Old Sharda Mandir Rd, Ellisbridge, Ahmedabad, Gujarat 380006", phone: "+919898679711" };

export interface InvoiceDocInput {
  appearance?: "screen" | "print";
  invoice: Invoice;
  catalogue: Record<string, string>;
  studio: { name: string; address: string; phone?: string };
  customer?: { name?: string; phone?: string } | null;
  vehicle?: { make: string; model: string; registrationNumber: string } | null;
}

/** A bill with a payment on it is paid. One given when the car went home first has none until the money comes. A store bill is only ever written on payment. */
export function invoiceIsPaid(inv: Pick<Invoice, "status" | "paymentId" | "storeOrderId">): boolean {
  return inv.status === "paid" || (inv.status === "issued" && (!!inv.paymentId || !!inv.storeOrderId));
}

/** What is still to pay on a bill: 0 once it is paid, cancelled or covered by the Club. */
export function billLeftPaise(inv: Pick<Invoice, "status" | "paymentId" | "storeOrderId" | "total" | "leftToPayPaise" | "settlementKind">): number {
  return inv.status !== "issued" || inv.settlementKind === "membership_covered" || invoiceIsPaid(inv) ? 0 : inv.leftToPayPaise ?? inv.total;
}

/** A single-job invoice, from its issued snapshot. Customer phone and staff are never printed. */
export function invoiceDocFromJob({ invoice: inv, catalogue, studio, customer, vehicle }: Omit<InvoiceDocInput, "appearance">): InvoiceDoc {
  if (inv.issuerSnapshot) studio = { name: inv.issuerSnapshot.tradeName, address: inv.issuerSnapshot.address, phone: inv.issuerSnapshot.phone };
  const snapshot = inv as unknown as { customerSnapshot?: InvoiceDocInput["customer"]; vehicleSnapshot?: InvoiceDocInput["vehicle"] };
  customer = snapshot.customerSnapshot ?? customer;
  vehicle = snapshot.vehicleSnapshot ?? vehicle;
  const { split, cgst, sgst } = gstSplit(inv);
  const status: InvoiceDoc["status"] = inv.settlementKind === "membership_covered" ? "membership" : invoiceIsPaid(inv) ? "paid" : inv.status;
  return {
    number: inv.invoiceNumber, issuedAt: inv.issuedAt, status,
    studio: { name: studio.name, address: studio.address, phone: studio.phone ?? null },
    billedTo: customer?.name ?? "Customer",
    vehicle: vehicle ? { name: [vehicle.make, vehicle.model].filter(Boolean).join(" "), plate: vehicle.registrationNumber ?? "" } : null,
    lines: inv.lineItems.map((li) => ({ name: serviceLabel(li, catalogue), quantity: li.quantity, unitPaise: li.unitPrice, totalPaise: li.total })),
    subtotalPaise: inv.subtotal,
    discount: inv.discount ? { label: inv.discountDescription ?? "Discount", paise: inv.discount } : null,
    tax: inv.tax > 0 ? (split ? [{ label: "CGST 9%", paise: cgst }, { label: "SGST 9%", paise: sgst }] : [{ label: inv.taxDescription, paise: inv.tax }]) : null,
    roundOffPaise: inv.roundOffPaise ?? 0, totalPaise: inv.total,
    takenOff: inv.removedLines?.map((l) => ({ name: l.name, paise: l.amountPaise })),
    leftPaise: billLeftPaise(inv) || undefined,
    voidReason: inv.status === "void" ? inv.voidedReason ?? null : undefined,
    historical: !inv.issuerSnapshot || (!inv.storeOrderId && !isClubSale(inv) && (!inv.customerSnapshot || !inv.vehicleSnapshot)),
  };
}

/** The invoice page for a single-job invoice: on screen in the apps, and the A4 the office prints. */
export function buildInvoiceHtml({ appearance = "print", ...input }: InvoiceDocInput): string {
  return renderInvoiceDoc(invoiceDocFromJob(input), appearance);
}

/** A one-visit invoice (several services, one bill), from its issued snapshot. */
export function invoiceDocFromVisit(v: VisitInvoiceRead, vehicleName?: string | null): InvoiceDoc {
  const studio = v.issuerSnapshot ?? { ...AUTODECK_ISSUER, tradeName: AUTODECK_ISSUER.name };
  const taxes = v.components.filter((c) => c.taxPaise > 0).map((c) => ({ label: c.taxDescription || "Tax", paise: c.taxPaise }));
  return {
    number: v.invoiceNumber, issuedAt: v.issuedAt, status: "paid", // made only when the whole visit is paid
    studio: { name: studio.tradeName, address: studio.address, phone: studio.phone },
    billedTo: v.customerSnapshot.name,
    vehicle: { name: vehicleName ?? "", plate: v.vehicleSnapshot.registrationNumber },
    lines: v.components.flatMap((c) => c.lineItems.map((l) => ({ name: l.description, quantity: l.quantity, unitPaise: l.unitPrice, totalPaise: l.total }))),
    subtotalPaise: v.subtotalPaise,
    discount: v.discountPaise ? { label: "Discount", paise: v.discountPaise } : null,
    tax: taxes.length ? taxes : null,
    roundOffPaise: v.roundOffPaise, totalPaise: v.totalPaise,
  };
}

export function buildVisitInvoiceHtml(v: VisitInvoiceRead, appearance: "screen" | "print" = "print"): string {
  return renderInvoiceDoc(invoiceDocFromVisit(v), appearance);
}

/** Several bills as one document, one bill a page, for printing or saving as a single PDF. */
export function joinInvoicePages(pages: string[], title: string): string {
  const sheets = pages.map((html) => /<article[\s\S]*<\/article>/.exec(html)?.[0] ?? "");
  const style = /<style>[\s\S]*?<\/style>/.exec(pages[0] ?? "")?.[0] ?? "";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title.replace(/[<>&]/g, "")}</title>${style}<style>.sheet+.sheet{break-before:page}</style></head><body class="print">${sheets.join("")}</body></html>`;
}

/** Print the document from a hidden iframe so the app UI can never leak in. */
export function printInvoiceHtml(html: string): void {
  type El = { setAttribute: (k: string, v: string) => void; style: { cssText: string }; srcdoc: string; onload: (() => void) | null; contentWindow: { focus: () => void; print: () => void } | null; remove: () => void };
  const d = (globalThis as unknown as { document?: { createElement: (t: string) => El; body: { appendChild: (e: El) => void } } }).document;
  if (!d) return;
  const frame = d.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
  frame.srcdoc = html;
  frame.onload = () => {
    const w = frame.contentWindow;
    if (!w) return;
    const ready = (frame as unknown as { contentDocument?: { fonts?: { ready: Promise<unknown> }; images?: ArrayLike<{ complete: boolean; addEventListener: (event: string, cb: () => void, opts: object) => void }> } }).contentDocument;
    const images = Array.from(ready?.images ?? []).map((img) => img.complete ? Promise.resolve() : new Promise<void>((resolve) => { img.addEventListener("load", resolve, { once: true }); img.addEventListener("error", resolve, { once: true }); }));
    void Promise.all([ready?.fonts?.ready, ...images]).then(() => { w.focus(); w.print(); setTimeout(() => frame.remove(), 60_000); });
  };
  d.body.appendChild(frame);
}
export { amountInWords } from "./amount-words.js";
