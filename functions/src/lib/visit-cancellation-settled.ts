import type{Firestore,Transaction}from'firebase-admin/firestore';
import { COLLECTIONS } from "@autodeck/database";
import{HttpsError}from'firebase-functions/v2/https';
import{readVisitBilling}from'./visit-billing.js';

const fail=():never=>{throw new HttpsError('failed-precondition','Cancellation charge settlement needs review.');};

/** Mandatory at each physical release boundary, including visits whose active
 * jobs still use legacy invoices and therefore skip shared invoice reads. */
export async function assertVisitCancellationChargesSettled(tx:Transaction,db:Firestore,visitId:string){
 const v=(await tx.get(db.collection(COLLECTIONS.carVisits()).doc(visitId))).data();if(!v||!Array.isArray(v['jobIds'])||v['jobIds'].length>20)return fail();
 for(const id of v['jobIds']){const j=(await tx.get(db.collection(COLLECTIONS.jobs()).doc(id))).data();if(!j||j['visitId']!==visitId)return fail();if(!j['bookingId'])continue;const b=(await tx.get(db.collection(COLLECTIONS.bookings()).doc(j['bookingId']))).data();if(!b)return fail();if(j['visitCancellationChargeId']||b['visitCancellationChargeId']||b['cancellationFeePaise']>0){const billing=await readVisitBilling(tx,db,visitId);if(billing.chargeReviews.some(c=>c.summary.balancePaise>0))throw new HttpsError('failed-precondition','Settle the cancelled service charge before handover or drop.');return;}}
}
