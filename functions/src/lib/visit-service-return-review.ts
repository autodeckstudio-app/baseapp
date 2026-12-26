import {visitReturnHash} from './visit-service-return-state.js';
import {retainedTransportChargeBasis} from './visit-retained-transport-charge-basis.js';
import {readRetainedTransportProof} from './visit-transport-retention-state.js';
import {readVisitTransportReturnReview} from './visit-transport-return-review.js';
import { createHash } from 'node:crypto';
import type { Firestore, Transaction } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { type Booking, visitAfterCancel, visitServiceCharge } from '@autodeck/core';
import { readVisitBilling } from './visit-billing.js';
import { readVisitOnlineProof } from './visit-online-proof.js';
import { allocateCombinedReturn } from './combined-return-state.js';
import { COLLECTIONS } from "@autodeck/database";
import { bookingKinds } from "./booking-kinds.js";
const fail = (): never => { throw new HttpsError('failed-precondition','Original visit return funding needs review.'); };

/** INTERNAL read-only cancellation review, not a cancellation/refund approval.
 * Complete billing proof is checked first. Only the target service's share of
 * each original source is considered; sibling applications remain untouched.
 * No provider call, invoice rewrite, reservation or automatic transport removal.
 * Existing benefit and transport decisions stay explicit blockers. */
type TransportChoice={reviewToken:string;unusedLegs:('pickup'|'drop')[]};
export async function readVisitServiceReturnReview(tx: Transaction, db: Firestore, visitId: string, jobId: string, nowMs: number, transportChoice?:TransportChoice,ours=false) {
 return readServiceReturnReview(tx,db,visitId,jobId,nowMs,transportChoice,false,ours);
}
/** DORMANT read-only design candidate. Not accepted by the cancellation plan or
 * writer. It exposes partial/unfunded retained charges for integration work,
 * never enables cancellation, creates debt, approves returns or issues invoices.
 * Parent execution must authenticate scope before calling this private reader. */
