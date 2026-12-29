import { describe, expect, it } from "vitest";
import type { Invoice } from "@autodeck/core";
import { buildInvoiceHtml, buildVisitInvoiceHtml, invoiceHref, serviceLabel } from "./invoice-display";

const cat = { "svc-brand-garware-ceramic-coating": "Garware Ceramic Coating", "svc-wash": "Signature Wash" };
const li = (description: string, extra: object = {}) => ({ description, quantity: 1, unitPrice: 100, total: 100, ...extra });

describe("serviceLabel", () => {
  it("prefers the stored snapshot name", () => expect(serviceLabel(li("x", { serviceName: "Snap" }), cat)).toBe("Snap"));
  it("uses serviceId via catalogue", () => expect(serviceLabel(li("x", { serviceId: "svc-wash" }), cat)).toBe("Signature Wash"));
  it("resolves a raw id in the description", () => expect(serviceLabel(li("Service svc-brand-garware-ceramic-coating"), cat)).toBe("Garware Ceramic Coating"));
  it("humanizes an unknown raw id, never shows it raw", () => {
    const s = serviceLabel(li("Service svc-brand-old-thing"), cat);
    expect(s).toBe("Old Thing");
    expect(s).not.toMatch(/svc-/);
  });
  it("keeps a readable description and handles empty", () => {
    expect(serviceLabel(li("Interior detailing"), cat)).toBe("Interior detailing");
    expect(serviceLabel(li(""), {})).toBe("Service");
  });
});

describe("invoiceHref", () => {
  it("targets the exact invoice id, never a vehicle", () => {
    for (const id of ["inv-a", "inv-b"]) {
      const h = invoiceHref(id);
      expect(h.pathname).toBe("/(tabs)/bookings/invoice");
      expect(h.params).toEqual({ invoiceId: id });
    }
  });
});

describe("buildInvoiceHtml", () => {
  const inv = {
    invoiceNumber: "INV-2026-00007", issuedAt: "2026-10-09T10:00:00Z", status: "paid",
    lineItems: Array.from({ length: 40 }, (_, i) => li(i === 0 ? "Service svc-wash" : `Add-on ${i} <b>&</b>`, { total: 10000 })),
    subtotal: 400000, discount: 0, discountDescription: null, taxRatePercent: 18, taxDescription: "GST 18%", tax: 72000, total: 472000,
  } as unknown as Invoice;
  const html = buildInvoiceHtml({ invoice: inv, catalogue: cat, studio: { name: "AutoDeck", address: "Addr" } });
  it("shows a service that was taken off and the new total, without touching the billed total", () => {
    const h = buildInvoiceHtml({ invoice: { ...inv, removedLines: [{ serviceId: "svc-wash", name: "Signature Wash", amountPaise: 72000, at: "2026-10-10T10:00:00Z" }] } as Invoice, catalogue: cat, studio: { name: "AutoDeck", address: "Addr" } });
    expect(h).toContain("<span>Signature Wash, taken off</span><b>− ₹720.00</b>");
    expect(h).toContain("<span>Total</span><b>₹4,720.00</b>");
    expect(h).toContain("<span>New total</span><b>₹4,000.00</b>");
    expect(html).not.toContain("New total");
  });
  it("is a real A4 document with every line, escaped, no app chrome", () => {
    expect(html).toContain("size: A4 portrait");
    expect(html).toContain("Signature Wash");
    expect(html).toContain("Add-on 39");
    expect(html).toContain("&lt;b&gt;");
    expect(html).toContain("CGST 9%");
    expect(html).not.toMatch(/svc-|<button|Go back|Print or save/);
    expect((html.match(/<tr>/g) ?? []).length).toBe(41);
  });
});

describe("Horizon document", () => {
  const invoice = { invoiceNumber: "INV-2026-00002", issuedAt: "2026-10-10T10:00:00Z", status: "void", lineItems: [li("Service svc-wash")], subtotal: 1200000, discount: 0, taxRatePercent: 18, taxDescription: "GST 18%", tax: 216000, total: 1416000, voidedReason: "Cancelled <script>", customerSnapshot: { name: "Stored customer" }, vehicleSnapshot: { make: "Stored make", model: "Stored model", registrationNumber: "GJ01AA0001" } } as unknown as Invoice;
  it("uses immutable snapshots, original money and no URL", () => {
    const html = buildInvoiceHtml({ invoice, catalogue: cat, studio: { name: "AutoDeck", address: "Studio" }, customer: { name: "Changed name" } });
    expect(html).toContain("Stored customer");
    expect(html).not.toContain("Changed name");
    expect(html).toContain("Stored make");
    expect(html).toContain("₹14,160.00");
    expect(html).not.toContain("app.autodeck.in");
    expect(html).not.toContain("http://");
    expect(html).not.toContain("QR code");
    expect(html).not.toContain("placeholder");
    expect(html).toContain("Cancelled &lt;script&gt;");
  });
  it("shares the same data and architecture between screen and print", () => {
    const input = { invoice, catalogue: cat, studio: { name: "AutoDeck", address: "Studio" } };
    const screen = buildInvoiceHtml({ ...input, appearance: "screen" });
    const print = buildInvoiceHtml(input);
    expect(screen).toContain('body class="screen"');
    expect(print).toContain('body class="print"');
    for (const html of [screen, print]) { expect(html).toContain("Signature Wash"); expect(html).toContain("₹14,160.00"); expect(html).not.toMatch(/[\u2013\u2014]/); }
  });
});

