import type{Firestore,Transaction}from'firebase-admin/firestore';
import{HttpsError}from'firebase-functions/v2/https';
import type{ServiceJob}from'@autodeck/core';
import { COLLECTIONS, SUBCOLLECTIONS } from "@autodeck/database";
import{visitReturnHash}from'./visit-return-hash.js';

const fail=():never=>{throw new HttpsError('failed-precondition','Review the original covered service before cancelling.');};
const ignored=new Set(['heldAfterCancel','heldAfterCancelAt','bayReleasedAt','bayReleasedBy','shelf','order','status','statusHistory','updatedAt','membershipWashUsed','visitCoveredCancellationId']);
export const coveredFinancial=(v:Record<string,any>)=>Object.fromEntries(Object.entries(v).filter(([k])=>!ignored.has(k)&&!['cancelledAt','cancelledBy','cancellationReason','cancellationFeePaise','cancellationFeeStatus'].includes(k)));

/** Historical zero invoice + consumed usage remain verifiable after restore.
 * The membership can have later legitimate usage, so no stale counter equality
 * is used as proof that this particular wash was restored. */
export async function readCancelledCoveredService(tx:Transaction,db:Firestore,job:ServiceJob,booking:Record<string,any>,invoice:Record<string,any>){
 const record=(await tx.get(db.collection(COLLECTIONS.visitCoveredCancellations()).doc(job.id))).data();
 if(!record||record['id']!==job.id||record['kind']!=='visit_covered_cancellation'||job.status!=='CANCELLED'||booking['status']!=='CANCELLED'||
   ['tenantId','studioId','customerId','vehicleId','visitId'].some(k=>record[k]!==job[k as keyof ServiceJob])||record['bookingId']!==job.bookingId||
   record['jobHash']!==visitReturnHash(coveredFinancial(job))||record['bookingHash']!==visitReturnHash(coveredFinancial(booking))||
   record['invoiceId']!==invoice['id']||record['invoiceHash']!==visitReturnHash(invoice)||
   (job as any).visitCoveredCancellationId!==job.id||booking['visitCoveredCancellationId']!==job.id||
   job.membershipWashUsed!==false||booking['membershipWashUsed']!==false||booking['cancelledAt']!==record['cancelledAt']||
   booking['cancelledBy']!=='admin'||booking['cancellationReason']!==record['reason']||booking['cancellationFeePaise']!==0||booking['cancellationFeeStatus']!=='none')return fail();
 const membershipRef=db.collection(COLLECTIONS.memberships()).doc(record['membershipId']),membership=(await tx.get(membershipRef)).data();
 const usage=(await tx.get(db.collection(SUBCOLLECTIONS.membershipUsage(record['membershipId'])).doc(record['usageId']))).data(),marker=(await tx.get(membershipRef.collection(COLLECTIONS.visitCancellationRestores()).doc(job.id))).data();
 if(!membership||membership['tenantId']!==job.tenantId||membership['customerId']!==job.customerId||!Number.isSafeInteger(membership['washesUsed'])||membership['washesUsed']<0||
   !usage||visitReturnHash(usage)!==record['usageHash']||!marker||marker['jobId']!==job.id||marker['bookingId']!==job.bookingId||marker['usageId']!==record['usageId']||
   marker['usageHash']!==record['usageHash']||marker['tenantId']!==job.tenantId||marker['customerId']!==job.customerId||marker['restoredWashes']!==1||marker['createdAt']!==record['cancelledAt']||marker['createdBy']!==record['cancelledBy'])return fail();
 return{jobId:job.id,membershipId:record['membershipId'],restoredWashes:1,returnedPaise:0};
}
