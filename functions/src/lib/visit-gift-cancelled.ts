import type{Firestore,Transaction}from'firebase-admin/firestore';
import{HttpsError}from'firebase-functions/v2/https';
import { COLLECTIONS } from "@autodeck/database";
import{visitReturnHash}from'./visit-return-hash.js';

const fail=():never=>{throw new HttpsError('failed-precondition','Original gift redemption needs Admin review.');};
export const giftFinancial=(v:Record<string,any>)=>Object.fromEntries(Object.entries(v).filter(([k])=>!['heldAfterCancel','heldAfterCancelAt','bayReleasedAt','bayReleasedBy','shelf','order','status','statusHistory','updatedAt','visitGiftCancellationId','cancelledAt','cancelledBy','cancellationReason','cancellationFeePaise','cancellationFeeStatus'].includes(k)));

/** Historical benefit decision, not a claim that a restored gift is still unused. */
export async function readCancelledGiftService(tx:Transaction,db:Firestore,job:Record<string,any>,booking:Record<string,any>){
 const r=(await tx.get(db.collection(COLLECTIONS.visitGiftCancellations()).doc(job['id']))).data();
 if(!r||r['kind']!=='visit_gift_cancellation'||r['id']!==job['id']||['tenantId','studioId','customerId','vehicleId','visitId','jobId'].some(k=>r[k]!==job[k==='jobId'?'id':k])||job['status']!=='CANCELLED'||booking['status']!=='CANCELLED'||job['visitGiftCancellationId']!==job['id']||booking['visitGiftCancellationId']!==job['id']||r['jobHash']!==visitReturnHash(giftFinancial(job))||r['bookingHash']!==visitReturnHash(giftFinancial(booking))||r['review']?.bookingId!==job['bookingId']||r['review']?.giftId!==booking['giftId']||r['result']?.returnedPaise!==0||r['result']?.decision!==r['review']?.decision||!['restore_original_gift','keep_refunded','keep_void'].includes(r['result']?.decision)||booking['cancelledAt']!==r['cancelledAt']||booking['cancellationReason']!==r['reason']||booking['cancelledBy']!=='admin'||booking['cancellationFeePaise']!==0||booking['cancellationFeeStatus']!=='none')return fail();
 return{jobId:job['id'] as string,benefit:'gift' as const,decision:r['result']['decision'] as 'restore_original_gift'|'keep_refunded'|'keep_void',returnedPaise:0};
}
