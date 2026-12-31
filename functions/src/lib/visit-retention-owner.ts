import type{Firestore,Transaction}from'firebase-admin/firestore';
import{HttpsError}from'firebase-functions/v2/https';
import { COLLECTIONS } from "@autodeck/database";
import{visitReturnHash}from'./visit-return-hash.js';

const fail=():never=>{throw new HttpsError('failed-precondition','Review the original unpaid retained journey charge.');};

/** Resolve either existing fully-funded return retention or the distinct
 * no-return unpaid charge. The transport proof remains the same exact original
 * request/choice/custody validator; debt is not inserted into a refund root. */
export async function readVisitRetentionOwner(tx:Transaction,db:Firestore,jobId:string){
 const[refund,charge]=await Promise.all([tx.get(db.collection(COLLECTIONS.visitServiceReturns()).doc(jobId)),tx.get(db.collection(COLLECTIONS.visitCancellationCharges()).doc(jobId))]);if(refund.exists&&charge.exists)return fail();
 if(charge.exists){const r=charge.data()!;if(r['version']!==2||r['recordHash']!==visitReturnHash({...r,recordHash:undefined})||r['reviewHash']!==visitReturnHash(r['sourceReview']))return fail();return{record:r,review:r['sourceReview']};}
 const r=refund.data();if(!r)return fail();const p=(await tx.get(db.collection(COLLECTIONS.visitServiceReturnPlans()).doc(r['planId']))).data();if(!p)return fail();return{record:r,review:p['review']};
}