it.each([45,-49])('shared print retains signed%s round-off separately from immutable tax/lines',async adjustment=>{const exact=adjustment===45?10055:10049;const inv={invoiceNumber:'FICTIONAL-ROUNDING-NOT-ISSUED',issuedAt:'2026-11-11T12:00:00Z',status:'paid',lineItems:[{description:'Fictional sample service',quantity:1,unitPrice:exact,total:exact}],subtotal:exact,discount:0,discountDescription:null,taxRatePercent:0,taxDescription:'No tax charged',tax:0,roundOffPaise:adjustment,total:exact+adjustment,customerSnapshot:{name:'Fictional customer'},vehicleSnapshot:{make:'Fixture',model:'Car',registrationNumber:'TEST-ONLY'}} as unknown as Invoice;const html=buildInvoiceHtml({invoice:inv,catalogue:{},studio:{name:'FICTIONAL LOCAL FIXTURE',address:'Not a business record'}});expect(html).toContain('Round off');expect(html).toContain(adjustment===45?'₹0.45':'− ₹0.49');expect(html).toContain(adjustment===45?'₹101.00':'₹100.00');const {writeFileSync}=await import('node:fs');if(process.env.AUTODECK_FIXTURE_DIR)writeFileSync(`${process.env.AUTODECK_FIXTURE_DIR}/shared-rounded-${adjustment}.html`,html);const legacy={...inv};delete legacy.roundOffPaise;expect(buildInvoiceHtml({invoice:legacy,catalogue:{},studio:{name:'Fixture',address:'Local'}})).not.toContain('Round off')});

describe("AutoDeck invoice design (Dec 2026)", () => {
  const issuer = { tradeName: "AutoDeck", address: "Studio road", phone: "+910000000000", email: "office@example.invalid", gstRegistered: false, gstin: null };
  const visit = {
    id: "vi_vr_" + "c".repeat(64), kind: "shared_visit_invoice", status: "issued", invoiceNumber: "INV-2026-00025", issuedAt: "2026-12-21T06:00:00.000Z",
    issuerSnapshot: issuer, customerSnapshot: { name: "Fixture Customer" }, vehicleSnapshot: { registrationNumber: "GJ00AA0000" },
    components: [{ taxPaise: 0, taxDescription: "No tax", lineItems: [{ description: "Ceramic body", quantity: 1, unitPrice: 1500000, total: 1500000 }] }],
    subtotalPaise: 1500000, discountPaise: 0, roundOffPaise: 0, totalPaise: 1500000,
  } as never;
  it("renders a one-visit invoice with the same layout, no tax row and no internal email", () => {
    const html = buildVisitInvoiceHtml(visit);
    expect(html).toContain("Ceramic body");
    expect(html).toContain("₹15,000.00");
    expect(html).toContain("Rupees Fifteen Thousand Only");
    expect(html).toContain("GJ00AA0000");
    expect(html).not.toContain("office@example.invalid");
    expect(html).not.toMatch(/No tax|Tax shown above|GST/);
  });
  it("prints on one A4 sheet with no page margin for a browser header or footer", () => {
    const html = buildVisitInvoiceHtml(visit);
    expect(html).toContain("@page { size: A4 portrait; margin: 0; }");
    expect(html).not.toMatch(/@page\s*\{[^}]*margin:\s*0\s+0\s+\d/);
    expect(html).toContain("height:297mm");
  });
  it("leads with a clear Paid stamp", () => {
    const html = buildInvoiceHtml({ invoice: { invoiceNumber: "INV-2026-00025", issuedAt: "2026-12-21T06:00:00Z", status: "paid", lineItems: [li("Ceramic body")], subtotal: 100, discount: 0, discountDescription: null, taxRatePercent: 0, taxDescription: "No tax", tax: 0, total: 100, issuerSnapshot: issuer } as never, catalogue: {}, studio: { name: "x", address: "y" } });
    expect(html).toContain('class="stamp paid">Paid<');
    expect(html).toContain("computer-generated invoice");
    expect(html).toContain("Settled in full");
    expect(html).not.toContain("office@example.invalid");
  });
});

it("says Paid once money is recorded on the bill, Not paid while none is, and what is left after a part", () => {
  const bill = { invoiceNumber: "INV-2026-00030", issuedAt: "2026-12-23T10:00:00Z", status: "issued", paymentId: null, lineItems: [li("Wash")], subtotal: 70000, tax: 0, total: 70000 } as unknown as Invoice;
  const stamp = (over: object) => /class="stamp [a-z]+">([A-Za-z ]+)</.exec(buildInvoiceHtml({ invoice: { ...bill, ...over } as Invoice, catalogue: {}, studio: { name: "AutoDeck", address: "" } }))?.[1];
  expect([stamp({}), stamp({ paymentId: "p1" }), stamp({ storeOrderId: "so_1" }), stamp({ paymentId: "p1", status: "void" })]).toEqual(["Not paid", "Paid", "Paid", "Void"]);
  const part = buildInvoiceHtml({ invoice: { ...bill, leftToPayPaise: 20000 } as Invoice, catalogue: {}, studio: { name: "AutoDeck", address: "" } });
  expect(part).toMatch(/Paid so far<\/span><b>₹500\.00.*Left to pay<\/span><b>₹200\.00/);
});
