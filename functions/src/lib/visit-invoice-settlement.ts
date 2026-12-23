import type{Firestore,Transaction}from'firebase-admin/firestore';
import{jobDuePaise,mayGoHomeUnpaid,type ServiceJob}from'@autodeck/core';
import { COLLECTIONS } from "@autodeck/database";
import{HttpsError}from'firebase-functions/v2/https';
import{readVisitBilling}from'./visit-billing.js';
/** A shared invoice is not projected into fake one-job invoices/payments. */
export async function assertVisitMemberInvoice(tx:Transaction,db:Firestore,job:ServiceJob,billing?:Awaited<ReturnType<typeof readVisitBilling>>|null){
 // The office let this one go home first. Its bill is issued when the money is taken.
 if(mayGoHomeUnpaid(job))return;
 if(job.visitInvoiceId){
  if(!job.visitId)throw new HttpsError('failed-precondition','Consolidated invoice visit is missing.');
  const current=billing??await readVisitBilling(tx,db,job.visitId),line=current.review.lines.find(l=>l.jobId===job.id),laterPaise=current.members.filter(m=>mayGoHomeUnpaid(m.job)).reduce((n,m)=>n+jobDuePaise(m.job),0);
  if(current.visit.id!==job.visitId||!line||line.cancelled||line.invoiceId!==job.visitInvoiceId||line.amountPaise!==job.totalAmount||line.appliedPaise!==job.totalAmount||current.review.balancePaise!==laterPaise)throw new HttpsError('failed-precondition','Settle and review the full visit invoice before handover.');
  return;
 }
 const invoices=await tx.get(db.collection(COLLECTIONS.invoices()).where('jobId','==',job.id).where('status','==','issued').limit(2));
 if(invoices.size!==1||invoices.docs.some(i=>i.data()['tenantId']!==job.tenantId||i.data()['customerId']!==job.customerId||i.data()['vehicleId']!==job.vehicleId||i.data()['total']!==job.totalAmount))throw new HttpsError('failed-precondition','Check every original invoice before handover.');
}
