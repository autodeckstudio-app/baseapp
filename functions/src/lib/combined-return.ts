import{heldAfterCancelFields}from'./bay-type-lock.js';
import {isDeepStrictEqual} from 'node:util';
import {HttpsError} from 'firebase-functions/v2/https';
import type {Firestore,Transaction} from 'firebase-admin/firestore';
import {bookedTotal,checkedCombinedPayment,cancelTerms,removedFromPayment,type Booking,type ServiceJob,type Payment} from '@autodeck/core';
import type {AuthorizedUser} from '@autodeck/auth';
import {combinedCheckoutEnabled} from './combined-booking.js';
import {readCancelReads,visitEnd,writeCancelRestores,planRefund} from './cancel-booking.js';
import {writeAuditLog} from '../middleware/audit.js';
import {readOldIntent,settledIntent,writeClosedPayment,writeSettledIntent} from './close-open-payments.js';
import {allocateCombinedReturn,type CombinedReturn} from './combined-return-state.js';
import { COLLECTIONS } from "@autodeck/database";
import { bookingKinds } from "./booking-kinds.js";
export {allocateCombinedReturn,combinedReturnTotals,type CombinedReturn,type ReturnEntry} from './combined-return-state.js';
function fail(message:string):never{throw new HttpsError('failed-precondition',message);}
function amount(n:unknown):n is number{return typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;}
/** All reads are transactional, bounded and bound to the same booking/job/customer. Existing return history never gets reallocated.
 * Money that belongs to a service taken off (serviceRemovals) is on its way back or back already: it is left out of what the visit holds.
 * usedTransport: the car was fetched and the visit goes on, so nothing about its transport is given back here. */
