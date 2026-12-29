"use client";

// One bill, shown as the customer gets it, with its payment and what to do beside it.
// Printing hides everything except the bill.
import { AUTODECK_ISSUER, billLeftPaise, buildInvoiceHtml, printInvoiceHtml } from "@autodeck/ui/invoice";
import { useEffect, useState } from "react";
import { type Customer, type Invoice, type Payment, type Vehicle, customerInvoiceMessage, whatsappToCustomer } from "@autodeck/core";
import { getServicesIncludingHidden } from "../lib/catalogue-service";
import { formatPaise } from "../lib/format";
import { methodLabel, statusLabel } from "../lib/status-label";

import { Fold, Head, Named, Row, Rows, Sec } from "./office-kit";
import {INVOICE_PDF_ENABLED} from "../lib/backend-features";
import {httpsCallable} from "firebase/functions";
import {functions} from "../lib/firebase";
export function InvoiceView(p: {
  invoice: Invoice;
  customer: Customer | null;
  vehicle: Vehicle | null;
  /** undefined while the linked payment is still loading. */
  payment: Payment | null | undefined;
  studioName: string;
  message: string | null;
  voiding: boolean;
  onVoid: (reason: string) => void;
  onBack: () => void;
}) {
  const inv = p.invoice;
  const [catalogue, setCatalogue] = useState<Record<string, string>>({});
  useEffect(() => {
    let alive = true;
    void getServicesIncludingHidden().then((services) => { if (alive) setCatalogue(Object.fromEntries(services.map((s) => [s.id, s.name]))); }).catch(() => undefined);
    return () => { alive = false; };
  }, []);
  const snapshots = inv as unknown as { customerSnapshot?: Customer; vehicleSnapshot?: Vehicle };
  const customer = snapshots.customerSnapshot ?? p.customer;
  const vehicle = snapshots.vehicleSnapshot ?? p.vehicle;
  const html = buildInvoiceHtml({
    invoice: inv,
    catalogue,
    studio: { ...AUTODECK_ISSUER, name: p.studioName },
    customer: customer ?? null,
    vehicle: vehicle ? { make: vehicle.make, model: vehicle.model, registrationNumber: vehicle.registrationNumber } : null,
    appearance: "print",
  });
  const [reason, setReason] = useState("");
  const [pdfBusy,setPdfBusy]=useState(false),[pdfError,setPdfError]=useState<string|null>(null);
  async function downloadPdf(){if(pdfBusy)return;setPdfBusy(true);setPdfError(null);try{const{data}=await httpsCallable<{invoiceId:string},{url:string}>(functions,"getInvoicePdfUrl")({invoiceId:inv.id});window.open(data.url,"_blank","noopener,noreferrer")}catch{setPdfError("The PDF is not ready. Print it instead.")}finally{setPdfBusy(false)}}

  const sent = ["issued", "paid"].includes(inv.status);
  const pay = p.payment, left = billLeftPaise(inv);

  return (
    <div className="of-page">
      <div className="of-noprint"><Head title={inv.invoiceNumber || "Draft bill"} sub={[customer?.name, vehicle ? `${vehicle.make} ${vehicle.model}` : ""].filter(Boolean).join(", ")} onBack={p.onBack}><button type="button" className="of-go of-go--small" onClick={() => printInvoiceHtml(html)}>Print</button></Head></div>
      {p.message ? <p className="of-ok of-noprint" role="status">{p.message}</p> : null}
      <div className="of-cols of-cols--flat">
        <div className="of-bill">
          <iframe title="Bill" srcDoc={html} scrolling="no" onLoad={(e) => {
            const d = e.currentTarget.contentDocument;
            if (d) e.currentTarget.style.height = `${Math.ceil(d.body.scrollHeight)}px`;
          }} />
        </div>
        <div className="of-stack of-noprint">
          {sent ? <a className="of-btn" href={whatsappToCustomer(customerInvoiceMessage({ invoiceNumber: inv.invoiceNumber, totalPaise: inv.total, studioName: p.studioName, leftPaise: left }), customer?.phone)} target="_blank" rel="noopener noreferrer">Send on WhatsApp</a> : null}
          {INVOICE_PDF_ENABLED ? <button type="button" className="of-btn" disabled={pdfBusy || inv.pdfStatus !== "ready" || !inv.pdfPaid || Boolean(inv.removedLines?.length) || !sent} onClick={() => void downloadPdf()}>{pdfBusy ? "Opening" : "Download PDF"}</button> : null}
          {pdfError ? <p className="of-error" role="alert">{pdfError}</p> : null}
          <Sec title="Payment">
            {pay === undefined ? <p className="of-soft" role="status">Checking payment</p> : (
              <Rows>
                {pay ? <Row title={methodLabel(pay.method)} sub={statusLabel(pay.status)} end={formatPaise(pay.amount)} tone="plain" /> : <Row title={inv.settlementKind === "membership_covered" ? "Paid with a Club wash" : inv.storeOrderId ? "Nothing to pay" : "Not paid yet"} {...(left ? { ...(left < inv.total ? { sub: `${formatPaise(inv.total - left)} came in` } : {}), end: `${formatPaise(left)} to pay`, tone: "late" as const } : {})} />}
                {inv.refundedPaise ? <Row title="Given back" end={formatPaise(inv.refundedPaise)} tone="plain" /> : null}
              </Rows>
            )}
          </Sec>
          {inv.jobId || inv.storeOrderId || inv.bookingId || inv.customerId ? (
            <Rows>
              {inv.jobId ? <Row href={`/jobs/${inv.jobId}`} title="The visit" sub="Work done, photos, times" end="Open" /> : inv.bookingId ? <Row href={`/bookings/${inv.bookingId}`} title="The booking" end="Open" /> : null}
              {inv.storeOrderId ? <Row href={`/store?order=${inv.storeOrderId}`} title="The store order" end="Open" /> : null}
              {inv.customerId ? <Row href={`/customers/${inv.customerId}`} title={customer?.name ?? "The customer"} sub="Calls, visits, bills" end="Open" /> : null}
            </Rows>
          ) : null}
          {inv.status !== "void" && inv.settlementKind !== "membership_covered" && !inv.storeOrderId && pay !== undefined ? (
            <Fold title="Cancel this bill">
              {inv.status === "paid" || pay?.status === "completed" ? <p className="of-soft">It is paid. Give the money back first.</p> : (
                <form className="of-write" onSubmit={(e) => { e.preventDefault(); if (reason.trim()) p.onVoid(reason.trim()); }}>
                  <Named name="Why?"><input className="of-field" value={reason} onChange={(e) => setReason(e.target.value)} /></Named>
                  <button type="submit" className="of-btn" disabled={p.voiding || !reason.trim()}>{p.voiding ? "Saving" : "Cancel the bill"}</button>
                </form>
              )}
            </Fold>
          ) : null}
        </div>
      </div>
    </div>
  );
}
