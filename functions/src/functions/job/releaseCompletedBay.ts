import { shouldEnforceAppCheck } from "../../lib/environment.js";
import {onCall,HttpsError} from 'firebase-functions/v2/https';
import {getFirestore,type Firestore,type Transaction} from 'firebase-admin/firestore';
import {z} from 'zod';
import type {ServiceJob,Booking,Service,StudioConfig} from '@autodeck/core';
import {carStay,hasReleasedBay,isOutside,stayDays} from '@autodeck/core';
import {COLLECTIONS} from '@autodeck/database';
import {extractUser,assertRole,assertTenant} from '../../middleware/auth.js';
import {validate} from '../../middleware/validate.js';
import {enforceRateLimit,subjectFrom} from '../../middleware/rateLimit.js';
import {writeAuditLog} from '../../middleware/audit.js';

const schema=z.object({jobId:z.string().min(1),confirmWorkCompleteAndBayEmpty:z.literal(true),/** The work is done but the car is not ready: it dries outside while the bay takes the next car. */outsideToDry:z.literal(true).optional()}).strict();
async function stayOf(tx:Transaction,db:Firestore,job:ServiceJob){
 const config=(await tx.get(db.collection(COLLECTIONS.studioConfig()).doc(job.studioId))).data() as StudioConfig|undefined;
 const ids=[...new Set([job.serviceId,...(job.lines??[]).map(l=>l.serviceId)])];
 const services=(await Promise.all(ids.map(id=>tx.get(db.collection(COLLECTIONS.services()).doc(id))))).flatMap(s=>s.exists?[s.data() as Service]:[]);
 return config?carStay(stayDays(services),job.scheduledDate,job.estimatedEndDate,config):null;
}
// Explicit physical confirmation only. Ready status alone NEVER frees a bay.
// This does not deliver a car, mark a payment paid or issue protection/warranty.
export const releaseCompletedBay=onCall({region:'asia-south1',enforceAppCheck: shouldEnforceAppCheck(),},async request=>{
 const user=extractUser(request);assertRole(user,'studio','admin');
 const data=validate(schema,request.data);await enforceRateLimit(subjectFrom(user),'job.assignBay');
 const db=getFirestore(),ref=db.collection(COLLECTIONS.jobs()).doc(data.jobId);
 return db.runTransaction(async tx=>{
  const snap=await tx.get(ref);if(!snap.exists)throw new HttpsError('not-found','Job not found.');
  const job=snap.data() as ServiceJob;assertTenant(user,job.tenantId);
  if(user.claims.role==='studio'&&user.claims.studioId!==job.studioId)throw new HttpsError('permission-denied','Job belongs to another studio.');
  if(job.visitId)throw new HttpsError('failed-precondition','Review all attached visit services before releasing the empty bay.');
  // Also an explicit release of a bay still held by a car whose booking was cancelled after it arrived.
  const cancelledHeld=job.status==='CANCELLED'&&job.heldAfterCancel===true;
  // A repeat of a cancelled-held release staff already made returns that receipt, as for completed work (hasReleasedBay covers READY_FOR_DELIVERY only).
  if(job.status==='CANCELLED'&&job.heldAfterCancel===false&&typeof job.heldAfterCancelAt==='string'&&typeof job.bayReleasedBy==='string'&&job.bayReleasedBy.length>0)return {jobId:data.jobId,released:true,alreadyReleased:true,bayReleasedAt:job.bayReleasedAt};
  const toDry=data.outsideToDry===true&&(job.status==='IN_PROGRESS'||job.status==='QUALITY_CHECK');
  if((job.status!=='READY_FOR_DELIVERY'&&!cancelledHeld&&!toDry)||!job.bayId)throw new HttpsError('failed-precondition',data.outsideToDry?'Start the work before the car goes outside to dry.':'Only completed work waiting for pickup can release an empty bay.');
  if(hasReleasedBay(job))return {jobId:data.jobId,released:true,alreadyReleased:true,bayReleasedAt:job.bayReleasedAt};
  const lock=db.collection(COLLECTIONS.bayLocks()).doc(`${job.tenantId}__${job.studioId}__${job.bayId}`);await tx.get(lock);
  const bookingRef=job.bookingId?db.collection(COLLECTIONS.bookings()).doc(job.bookingId):null;
  if(bookingRef){const b=(await tx.get(bookingRef)).data() as Booking|undefined;if(!b||b.tenantId!==job.tenantId||b.studioId!==job.studioId||b.customerId!==job.customerId||b.bayId!==job.bayId)throw new HttpsError('failed-precondition','Linked booking changed. Reload before releasing the bay.');}
  // Cars booked before stays were kept get their day now, so the customer and the floor both have it.
  const stay=toDry&&!job.stay?await stayOf(tx,db,job):null;
  const now=new Date().toISOString(),receipt={bayReleasedAt:now,bayReleasedBy:user.uid,updatedAt:now,...(stay?{stay}:{})};
  tx.update(ref,cancelledHeld?{...receipt,heldAfterCancel:false}:receipt);if(bookingRef)tx.update(bookingRef,receipt);tx.set(lock,{lastAssignedAt:now});
  writeAuditLog(tx,{action:'job.bay_released',entityType:'ServiceJob',entityId:data.jobId,user,studioId:job.studioId,before:{bayId:job.bayId},after:{bayId:job.bayId,bayReleasedAt:now,...(toDry?{outsideToDry:true}:{workCompleteAndBayEmpty:true})},metadata:{operation:cancelledHeld?'release_cancelled_held_bay':toDry?'outside_to_dry':'release_completed_empty_bay'}});
  return {jobId:data.jobId,released:true,bayReleasedAt:now,...(isOutside({...job,...receipt})?{outside:true}:{})};
 },{maxAttempts:10});
});