export async function readCombinedFunding(db:Firestore,tx:Transaction,b:Booking,allowOpen=false,usedTransport=false){
 if(!combinedCheckoutEnabled()||!b.combinedPayment)fail('Combined returns are not active.');
 let cp;try{cp=checkedCombinedPayment(b.combinedPayment,b.totalAmount);}catch{fail('Combined price snapshot needs review.');}
 const jobs=await tx.get(db.collection(COLLECTIONS.jobs()).where('bookingId','==',b.id).limit(2));if(jobs.size!==1)fail('Exactly one bound job is required.');const jobDoc=jobs.docs[0]!,j=jobDoc.data()as ServiceJob;
 if(j.id!==jobDoc.id||j.tenantId!==b.tenantId||j.studioId!==b.studioId||j.customerId!==b.customerId||bookedTotal(j)!==b.totalAmount||!isDeepStrictEqual(j.combinedPayment,b.combinedPayment)||!isDeepStrictEqual(j.priceBreakdown,b.priceBreakdown))fail('Combined job binding changed.');
 const transport=await tx.get(db.collection(COLLECTIONS.pickupRequests()).doc(b.id));const logistics=transport.data();if(logistics&&(logistics['tenantId']!==b.tenantId||logistics['customerId']!==b.customerId||logistics['studioId']!==b.studioId||logistics['bookingId']!==b.id))fail('Transport scope needs review.');if(!usedTransport&&logistics&&(logistics['status']==='DONE'||logistics['pickupCompletedAt']||logistics['dropCompletedAt']))fail('Used transport needs a separate reviewed adjustment. No unused-transport refund is assumed.');
 const [payments,receipts]=await Promise.all([tx.get(db.collection(COLLECTIONS.payments()).where('bookingId','==',b.id).limit(21)),tx.get(db.collection(COLLECTIONS.offlineReceipts()).where('jobId','==',j.id).limit(101))]);
 if(payments.size>20||receipts.size>100)fail('Funding history needs review.');
 const funding:{key:string;paymentId:string|null;method:string;capturedPaise:number;advance:boolean}[]=[],sources=new Map<string,Payment>(),openPayments:Payment[]=[];let advanceFound=false;let projection:Payment|null=null;
 for(const doc of payments.docs){const p=doc.data()as Payment&{offlineReceiptSettlement?:boolean;invoiceReviewNeeded?:boolean};if(p.id!==doc.id||p.tenantId!==b.tenantId||p.studioId!==b.studioId||p.customerId!==b.customerId||p.currency!==b.priceBreakdown.currency||p.bookingId!==b.id)fail('Payment funding scope changed.');if(p.status==='pending'||p.status==='processing'){if(!allowOpen)fail('An unresolved payment must finish its payment check before a return.');const expected=p.id===b.advancePaymentId&&cp.choice==='advance20'?p.targetType==='booking'&&p.jobId===null&&p.amount===cp.payNowPaise:p.targetType==='job'&&p.jobId===j.id&&p.amount===(cp.choice==='advance20'?cp.balancePaise:cp.totalPaise);if(!expected||p.method!=='razorpay_payment_link'||p.refundAmount||p.externalReturnRecordId||p.overpayments?.length||p.invoiceReviewNeeded)fail('Open payment binding needs review.');openPayments.push(p);continue;}if(p.status==='failed'||p.status==='cancelled')continue;const off=removedFromPayment(b,p.id),kept=p.amount-off.owedPaise;if(!(p.status==='completed'||off.returnedPaise>0&&['partially_refunded','refunded'].includes(p.status))||(p.refundAmount??0)!==off.returnedPaise||p.externalReturnRecordId||p.overpayments?.length||p.invoiceReviewNeeded)fail('Existing payment return or anomaly needs review.');if(!amount(p.amount)||p.amount<=0||!amount(kept))fail('Captured amount is invalid.');
  if(p.offlineReceiptSettlement){if(projection||p.jobId!==j.id||p.amount!==j.offlineSettlement?.appliedPaise)fail('Receipt settlement projection needs review.');projection=p;continue;}
  const advance=p.id===b.advancePaymentId;
  if(advance){if(cp.choice!=='advance20'||p.targetType!=='booking'||p.jobId!==null||p.amount!==(cp.heldAdvancePaise??cp.payNowPaise)||!b.advancePaidAt||p.method!=='razorpay_payment_link'&&!b.order)fail('Advance evidence changed.');advanceFound=true;}else if(p.targetType!=='job'||p.jobId!==j.id||kept>(cp.choice==='advance20'?cp.balancePaise:cp.totalPaise)+Math.max(0,j.additionalWorkDelta))fail('Balance payment binding changed.');
  if(p.method==='razorpay_payment_link'&&!p.razorpayPaymentId)fail('Provider capture identity is missing.');
  if(!['razorpay_payment_link','cash','upi_manual','bank_transfer'].includes(p.method))fail('Funding method needs review.');
  const refunds=await tx.get(db.collection(COLLECTIONS.refundRequests()).where('paymentId','==',p.id).limit(21));const marker=await tx.get(db.collection(COLLECTIONS.paymentEvents()).doc(`refund_${p.id}`));const ours=(id:unknown)=>typeof id==='string'&&off.requestIds.includes(id);if(refunds.size>20||refunds.docs.some(d=>d.data()['status']!=='failed'&&!ours(d.id)&&!ours(d.data()['requestId']))||marker.exists&&!ours(marker.data()?.['outboxRequestId']))fail('Existing refund review prevents reallocation.');if(kept===0)continue;
  sources.set(p.id,p);funding.push({key:p.id,paymentId:p.id,method:p.method,capturedPaise:kept,advance});
 }
 let receiptPaid=0;for(const row of receipts.docs){const r=row.data();if(r['tenantId']!==b.tenantId||r['studioId']!==b.studioId||r['customerId']!==b.customerId||r['bookingId']!==b.id||r['jobId']!==j.id||r['method']!=='cash'||!amount(r['appliedPaise'])||r['appliedPaise']<=0)fail('Actual receipt funding needs review.');receiptPaid+=r['appliedPaise'];}
 if(receiptPaid){if(!j.offlineSettlement||receiptPaid!==j.offlineSettlement.appliedPaise||receipts.size!==j.offlineSettlement.receiptCount)fail('Actual receipt ledger does not reconcile.');funding.push({key:`receipts_${j.id}`,paymentId:projection?.id??null,method:'cash',capturedPaise:receiptPaid,advance:false});}else if(j.offlineSettlement?.appliedPaise)fail('Actual receipt ledger is missing.');
 const paidPaise=funding.reduce((n,f)=>n+f.capturedPaise,0);if(projection&&!receiptPaid)fail('Receipt projection has no actual funding.');
 if(!amount(paidPaise)||paidPaise>Math.max(b.totalAmount,j.totalAmount)||funding.filter(f=>!f.advance&&f.method==='razorpay_payment_link').length>1||(cp.choice==='advance20'&&paidPaise>0&&!advanceFound))fail('Funding does not reconcile to the combined visit.');
 return{j,jobDoc,funding,sources,paidPaise,openPayments};
}
export async function decideCombinedReturn(db:Firestore,user:AuthorizedUser,data:{bookingId:string;reason:string;feeAction:'charge'|'waive';preview?:boolean|undefined;paymentCheck?:{confirmed:true;note:string}|undefined},actor:'admin'|'customer',kind:'cancellation'|'no_show',chargePaise?:number|null,closed:readonly string[]=[],stop?:{payPaise:number}):Promise<{success?:boolean;[key:string]:unknown}>{
 return db.runTransaction(async tx=>{
  const ref=db.collection(COLLECTIONS.bookings()).doc(data.bookingId),b=(await tx.get(ref)).data()as Booking&{combinedReturn?:CombinedReturn;noShowResolution?:string}|undefined;
  if(!b)throw new HttpsError('not-found','Booking not found.');if(!['admin','customer'].includes(user.claims.role)||b.tenantId!==user.claims.tenantId||(user.claims.studioId&&user.claims.studioId!==b.studioId))throw new HttpsError('permission-denied','Booking scope unavailable.');
  if(actor==='customer'){const c=(await tx.get(db.collection(COLLECTIONS.customers()).doc(b.customerId))).data();if(!c||c['authUid']!==user.uid||c['tenantId']!==b.tenantId||c['deletedAt'])throw new HttpsError('permission-denied','Customer scope changed.');}
  if(b.combinedReturn)return{success:true,alreadyCancelled:true,...b.combinedReturn};
  if(kind==='no_show'?(b.status!=='CANCELLED'||!b.missedAt||b.noShowResolution):['CANCELLED','EXPIRED','COMPLETED'].includes(b.status))fail('Booking status does not allow this decision.');
  const oldIntent=await readOldIntent(tx,db,b);
  // Open links are closed by the caller first (lib/close-open-payments.ts). One that appeared since then stops the cancel, never slips past it.
  const f=await readCombinedFunding(db,tx,b,true);if(!data.preview&&f.openPayments.some(p=>!closed.includes(p.id)))fail('An online payment was just started on this booking. Nothing is cancelled. Try again.');if(b.visitId||f.j.visitId)fail('Review this shared visit before cancelling through the office payment flow.');if(kind==='cancellation'&&!(stop?['VEHICLE_RECEIVED','IN_PROGRESS']:['PENDING_VEHICLE','STANDBY','VEHICLE_RECEIVED']).includes(f.j.status))fail('Work has started. Admin must review the visit.');
  const categories = await bookingKinds(db, b, (r) => tx.get(r));
  const terms=cancelTerms(b,{categories,scheduledAtMs:Date.parse(b.scheduledAt),nowMs:Date.now()}),policyFeePaise=stop?stop.payPaise:terms.feePaise;if(stop&&stop.payPaise>f.paidPaise)fail('They have not paid that much yet.');
  if(kind==='no_show'&&data.feeAction==='charge'&&chargePaise!==null&&chargePaise!==undefined&&chargePaise!==policyFeePaise)throw new HttpsError('invalid-argument','Use the charge shown, or refund it all.');
  const financial=planRefund({paidPaise:f.paidPaise,feePaise:policyFeePaise,waive:data.feeAction==='waive'}),entries=allocateCombinedReturn(f.funding,financial.feePaise),now=new Date().toISOString();
  const plan:CombinedReturn={version:2,kind,jobId:f.j.id,paidPaise:f.paidPaise,feePaise:f.paidPaise?financial.feePaise:0,refundPaise:financial.refundPaise,entries,status:'awaiting_admin',reason:data.reason,createdAt:now,approvedBy:null,approvedAt:null,...(stop?{stopped:true as const}:{})};
  const summary={...financial,policyFeePaise,method:'combined_original_methods',manualRefund:entries.some(e=>e.method!=='razorpay_payment_link'&&e.returnPaise>0),allocation:entries};if(data.preview)return{preview:true,...summary};
  const reads=kind==='cancellation'?await readCancelReads(tx,db,b,b.id):null;
  for(const p of f.openPayments)writeClosedPayment(tx,db,p,user,now);writeSettledIntent(tx,oldIntent,user.uid,now);
  if(reads)writeCancelRestores(tx,reads,b,b.id,user,now,'Combined booking cancelled',true,visitEnd(stop?'waive':data.feeAction,terms.free));
  tx.update(ref,{...settledIntent(b),combinedReturn:plan,...(kind==='cancellation'?{status:'CANCELLED',cancelledAt:now,cancelledBy:actor,cancellationReason:data.reason,cancellationFeePaise:financial.feePaise,cancellationFeeStatus:financial.feeStatus}:{noShowResolution:data.feeAction==='waive'?'waive':'charge',noShowChargePaise:financial.feePaise,noShowResolvedAt:now,noShowResolvedBy:user.uid,noShowReason:data.reason}),manualRefundDuePaise:entries.filter(e=>e.method!=='razorpay_payment_link').reduce((n,e)=>n+e.returnPaise,0),refundedPaise:0,refundStatus:financial.refundPaise>0?'awaiting_approval':'none',updatedAt:now});
  if(kind==='cancellation')tx.update(f.jobDoc.ref,{...heldAfterCancelFields(f.j,now),status:'CANCELLED',statusHistory:[...(f.j.statusHistory??[]),{status:'CANCELLED',changedAt:now,changedBy:user.uid,notes:data.reason}],updatedAt:now});
  writeAuditLog(tx,{action:kind==='no_show'?'booking.noshow_resolved':'booking.cancelled',entityType:'Booking',entityId:b.id,user,studioId:b.studioId,after:{feePaise:financial.feePaise,refundReviewPaise:financial.refundPaise,originalMethods:true,...(stop?{workStopped:true}:{})}});
  return{success:true,resolved:kind==='no_show',resolution:data.feeAction==='waive'?'waive':'charge',chargePaise:financial.feePaise,refundRequestId:null,...summary};
 });
}