export async function readVisitRetainedTransportChargeCandidate(tx:Transaction,db:Firestore,visitId:string,jobId:string,nowMs:number,transportChoice:TransportChoice,ours=false){
 const review=await readServiceReturnReview(tx,db,visitId,jobId,nowMs,transportChoice,true,ours),t=review.transport;
 if(!t)return fail();const scope=await readVisitBilling(tx,db,visitId),target=scope.members.find(m=>m.job.id===jobId);if(!target)return fail();
 const basis=retainedTransportChargeBasis(target.job.priceBreakdown,t.review.retainedLegs),retainedFundingPaise=review.entries.reduce((n,e)=>n+e.retainedPaise,0);
 // What they paid covers the trip first; the late charge is part of what was left (readServiceReturnReview). Never borrow a sibling's money.
 const tripPaise=retainedFundingPaise-review.feePaise,funding={state:'exact_transport_only' as const,appliedPaise:tripPaise,duePaise:basis.amountPaise-tripPaise};
 if(basis.amountPaise!==review.transportRetainedPaise||funding.duePaise<0||tripPaise<0)return fail();
 const candidate={kind:'visit_retained_transport_charge_candidate' as const,status:'review_only' as const,tenantId:scope.visit.tenantId,studioId:scope.visit.studioId,customerId:scope.visit.customerId,vehicleId:scope.visit.vehicleId,visitId,jobId,bookingId:target.job.bookingId,
  sourceToken:scope.review.reviewToken,moneyToken:scope.moneyTokens.get(jobId)!,requestToken:t.review.requestToken,basis,originalInvoiceId:review.invoiceId,
  issuance:review.invoiceId?'already_issued_original' as const:basis.amountPaise===0?'no_positive_charge' as const:'separate_retained_obligation_required' as const,
  funding,policyFeePaise:review.feePaise,totalRetainedFundingPaise:retainedFundingPaise,totalRetainedDuePaise:review.feeDuePaise,returnReview:review};
 return{...candidate,candidateToken:visitReturnHash(candidate)};
}
async function readServiceReturnReview(tx: Transaction, db: Firestore, visitId: string, jobId: string, nowMs: number, transportChoice:TransportChoice|undefined,partialTransportCandidateOnly:boolean,ours:boolean) {
  const scope = await readVisitBilling(tx,db,visitId), target=scope.members.find(m=>m.job.id===jobId), line=scope.review.lines.find(l=>l.jobId===jobId);
  if (!target || !line || !target.booking || !Number.isFinite(nowMs) || scope.visit.activeHandoverId ||
    !['PENDING_VEHICLE','STANDBY','VEHICLE_RECEIVED'].includes(target.job.status) || ['CANCELLED','EXPIRED','COMPLETED'].includes(target.booking['status'])) return fail();
  if (target.booking['membershipId'] || target.booking['giftId'] || target.booking['membershipWashUsed']) return fail();
  const hasTransport=scope.visit.transportJobId===jobId||target.member.transportRequested||target.member.pickupFee>0||target.member.dropFee>0;
  const transport=transportChoice?await readVisitTransportReturnReview(tx,db,visitId,jobId,transportChoice.unusedLegs):null;
  if(hasTransport&&!transport||!hasTransport&&transportChoice||transport&&(transport.reviewToken!==transportChoice!.reviewToken||transport.needsUnusedLegDecision||!partialTransportCandidateOnly&&line.appliedPaise!==target.job.totalAmount))return fail();
  const originalRequest=transport?(await tx.get(db.collection(COLLECTIONS.pickupRequests()).doc(transport.requestId))).data()!:null;
  const categories = await bookingKinds(db, { ...target.booking, serviceId: target.job.serviceId }, (ref) => tx.get(ref));
  const scheduledAtMs=Date.parse(target.booking['scheduledAt']);if(!Number.isFinite(scheduledAtMs)) return fail();
  const after=visitAfterCancel(scope.visit,scope.members.map(m=>m.member),jobId);
  // A later final-service removal must not strand transport retained by an
  // earlier service cancellation. Re-review unused/future legs explicitly.
  if(!transport&&after.continuingJobIds.length===0&&scope.visit.transportJobId&&scope.visit.transportJobId!==jobId){
    const anchor=scope.members.find(m=>m.job.id===scope.visit.transportJobId);
    if(anchor?.job.status==='CANCELLED'){
      const retained=(await tx.get(db.collection(COLLECTIONS.visitTransportRetentions()).doc(anchor.job.id))).data();
      if(retained){const{readVisitRetentionOwner}=await import('./visit-retained-charge.js'),owner=await readVisitRetentionOwner(tx,db,anchor.job.id);
        const transportProof=await readRetainedTransportProof(tx,db,owner.record,owner.review);
        if(transportProof.physicalState==='open')return fail();}
    }
  }
  const [payments,receipts,online] = await Promise.all([
    tx.get(db.collection(COLLECTIONS.payments()).where('bookingId','==',target.job.bookingId).limit(21)),
    tx.get(db.collection(COLLECTIONS.offlineReceipts()).where('jobId','==',jobId).limit(101)),
    tx.get(db.collection(COLLECTIONS.visitOnlineApplications()).where('jobId','==',jobId).limit(21)),
  ]);
  if(payments.size>20||receipts.size>100||online.size>1)return fail();
  type Source={key:string;paymentId:string|null;method:string;capturedPaise:number;advance:boolean;providerPaymentId:string|null;originalReceiptId:string|null};
  const funding:Source[]=[];
  for(const doc of payments.docs){const p=doc.data();if(p['status']!=='completed'||p['offlineReceiptSettlement'])continue;
    funding.push({key:'payment_'+doc.id,paymentId:doc.id,method:p['method'],capturedPaise:p['amount'],advance:target.booking['advancePaymentId']===doc.id,providerPaymentId:p['razorpayPaymentId']??null,originalReceiptId:null});}
  for(const doc of receipts.docs){const r=doc.data();funding.push({key:'offline_'+doc.id,paymentId:null,method:r['method'],capturedPaise:r['appliedPaise'],advance:false,providerPaymentId:null,originalReceiptId:r['visitReceiptId']??doc.id});}
  for(const doc of online.docs){const a=doc.data(),proof=await readVisitOnlineProof(tx,db,a['receiptId']);
    funding.push({key:'online_'+doc.id,paymentId:null,method:'razorpay_payment_link',capturedPaise:a['appliedPaise'],advance:false,providerPaymentId:proof.capture['providerPaymentId'],originalReceiptId:proof.receipt['id']});}
  const paidPaise=funding.reduce((n,f)=>n+f.capturedPaise,0);
  if(paidPaise!==line.appliedPaise||!Number.isSafeInteger(paidPaise)||funding.some(f=>!Number.isSafeInteger(f.capturedPaise)||f.capturedPaise<=0||f.method==='razorpay_payment_link'&&!f.providerPaymentId))return fail();
  const transportRetainedPaise=transport?.retainedTransportPaise??0;
  // A trip that was made is paid first. The late charge comes from what is left, so it never becomes a debt. What earlier
  // cancels on this visit cost is saved with the review: it counts towards the highest charge of the visit.
  const policy={categories,scheduledAtMs,othersGoOn:after.continuingJobIds.length>0,ours,chargedPaise:scope.members.reduce((n,m)=>n+(m.job.id!==jobId&&m.job.status==='CANCELLED'?m.booking?.['cancellationFeePaise']??0:0),0),paidPaise:Math.max(0,paidPaise-transportRetainedPaise)};
  const feePaise=visitServiceCharge(target.booking as Booking,{...policy,nowMs});
  const retainedPaise=Math.min(paidPaise,feePaise+transportRetainedPaise),entries=allocateCombinedReturn(funding,retainedPaise).map(e=>({...e,providerPaymentId:funding.find(f=>f.key===e.key)!.providerPaymentId,originalReceiptId:funding.find(f=>f.key===e.key)!.originalReceiptId}));
  const review={visitId,jobId,transport:transport?{review:transport,originalRequest}:null,transportRetainedPaise,moneyToken:scope.moneyTokens.get(jobId)!,sourceToken:scope.review.reviewToken,feePaise,...(feePaise||ours?{policy}:{}),feeReason:after.reason,continuingJobIds:after.continuingJobIds,paidPaise,retainedPaise,feeDuePaise:Math.max(0,feePaise+transportRetainedPaise-retainedPaise),returnPaise:paidPaise-retainedPaise,invoiceId:line.invoiceId,entries};
  return{...review,reviewToken:createHash('sha256').update(JSON.stringify(review)).digest('hex')};
}
