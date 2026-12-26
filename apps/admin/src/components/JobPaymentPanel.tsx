"use client";
import type { Booking, Customer, Invoice, Payment, PaymentMethod, ServiceJob } from "@autodeck/core";
import { bookedTimePassed, isFreeCheck, membershipCoveredLabel } from "@autodeck/core";
import { canOfferPayment, coveredSettlePanelVisible, coveredVisitSettlementNote, paymentPanelMode } from "../lib/payment-panel-state";
import { formatPaise } from "../lib/format";
import { statusLabel } from "../lib/status-label";
import { RETAINED_TRANSPORT_PREVIEW } from "../lib/use-retained-transport-preview";

const METHOD_LABEL: Record<string, string> = { cash: "Cash", upi_manual: "UPI", bank_transfer: "Bank transfer", razorpay_payment_link: "Online (Razorpay)" };

export function JobPaymentPanel({
  job,
  compact = false,
  booking,
  payment,
  invoice,
  customer,
  status,
  setStatus,
  method,
  setMethod,
  reference,
  setReference,
  linking,
  recording,
  confirming,
  onCreateLink,
  onRecordPayment,
  onConfirmCashPayment,
  onOpenInvoice,
  onRefreshPayment,
}: {
  job: ServiceJob;
  compact?: boolean;
  booking: Booking | null;
  payment: Payment | null | undefined;
  invoice: Invoice | null;
  customer: Customer | null;
  status: string | null;
  setStatus: (value: string | null) => void;
  method: PaymentMethod;
  setMethod: (value: PaymentMethod) => void;
  reference: string;
  setReference: (value: string) => void;
  linking: boolean;
  recording: boolean;
  confirming: boolean;
  onCreateLink: () => void;
  onRecordPayment: () => void;
  onConfirmCashPayment: () => void;
  onOpenInvoice: (invoiceId: string) => void;
  onRefreshPayment?:()=>void;
}) {
  async function copyLink(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setStatus("Link copied.");
    } catch {
      setStatus("Could not copy. Select the link and copy it.");
    }
  }

  function whatsappHref(url: string): string {
    const digits = (customer?.phone ?? "").replace(/\D/g, "");
    const first = (customer?.name ?? "").split(" ")[0] || "there";
    const text = `Hi ${first}, here is your AutoDeck bill of ${formatPaise(payment?.amount??job.totalAmount)}. Pay securely: ${url}`;
    return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
  }

  // Gate ON + covered + unsettled: the MembershipSettlement panel on this page is the
  // single tile for this state (status + one settle action); this panel stays out of the way.
  // Joined bookings switched on: the money card of the joined visit already shows this service's refund.
  if(RETAINED_TRANSPORT_PREVIEW&&job.visitId&&job.status==="CANCELLED"&&payment!==undefined&&!(payment as (Payment & {invoiceReviewNeeded?:boolean})|null)?.invoiceReviewNeeded)return null;
  if(job.status==="CANCELLED")return <section className="of-card of-block"><span className="of-label">Payment</span><p className="of-soft">This visit is cancelled. Do not take a payment.</p>{payment===undefined?<p className="of-soft">Loading</p>:payment?<><div className="of-kv"><span>Paid earlier</span><span>{formatPaise(payment.amount)} · {statusLabel(payment.status)}</span></div>{payment.status==="completed"&&job.paymentStatus!=="paid"&&!(payment as Payment & {invoiceReviewNeeded?:boolean}).invoiceReviewNeeded?<p className="of-soft">Payment is recorded, but the job payment status still needs office review. Do not collect again.</p>:null}{(payment as Payment & {invoiceReviewNeeded?:boolean}).invoiceReviewNeeded?<p className="of-soft">Money received, but this payment needs office review.</p>:null}</>:<p className="of-soft">No payment started.</p>}{job.combinedSettlement?<div className="of-kv"><span>Verified advance recorded</span><span>{formatPaise(job.combinedSettlement.advanceCapturedPaise??0)}</span></div>:null}{job.offlineSettlement?<div className="of-kv"><span>Offline receipts recorded</span><span>{formatPaise(job.offlineSettlement.appliedPaise)}</span></div>:null}<div className="of-acts">{invoice?<button type="button" className="of-btn" onClick={()=>onOpenInvoice(invoice.id)}>See the bill</button>:null}{onRefreshPayment?<button type="button" className="of-btn" onClick={onRefreshPayment}>Check payment again</button>:null}</div></section>;
  if(job.visitId)return null;
  if(job.cashReconciliationId && job.paymentStatus!=="paid")return <section className="of-card of-block"><span className="of-label">Payment</span><div role="status" className="of-error">Cash receipt under review</div><p className="of-soft">Do not collect or share the online link.</p>{onRefreshPayment?<button type="button" className="of-btn" onClick={onRefreshPayment}>Check payment again</button>:null}</section>;
  if(job.offlineSettlement && job.paymentStatus!=="paid")return <section className="of-card of-block"><span className="of-label">Offline receipt balance</span><p className="of-soft">Actual receipts already exist. Use the receipt register to record only new money actually received. Do not collect or record the full invoice total again.</p><div className="of-kv"><span>Balance due</span><span>{formatPaise(Math.max(0,job.totalAmount-(job.combinedSettlement?.advanceCapturedPaise??0)-job.offlineSettlement.appliedPaise))}</span></div></section>;
  if (coveredSettlePanelVisible(job, booking) || isFreeCheck(job)) return null;

  const payable=job.combinedPayment?(job.combinedSettlement?.balanceDuePaise??job.combinedPayment.payNowPaise):job.totalAmount;
  const combinedReady=!job.combinedPayment||job.combinedPayment.choice==="full"||Boolean(job.combinedSettlement?.advancePaymentId);
  const settled=compact&&job.paymentStatus==="paid"&&payment?.status==="completed"&&!(payment as Payment & {invoiceReviewNeeded?:boolean}).invoiceReviewNeeded;
  const Panel=settled?"details":"section";
  // One black button per page: taking the money leads only once the work is finished.
  const lead=!compact||job.status==="READY_FOR_DELIVERY"||job.status==="DELIVERED"?"of-btn of-btn--main":"of-btn";
  return (
          <Panel className="of-card of-block">
            {settled?<summary>Paid. See details</summary>:<span className="of-label">Payment</span>}
            {payment?.status==="completed"&&job.paymentStatus!=="paid"&&!(payment as Payment & {invoiceReviewNeeded?:boolean}).invoiceReviewNeeded?<p className="of-soft">Payment records are syncing. Do not collect another payment. Delivery stays on hold until the job is marked paid.</p>:null}
            {job.combinedPayment?<><div className="of-kv"><span>Verified advance</span><span>{formatPaise(job.combinedSettlement?.advanceCapturedPaise??0)}</span></div><div className="of-kv"><span>Balance due</span><span>{formatPaise(job.paymentStatus==="paid"?0:payable)}</span></div><p className="of-soft">Cash or bank money goes in Paid in parts.</p></>:null}
            {status && <p className="of-said" role="status">{status}</p>}
            {paymentPanelMode(payment) === "loading" ? (
              <p className="of-soft">Loading payment</p>
            ) : payment ? (
              <>
                <div className="of-kv"><span>{METHOD_LABEL[payment.method] ?? statusLabel(payment.method)}</span><span>{statusLabel((payment as Payment & {invoiceReviewNeeded?:boolean}).invoiceReviewNeeded ? "Received - needs review" : payment.status==="completed"&&job.paymentStatus!=="paid"?"Payment records syncing":payment.status)}</span></div>
                {(payment as Payment & {invoiceReviewNeeded?:boolean}).invoiceReviewNeeded ? <p className="of-soft">Money received, but this payment needs office review. The job is not marked paid. Do not collect another payment.</p> : null}
                <div className="of-kv"><span>Amount</span><span>{formatPaise(payment.amount)}</span></div>
                {(payment.status === "pending" || payment.status === "processing") &&
                  (payment.method === "razorpay_payment_link" ? (
                    <>
                      <p className="of-soft">Payment link sent. Not paid yet.</p>
                      {onRefreshPayment?<button type="button" className="of-btn" onClick={onRefreshPayment}>Check payment again</button>:null}
                      <p className="of-soft">Do not record or collect a second payment while the link is open.</p>
                      {payment.paymentUrl && (
                        <div className="of-acts">
                          <button type="button" className="of-btn" onClick={() => void copyLink(payment.paymentUrl as string)}>Copy link</button>
                          <a className="of-btn of-btn--main" href={whatsappHref(payment.paymentUrl)} target="_blank" rel="noreferrer">Send on WhatsApp</a>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="of-acts">
                      <button type="button" className="of-btn of-btn--main" onClick={() => void onConfirmCashPayment()} disabled={confirming}>
                        {confirming ? "Confirming…" : "Confirm money received"}
                      </button>
                    </div>
                  ))}
              </>
            ) : (
              <p className="of-soft">{membershipCoveredLabel(job) ?? (booking ? membershipCoveredLabel(booking) : null) ?? (job.paymentStatus === "partial" ? "Part paid" : "No payment started yet")}</p>
            )}
            {invoice && (
              <>
                <div className="of-kv"><span>Bill {invoice.invoiceNumber}</span><span>{statusLabel(invoice.status)}</span></div>
                <div className="of-acts">
                  <button type="button" className="of-btn" onClick={() => onOpenInvoice(invoice.id)}>See the bill</button>
                </div>
              </>
            )}
            {coveredVisitSettlementNote(job, booking) ? (
              <p className="of-soft">{coveredVisitSettlementNote(job, booking)}</p>
            ) : null}
            {!(booking && bookedTimePassed(booking, job.status)) && !membershipCoveredLabel(job) && !(booking && membershipCoveredLabel(booking)) && combinedReady && (job.combinedPayment ? payment!==undefined&&(!payment||["failed","cancelled"].includes(payment.status))&&job.paymentStatus!=="paid" : canOfferPayment(payment, job.paymentStatus).link) && (
              <div className="of-acts">
                <button type="button" className={lead} onClick={() => void onCreateLink()} disabled={linking}>
                  {linking ? "Making the link" : `Send ${formatPaise(payable)} payment link`}
                </button>
              </div>
            )}
            {!membershipCoveredLabel(job) && !(booking && membershipCoveredLabel(booking)) && !job.combinedPayment && canOfferPayment(payment, job.paymentStatus).counter && (
              <div className="of-in">
                <p className="of-label">Paid at the counter?</p>
                <label className="of-named">
                  <span>Paid with</span>
                  <select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
                    <option value="cash">Cash</option>
                    <option value="upi_manual">UPI</option>
                    <option value="bank_transfer">Bank transfer</option>
                  </select>
                </label>
                <label className="of-named">
                  <span>Payment reference</span>
                  <input value={reference} onChange={(e) => setReference(e.target.value)} />
                </label>
                <button type="button" className="of-btn" onClick={() => void onRecordPayment()} disabled={recording}>
                  {recording ? "Saving" : `Record ${formatPaise(job.totalAmount)} received`}
                </button>
              </div>
            )}
          </Panel>
  );
}
