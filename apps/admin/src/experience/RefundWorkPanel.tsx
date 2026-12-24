"use client";

// Refunds that still need the owner: large ones to confirm, ones on hold, and older records to check.
import Link from "next/link";
import { useState } from "react";
import { refundStartOverdue } from "@autodeck/core";
import { readableErrorMessage } from "@autodeck/ui/readable-error";
import { formatDateTime, formatPaise } from "../lib/format";
import type { RefundWork } from "../lib/refund-work-service";
import { statusLabel } from "../lib/status-label";

type Names = Record<string, string>;
const officeError = (e: string) => readableErrorMessage(e, "These records could not load. Check your connection and retry.") ?? e;
const Tag = ({ label }: { label: string }) => <em className="of-tag">{label}</em>;

const REFUND_STATUS_LABEL:Record<string,string>={awaiting_second_approval:"Waiting for you to confirm",reserved:"Ready to send",submitting:"Sending",submitted:"Sent to Razorpay",accepted:"Accepted by Razorpay",ambiguous:"Needs checking",failed:"On hold"};
/** Rule C: confirm or decline a refund above Rs 5,000, with a note that goes on the record. */
function SecondApproval({busy,onDecide}:{busy:boolean;onDecide:(decision:"approve"|"decline",note:string)=>void}){
 const[note,setNote]=useState("");
 const ready=note.trim().length>=3&&!busy;
 return <div className="of-answer"><label className="of-answer"><span>Note for the record</span><input className="of-field" value={note} maxLength={300} placeholder="What you checked" onChange={e=>setNote(e.target.value)}/></label><div className="of-btns"><button type="button" className="of-btn of-btn--main" disabled={!ready} onClick={()=>onDecide("approve",note.trim())}>{busy?"Saving…":"Confirm refund"}</button><button type="button" className="of-btn" disabled={!ready} onClick={()=>onDecide("decline",note.trim())}>Decline</button></div></div>;
}
export function RefundWorkPanel(p:{work:RefundWork|null;loading:boolean;error:string|null;running:boolean;reconciling?:boolean;actionsEnabled:boolean;names?:Names;onRun:()=>void;onReconcile?:()=>void;onContinueScan?:()=>void;onOpenInvoice:(id:string)=>void;decidingId?:string|null;onDecide?:(requestId:string,decision:"approve"|"decline",note:string)=>void}){
 const[confirmSend,setConfirmSend]=useState(false);
 if(p.error)return <div className="of-card of-note" role="alert"><strong>Can't load refunds</strong><p>{officeError(p.error)}</p></div>;
 if(p.loading||!p.work)return <p className="of-soft" role="status">Checking refunds</p>;
 const{requests,reviewPayments,legacyClaims,legacyScanComplete}=p.work;
 if(!requests.length&&!reviewPayments.length&&!legacyClaims.length&&legacyScanComplete)return null;
 const count=requests.length+reviewPayments.length+legacyClaims.length;
 return <section className="of-card of-refunds" aria-label="Refunds"><header className="of-refunds-top"><div><strong>Refunds</strong> <span className="of-soft">{count}{legacyScanComplete?'':'+'} to review</span></div>{legacyClaims.length>0&&p.onReconcile?<button type="button" className="of-btn" disabled={p.reconciling||!p.actionsEnabled} onClick={p.onReconcile}>{p.reconciling?'Checking…':'Check status'}</button>:null}</header>
 {requests.map(r=><div key={r.id} className="of-refund"><div><strong>{(r.amountPaise===null||r.amountPaise===undefined)?'-':formatPaise(r.amountPaise)}</strong> <Tag label={REFUND_STATUS_LABEL[r.status]??'Needs checking'}/>{r.createdAt&&['reserved','failed','ambiguous','awaiting_second_approval'].includes(r.status)&&refundStartOverdue(r.createdAt,new Date().toISOString())?<> <Tag label="Over 2 working days"/></>:null}{r.status==='awaiting_second_approval'&&p.onDecide?<SecondApproval busy={p.decidingId===r.id} onDecide={(d,n)=>p.onDecide?.(r.id,d,n)}/>:null}</div><div className="of-btns">{r.bookingId?<Link className="of-btn" href={`/bookings/${r.bookingId}`}>Booking</Link>:r.jobId?<Link className="of-btn" href={`/jobs/${r.jobId}`}>Job</Link>:null}<details className="of-more-in"><summary>Details</summary><span>{r.updatedAt?formatDateTime(r.updatedAt):''}</span>{r.lastError?<p>{r.lastError}</p>:null}{r.providerRefundId?<p>{r.providerRefundId}</p>:null}</details></div></div>)}
 {legacyClaims.map(c=><div key={c.paymentId} className="of-refund"><div><strong>{(c.amount===null||c.amount===undefined)?'-':formatPaise(c.amount)}</strong> <Tag label={c.reconcileState==='held'?'On hold':'Check refund record'}/></div><div className="of-btns"><Link className="of-btn" href={`/payments?search=${c.paymentId}`}>Payment</Link><details className="of-more-in"><summary>Details</summary><p>Payment status: {statusLabel(c.paymentStatus??'unknown')}</p><p>{c.claimedAt?formatDateTime(c.claimedAt):''}</p>{c.reconcileNote?<p>{c.reconcileNote}</p>:null}<p>Checks provider status; never submits a new refund.</p></details></div></div>)}
 {reviewPayments.map(x=><div key={x.id} className="of-refund"><div><strong>{(x.refundAmount===null||x.refundAmount===undefined)?'-':formatPaise(x.refundAmount)}</strong> <Tag label="Check invoice"/></div><div className="of-btns">{x.invoiceId?<button type="button" className="of-btn" onClick={()=>p.onOpenInvoice(x.invoiceId??'')}>Invoice</button>:<Link className="of-btn" href={`/payments?search=${x.id}`}>Payment</Link>}<details className="of-more-in"><summary>Details</summary><p>{(x.amount===null||x.amount===undefined)?'':`${formatPaise(x.amount)} captured`}</p><p>{x.customerId?p.names?.[x.customerId]??'Customer':''}</p><p>{x.invoiceId?'Linked invoice needs review.':'No linked invoice. Check the payment record.'}</p></details></div></div>)}
 {!legacyScanComplete&&p.onContinueScan?<button type="button" className="of-btn" disabled={p.reconciling} onClick={p.onContinueScan}>Load older records</button>:null}
 {requests.length>0?<div className="of-refund-send">{confirmSend?<div className="of-answer"><span>Send reserved refunds to Razorpay?</span><div className="of-btns"><button type="button" className="of-btn of-btn--main" disabled={p.running||!p.actionsEnabled} onClick={()=>{setConfirmSend(false);p.onRun()}}>Confirm send refunds</button><button type="button" className="of-btn" onClick={()=>setConfirmSend(false)}>Go back</button></div></div>:<button type="button" className="of-btn" disabled={p.running||!p.actionsEnabled} onClick={()=>setConfirmSend(true)}>{p.running?'Sending…':'Send ready refunds'}</button>}</div>:null}
 {!p.actionsEnabled?<span className="of-soft">Refund actions unavailable</span>:null}
 </section>;
}
