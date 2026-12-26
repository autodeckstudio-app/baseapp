import { describe, it, expect } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import { cancelBooking } from "../../functions/booking/cancelBooking.js";
import { adminCancelBooking } from "../../functions/booking/adminCancelBooking.js";
import { processProviderEvent } from "../../lib/razorpay-webhook.js";
import { sweepExpiredBookingHolds } from "../../lib/booking-hold.js";
import { flagMissedBookings } from "../../lib/missed-bookings.js";
import type { ProviderWebhookEvent } from "../../lib/payment-provider.js";
import { resolveWaitingCancel } from "../../lib/waiting-cancel.js";
import { leaveOldWaitingCancel } from "./old-waiting-cancel.js";
const db = getFirestore(); let n=0;
const auth = (uid:string, role="customer",tenant="wc") => ({uid,token:{role,tenantId:tenant,studioId:null},rawToken:"test"});
async function seed(status="pending") {
 const id=`wc-${Date.now()}-${++n}`, now=new Date().toISOString(), customerId=`c-${id}`;
 await db.collection("customers").doc(customerId).set({id:customerId,authUid:customerId,tenantId:"wc",deletedAt:null});
 await db.collection("bookings").doc(id).set({id,tenantId:"wc",studioId:"s",customerId,serviceId:"svc",status:"PENDING",paymentStatus:"unpaid",totalAmount:100000,scheduledAt:new Date(Date.now()+3600000).toISOString(),holdExpiresAt:new Date(Date.now()-60000).toISOString(),createdAt:now,updatedAt:now});
 await db.collection("jobs").doc(id).set({id,tenantId:"wc",studioId:"s",customerId,bookingId:id,status:"PENDING_VEHICLE",paymentStatus:"unpaid",statusHistory:[]});
 await db.collection("payments").doc(id).set({id,tenantId:"wc",studioId:"s",customerId,bookingId:id,jobId:id,status,method:"razorpay_payment_link",amount:100000,currency:"INR",razorpayPaymentLinkId:`link-${id}`,razorpayPaymentId:`pay-${id}`,refundAmount:0});
 return {id,customerId};
}
const req=(s:{id:string;customerId:string},admin=false)=> admin ? adminCancelBooking.run({data:{bookingId:s.id,reason:"wait please",feeAction:"charge"},auth:auth("admin","admin")} as never):cancelBooking.run({data:{bookingId:s.id,reason:"wait please",customerContext:true},auth:auth(s.customerId)} as never);
const doc=async(c:string,id:string)=>(await db.collection(c).doc(id).get()).data()!;
const event=(id:string,type="payment_link.paid")=>({eventType:type,providerEventId:`ev-${id}-${++n}`,providerPaymentLinkId:`link-${id}`,providerPaymentId:`pay-${id}`,providerOrderId:null,referenceId:id,amount:100000,currency:"INR"}) as ProviderWebhookEvent;
describe("waiting cancel retained-slot workflow (emulator fixtures)",()=>{
 for(const status of ["pending","processing"])it(`${status}: customer and admin cancel at once, the open payment is closed, nothing is left waiting`,async()=>{
  for(const admin of [false,true]) {const s=await seed(status);await req(s,admin);
   const b=await doc("bookings",s.id);expect(b.status).toBe("CANCELLED");expect(b.cancelIntent).toBeUndefined();expect((await doc("jobs",s.id)).status).toBe("CANCELLED");expect((await doc("payments",s.id)).status).toBe("cancelled");
   expect((await db.collection("refundRequests").where("paymentId","==",s.id).get()).empty).toBe(true);
  }
 });
 it("a payment that is going through this very moment is not cancelled over; minutes later it is",async()=>{
  const s=await seed("processing");await db.collection("payments").doc(s.id).update({updatedAt:new Date().toISOString()});
  await expect(req(s)).rejects.toThrow(/paying right now/);expect((await doc("bookings",s.id)).status).toBe("PENDING");
  await db.collection("payments").doc(s.id).update({updatedAt:new Date(Date.now()-16*60000).toISOString()});await req(s);expect((await doc("bookings",s.id)).status).toBe("CANCELLED");
 });
 it("money that arrives after the cancel is recorded and put in the refund list, never sent back by itself",async()=>{
  const s=await seed();await req(s);await processProviderEvent(db,event(s.id));
  expect(await doc("payments",s.id)).toMatchObject({status:"completed",invoiceReviewNeeded:true});expect((await doc("bookings",s.id)).status).toBe("CANCELLED");
  expect((await db.collection("refundRequests").where("paymentId","==",s.id).get()).empty).toBe(true);
 });
 it("a cancel left waiting by the earlier version is finished by cancelling again, or by closing time",async()=>{
  const s=await seed();await leaveOldWaitingCancel(s.id);await req(s,true);
  expect(await doc("bookings",s.id)).toMatchObject({status:"CANCELLED",cancelIntent:{state:"resolved"}});expect(await doc("bookingCancelIntents",s.id)).toMatchObject({state:"resolved",resolution:"booking_cancelled"});
  const m=await seed();await leaveOldWaitingCancel(m.id);await flagMissedBookings(db,Date.now()+86400000);
  expect(await doc("bookings",m.id)).toMatchObject({status:"CANCELLED",cancelledBy:"system",cancelIntent:{state:"resolved"}});expect((await doc("payments",m.id)).status).toBe("cancelled");expect((await doc("bookingCancelIntents",m.id)).state).toBe("resolved");
 });
 it("other customer and tenant denied",async()=>{const s=await seed();await db.collection("customers").doc("other").set({id:"other",authUid:"other",tenantId:"wc",deletedAt:null});for(const a of [auth("other"),auth(s.customerId,"customer","other")])await expect(cancelBooking.run({data:{bookingId:s.id,reason:"wait",customerContext:true},auth:a} as never)).rejects.toMatchObject({code:"permission-denied"});expect((await db.collection("bookingCancelIntents").doc(s.id).get()).exists).toBe(false);});
 it("the hold sweep leaves an old waiting cancel for review; resolved marker does not exempt ordinary expiry/close",async()=>{
  const s=await seed();await leaveOldWaitingCancel(s.id);const now=Date.now()+86400000;
  await sweepExpiredBookingHolds(db,now);expect((await doc("bookings",s.id)).status).toBe("PENDING");expect((await doc("bookings",s.id)).cancelIntent.state).toBe("needs_review");
  const h=await seed();await db.collection("bookings").doc(h.id).update({cancelIntent:{state:"resolved",requestedAt:new Date().toISOString()}});await sweepExpiredBookingHolds(db,now);expect((await doc("bookings",h.id)).status).toBe("EXPIRED");
  const c=await seed();await db.collection("bookings").doc(c.id).update({cancelIntent:{state:"resolved",requestedAt:new Date().toISOString()},status:"CONFIRMED"});await flagMissedBookings(db,now);expect((await doc("bookings",c.id)).status).toBe("CANCELLED");
 });
 it("failed attempt is nonterminal; verified captured full amount reserves and cancels atomically; reordered/duplicate once only",async()=>{
  const s=await seed();await leaveOldWaitingCancel(s.id);await processProviderEvent(db,event(s.id,"payment.failed"));expect((await doc("bookings",s.id)).status).toBe("PENDING");
  const ev=event(s.id);await processProviderEvent(db,ev);expect(await doc("bookings",s.id)).toMatchObject({status:"CANCELLED",refundStatus:"reserved",cancelIntent:{state:"resolved"}});const rs=await db.collection("refundRequests").where("paymentId","==",s.id).get();expect(rs.docs.filter(d=>d.id.startsWith("rr_")).map(d=>d.data().amountPaise)).toEqual([100000]);
  expect((await processProviderEvent(db,ev)).outcome).toBe("duplicate");await processProviderEvent(db,event(s.id,"payment.captured"));await processProviderEvent(db,event(s.id,"payment_link.expired"));expect((await doc("payments",s.id)).status).toBe("completed");
 });
 // Changed 28 Oct (user: "okay make the safer flow"): a terminal link no longer cancels without refund - it only blocks NEW attempts and an attempt already at the bank can still capture (Razorpay late authorisation, 3 days). Retain + needs_review; a later capture resolves it (see waiting-cancel-processing).
 it("link terminal retains the booking for Admin review (never cancels without refund); failed/incorrect link does not",async()=>{
  const s=await seed();await leaveOldWaitingCancel(s.id);await processProviderEvent(db,{...event(s.id,"payment_link.expired"),providerPaymentLinkId:"wrong"});expect((await doc("bookings",s.id)).status).toBe("PENDING");
  await processProviderEvent(db,event(s.id,"payment_link.cancelled"));expect(await doc("bookings",s.id)).toMatchObject({status:"PENDING",cancelIntent:{state:"needs_review"}});expect((await doc("payments",s.id)).status).toBe("pending");expect((await db.collection("refundRequests").where("paymentId","==",s.id).get()).empty).toBe(true);
 });
 it("missing/mismatched amount/currency refuses resolution",async()=>{for(const patch of [{amount:0},{currency:"USD"},{providerPaymentId:"other"}]){const s=await seed();await leaveOldWaitingCancel(s.id);await processProviderEvent(db,{...event(s.id),...patch});expect((await doc("bookings",s.id)).status).toBe("PENDING");}});
 it("reservation conflict records capture but NEVER cancels; retry cannot claim success",async()=>{
  const s=await seed();await leaveOldWaitingCancel(s.id);await db.collection("refundRequests").doc(`rr_${s.id}_1`).set({id:`rr_${s.id}_1`,paymentId:s.id,status:"ambiguous",amountPaise:50000,reason:"other"});
  await processProviderEvent(db,event(s.id));expect((await doc("payments",s.id)).status).toBe("completed");expect(await doc("bookings",s.id)).toMatchObject({status:"PENDING",cancelIntent:{state:"needs_review"}});await processProviderEvent(db,event(s.id));expect((await doc("bookings",s.id)).status).toBe("PENDING");
 });
 it("crash after reserve/cancel write plan aborts ALL; retry applies once",async()=>{
  const s=await seed();await leaveOldWaitingCancel(s.id);const ev=event(s.id);
  await expect(db.runTransaction(async tx=>{const p=await tx.get(db.collection("payments").doc(s.id));await resolveWaitingCancel(tx,db,p.data() as never,ev,new Date().toISOString());throw Error("fixture crash");})).rejects.toThrow("fixture crash");
  expect((await doc("bookings",s.id)).status).toBe("PENDING");expect((await doc("payments",s.id)).status).toBe("pending");expect((await db.collection("refundRequests").where("paymentId","==",s.id).get()).empty).toBe(true);
  await processProviderEvent(db,ev);expect((await doc("bookings",s.id)).status).toBe("CANCELLED");
 });
 it("concurrent capture vs terminal never changes a completed payment to cancelled or creates two reservations",async()=>{
  const s=await seed();await leaveOldWaitingCancel(s.id);
  await Promise.all([processProviderEvent(db,event(s.id)), processProviderEvent(db,event(s.id,"payment_link.expired"))]);
  expect((await doc("bookings",s.id)).status).toBe("CANCELLED");
  expect((await doc("payments",s.id)).status).toBe("completed");
  const requests=await db.collection("refundRequests").where("paymentId","==",s.id).get();
  expect(requests.docs.filter(d=>d.id.startsWith("rr_")).length).toBeLessThanOrEqual(1);
  // If terminal won first, later capture is the explicitly held late-cancelled-booking risk, not silently called reserved.
  const intent=await doc("bookingCancelIntents",s.id);
  if(intent.resolution==="captured_refund_reserved") expect(requests.docs.filter(d=>d.id.startsWith("rr_")).length).toBe(1);
  else expect(intent.resolution).toBe("link_terminal_no_refund");
 });

});
describe('booking-target pending advance with no job waiting cancellation',()=>{
 async function advance(status='pending'){const s=await seed(status);await db.collection('jobs').doc(s.id).delete();await db.collection('bookings').doc(s.id).update({advancePaymentId:s.id,payMode:'studio'});await db.collection('payments').doc(s.id).update({jobId:null,targetType:'booking'});return s}
 it.each(['pending','processing'])('jobless %s request retains slot, terminal retains review, paid capture reserves exact refund once',async status=>{const s=await advance(status);await leaveOldWaitingCancel(s.id);expect(await doc('bookings',s.id)).toMatchObject({status:'PENDING',cancelIntent:{state:'waiting'}});expect((await doc('bookingCancelIntents',s.id)).jobId).toBe(null);await processProviderEvent(db,event(s.id,'payment_link.cancelled'));expect((await doc('bookings',s.id)).cancelIntent.state).toBe('needs_review');const ev=event(s.id);await processProviderEvent(db,ev);expect(await doc('bookings',s.id)).toMatchObject({status:'CANCELLED',refundStatus:'reserved'});expect((await db.collection('jobs').doc(s.id).get()).exists).toBe(false);const refunds=await db.collection('refundRequests').where('paymentId','==',s.id).get();expect(refunds.docs.filter(d=>d.id.startsWith('rr_')).map(d=>d.data().amountPaise)).toEqual([100000]);await processProviderEvent(db,ev);expect((await db.collection('refundRequests').where('paymentId','==',s.id).get()).docs.filter(d=>d.id.startsWith('rr_')).length).toBe(1)});
});

it('job created while advance waits is transactionally checked; started job never cancelled or refunded automatically',async()=>{const s=await seed('processing');await db.collection('jobs').doc(s.id).delete();await db.collection('bookings').doc(s.id).update({advancePaymentId:s.id});await db.collection('payments').doc(s.id).update({jobId:null,targetType:'booking'});await leaveOldWaitingCancel(s.id);await db.collection('jobs').doc(s.id).set({id:s.id,bookingId:s.id,tenantId:'wc',studioId:'s',customerId:s.customerId,status:'WORK_IN_PROGRESS',statusHistory:[]});await processProviderEvent(db,event(s.id));expect((await doc('bookings',s.id)).status).toBe('PENDING');expect((await doc('jobs',s.id)).status).toBe('WORK_IN_PROGRESS');expect((await db.collection('refundRequests').where('paymentId','==',s.id).get()).empty).toBe(true)});

it.each(['booking','job'])('retained intent with later %s shared membership records capture but never cancels or reserves a refund',async member=>{
 const s=await seed('processing');await leaveOldWaitingCancel(s.id);
 await db.collection(member==='booking'?'bookings':'jobs').doc(s.id).update({visitId:'shared-car'});
 const b=await doc('bookings',s.id),j=await doc('jobs',s.id);
 const ev=event(s.id);expect((await processProviderEvent(db,ev)).outcome).toBe('completed');
 expect(await doc('payments',s.id)).toMatchObject({status:'completed',razorpayPaymentId:ev.providerPaymentId});
 expect(await doc('bookings',s.id)).toMatchObject({status:b.status,paymentStatus:b.paymentStatus,cancelIntent:{state:'needs_review'}});
 expect(await doc('jobs',s.id)).toEqual(j);
 expect((await db.collection('refundRequests').where('paymentId','==',s.id).get()).empty).toBe(true);
 expect(await doc('staffAlerts',`waiting_cancel_${s.id}`)).toMatchObject({kind:'shared_visit_cancel_capture_review'});
 expect((await processProviderEvent(db,ev)).outcome).toBe('duplicate');
 await processProviderEvent(db,event(s.id,'payment.captured'));
 expect((await db.collection('refundRequests').where('paymentId','==',s.id).get()).empty).toBe(true);
 expect((await doc('bookings',s.id)).status).toBe('PENDING');
});
it.each(['booking','job'])('a %s that is part of a shared visit is never cancelled from here, and its payment link stays open',async member=>{
 const s=await seed();await db.collection(member==='booking'?'bookings':'jobs').doc(s.id).update({visitId:'shared-car'});
 const b=await doc('bookings',s.id),p=await doc('payments',s.id);
 await expect(req(s,true)).rejects.toThrow(/shared visit do not match|This booking changed/);
 expect(await doc('bookings',s.id)).toEqual(b);expect(await doc('payments',s.id)).toEqual(p);
});
