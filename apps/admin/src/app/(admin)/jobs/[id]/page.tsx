"use client";
import {JobDelayControl} from '../../../../components/JobDelayControl';
import { JobCancelControl } from '../../../../components/JobCancelControl';
import{VisitCancelControl}from'../../../../components/VisitCancelControl';
import{VisitReceiptControl}from'../../../../components/VisitReceiptControl';
import { PayLaterControl } from "../../../../components/PayLaterControl";
import{useVisitBill}from'../../../../lib/use-visit-bill';
import{visitFundingLabel}from'@autodeck/core';
import{VisitCharges}from"../../../../components/VisitCharges";
import {useSharedVisit} from "../../../../lib/use-shared-visit";
import { carLook, customerKind, onTheApp, visitReviewedServiceStage } from "@autodeck/core";
import{VisitFeedback}from"../../../../components/VisitFeedback";
import{CashReconciliationPanel}from "../../../../components/CashReconciliationPanel";
import{CASH_RECONCILIATION_ENABLED}from "../../../../lib/backend-features";
import { CarPerson } from "../../../../components/CarPerson";
import { JobWorkCard } from "../../../../components/JobWorkCard";
import { JobWorkCoverage } from "../../../../components/JobWorkCoverage";
import { FreeCheck } from "../../../../components/FreeCheck";
import { WarrantyCertificateControl } from "../../../../components/WarrantyCertificateControl";
import {OfflineReceiptPanel} from "../../../../components/OfflineReceiptPanel";
import {OFFLINE_RECEIPT_REGISTER_ENABLED} from "../../../../lib/backend-features";
import { MembershipSettlement } from "../../../../components/MembershipSettlement";
import { JobPaymentPanel } from "../../../../components/JobPaymentPanel";
import { JobPriceEditor } from "../../../../components/JobPriceEditor";
import { JobStoreParts } from "../../../../experience/JobStoreParts";
import { JobServiceEditor, serviceChangeLocked } from "../../../../components/JobServiceEditor";
import { membershipCoveredLabel } from "@autodeck/core";

import { goBackOrTo } from "../../../../lib/go-back";
import { useEffect, useState, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import { httpsCallable } from "firebase/functions";
import type { Booking, ServiceJob, Payment, Invoice, ApprovalRequest, Warranty, Customer, Vehicle, Service, PaymentMethod, Inspection, InspectionArea } from "@autodeck/core";
import { STEP_NOW, dayWords, goesHomeOn, hasPlannedEnd, isKeptOutside, isOutside, vehicleSnapshotLabel } from "@autodeck/core";
import { functions } from "../../../../lib/firebase";
import { useAdminAuth } from "../../../../lib/auth-context";
import { listenToJob, getWarrantyForJob, listenToInspectionForJob } from "../../../../lib/jobs-service";
import { listenToBooking, listenToApprovalsForJob, listenToPaymentForJob, listenToInvoiceForJob, getCustomer, getVehicle, getService } from "../../../../lib/bookings-service";
import { getStudioConfig } from "../../../../lib/studio-service";
import { ChangeTotal } from "../../../../components/ChangeTotal";
import { ExtraWork } from "../../../../components/ExtraWork";
import { TellHere } from "../../../../experience/tell-customer";
import { CarPic, Fold, Head, Note, Reach, Row, Rows, Sec } from "../../../../experience/office-kit";
import { formatPaise, formatPlate, formatDateTime, formatDate } from "../../../../lib/format";
import { statusLabel } from "../../../../lib/status-label";
import { BookingPanels } from "../../../../components/BookingPanels";
import { JobControls } from "../../../../components/JobControls";
import { JobFinalChecks } from "../../../../components/JobFinalChecks";
import { StageTrack } from "../../../../experience/StageTrack";

const AREAS: ReadonlyArray<readonly [InspectionArea, string]> = [["exterior", "Outside"], ["glass", "Glass"], ["interior", "Inside"], ["service_specific", "For this service"]];

type RecordManualPaymentOutput = { paymentId: string; invoiceId: string };
type ConfirmManualPaymentOutput = { paymentId: string; invoiceId: string | null; alreadyCompleted: boolean };

export default function JobDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { claims,user } = useAdminAuth();

  const scopeGeneration=useRef(0);const[resolvedId,setResolvedId]=useState('');const[resolvedPrincipal,setResolvedPrincipal]=useState('');const[paymentScope,setPaymentScope]=useState('');
  const [attempt,setAttempt] = useState(0);
  const [bayName,setBayName] = useState("");
  const [booking, setBooking] = useState<Booking | null>(null);
  const [job, setJob] = useState<ServiceJob | null | undefined>(undefined);
  const sharedVisit=useSharedVisit(job);
  const visitFunding=useVisitBill(sharedVisit.data);
  const groupedPaymentLabel=job?.visitId?(visitFundingLabel(sharedVisit.data,visitFunding.bill,job.id,visitFunding.error)??'Loading the bill'):null;
  const [approvals, setApprovals] = useState<ApprovalRequest[]>([]);
  const [serviceEdit, setServiceEdit] = useState<{ jobId: string; open: boolean; msg: string | null }>({ jobId: "", open: false, msg: null });
  const [payment, setPayment] = useState<Payment | null | undefined>(undefined); // undefined = not loaded yet (never show "no payment" before the listener answers)
  const [linking, setLinking] = useState(false);
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [warranty, setWarranty] = useState<Warranty | null>(null);
  const [inspection, setInspection] = useState<Inspection | null>(null);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [service, setService] = useState<Service | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [reference, setReference] = useState("");
  const [recording, setRecording] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    const generation=++scopeGeneration.current;setError(null);setPayment(undefined);setInvoice(null);setCustomer(null);setVehicle(null);setService(null);setStatus(null);setResolvedId('');setResolvedPrincipal('');setPaymentScope('');setLinking(false);setRecording(false);setConfirming(false);setBooking(null);
    if (!id) {setJob(null);return undefined;}
    // Route change: clear the previous job FIRST - until this route's
    // listener delivers, nothing from the old job may stay on screen.
    setJob(undefined);
    const stop=listenToJob(id, value=>{if(scopeGeneration.current!==generation)return;setResolvedId(id);setResolvedPrincipal(user?.uid??'');setJob(value);setError(null);}, (err) =>{if(scopeGeneration.current===generation)setError(err.message)});return()=>{scopeGeneration.current++;stop()};
  }, [id,attempt,claims?.tenantId,user?.uid,claims?.role]);

  const bookingId = job?.bookingId ?? null;
  useEffect(() => {
    if (!bookingId) { setBooking(null); return undefined; }
    let alive=true;setBooking(null);const stop=listenToBooking(bookingId,v=>{if(alive)setBooking(v)},err=>{if(alive)setError(err.message)});return()=>{alive=false;stop()};
  }, [bookingId, attempt]);

  useEffect(() => {
    setPayment(undefined);setPaymentScope('');setInvoice(null);setApprovals([]);setInspection(null);setWarranty(null);
    if(!job||!claims||!user||resolvedPrincipal!==user.uid||job.id!==id||job.tenantId!==claims.tenantId||resolvedId!==id)return;
    let alive=true;const scope=[id,claims.tenantId,user.uid].join('|');const safe=<T,>(set:(v:T)=>void)=>(v:T)=>{if(alive)set(v)};
    const fail=(err:Error)=>{if(alive){setPayment(undefined);setInvoice(null);setError(err.message)}};
    const unsubApprovals=listenToApprovalsForJob(job.id,claims.tenantId,safe(setApprovals),fail);
    const unsubPayment=listenToPaymentForJob(job.id,claims.tenantId,p=>{if(!alive)return;if(p&&(p.jobId!==id||p.tenantId!==claims.tenantId)){fail(Error('Payment record does not match this job.'));return}setPayment(p);setPaymentScope(scope)},fail);
    const unsubInvoice=listenToInvoiceForJob(job.id,claims.tenantId,v=>{if(!alive)return;if(v&&(v.jobId!==id||v.tenantId!==claims.tenantId)){fail(Error('Invoice does not match this job.'));return}setInvoice(v)},fail);
    const unsubInspection=listenToInspectionForJob(job.id,safe(setInspection),()=>{});
    void getWarrantyForJob(job.id).then(safe(setWarranty)).catch(()=>{if(alive)setWarranty(null)});
    void getCustomer(job.customerId).then(safe(setCustomer)).catch(()=>{if(alive)setCustomer(null)});
    void getVehicle(job.vehicleId).then(safe(setVehicle)).catch(()=>{if(alive)setVehicle(null)});
    void getService(job.serviceId).then(safe(setService)).catch(()=>{if(alive)setService(null)});
    return()=>{alive=false;unsubApprovals();unsubPayment();unsubInvoice();unsubInspection()};
  },[job?.id,job?.customerId,job?.vehicleId,job?.serviceId,claims?.tenantId,attempt,resolvedId,id,user?.uid,resolvedPrincipal]);
  const currentScope=!!claims&&!!user&&resolvedPrincipal===user.uid&&resolvedId===id&&job?.id===id&&job?.tenantId===claims.tenantId;
  const currentPayment= currentScope&&paymentScope===[id,claims?.tenantId,user?.uid].join('|')?payment:undefined;

  async function handleRecordPayment() {
    if (!job||!currentScope||currentPayment===undefined) return;
    const generation=scopeGeneration.current;setStatus(null);
    setRecording(true);
    try {
      const fn = httpsCallable<{ jobId: string; method: PaymentMethod; manualReference?: string }, RecordManualPaymentOutput>(
        functions,
        "recordManualPayment",
      );
      await fn(reference ? { jobId: job.id, method, manualReference: reference } : { jobId: job.id, method });
      if(scopeGeneration.current===generation)setStatus("Payment saved. The bill is ready.");
      if(scopeGeneration.current===generation)setReference("");
    } catch (err) {
      if(scopeGeneration.current===generation)setStatus(err instanceof Error ? err.message : "Failed to record payment.");
    } finally {
      if(scopeGeneration.current===generation)setRecording(false);
    }
  }

  async function handleCreateLink() {
    if (!job||!currentScope||currentPayment===undefined) return;
    const generation=scopeGeneration.current;setStatus(null);
    setLinking(true);
    try {
      const fn = httpsCallable<{ jobId: string; method: PaymentMethod }, { paymentId: string; paymentUrl: string | null; status: string }>(functions, "initiatePayment");
      const res = await fn({ jobId: job.id, method: "razorpay_payment_link" });
      if(scopeGeneration.current===generation)setStatus(res.data.paymentUrl ? "Payment link ready. Copy it or send it on WhatsApp." : "A payment is already in progress for this job.");
    } catch (err) {
      if(scopeGeneration.current===generation)setStatus(err instanceof Error ? err.message : "Could not create the payment link.");
    } finally {
      if(scopeGeneration.current===generation)setLinking(false);
    }
  }

  async function handleConfirmCashPayment() {
    if (!currentPayment||!currentScope) return;
    const generation=scopeGeneration.current;setStatus(null);
    setConfirming(true);
    try {
      const fn = httpsCallable<{ paymentId: string }, ConfirmManualPaymentOutput>(functions, "confirmManualPayment");
      await fn({ paymentId: currentPayment.id });
      if(scopeGeneration.current===generation)setStatus("Payment saved. The bill is ready.");
    } catch (err) {
      if(scopeGeneration.current===generation)setStatus(err instanceof Error ? err.message : "Failed to confirm payment.");
    } finally {
      if(scopeGeneration.current===generation)setConfirming(false);
    }
  }

  useEffect(()=>{
    if(!job) return;
    let alive=true;setBayName("");
    void getStudioConfig(job.studioId).then(c=>{if(alive)setBayName(c?.bays.find(b=>b.id===job.bayId)?.name??"")}).catch(()=>{if(alive)setBayName("")});return()=>{alive=false};
  },[job?.studioId,job?.bayId,attempt]);

  if (error) return <div className="of-page" role="alert"><Note title="This visit could not load">{error}</Note><button type="button" className="of-more" onClick={()=>setAttempt(n=>n+1)}>Try again</button></div>;
  if (!currentScope && job!==null || job === undefined) return <p className="of-soft" role="status">Loading</p>;
  if (job === null) return <Note title="Visit not found">It may have been removed, or the link is wrong.</Note>;

  const plate = vehicle?.registrationNumber ?? job.vehicleSnapshot?.registrationNumber;
  const car = vehicle ? `${vehicle.make} ${vehicle.model}` : vehicleSnapshotLabel(job.vehicleSnapshot) || "Car";
  const review = (payment as (Payment & {invoiceReviewNeeded?:boolean})|null|undefined)?.invoiceReviewNeeded;
  const paid = groupedPaymentLabel ?? membershipCoveredLabel(job) ?? (review ? "Received - needs review" : (payment?.status==="completed"&&job.paymentStatus!=="paid")||(job.paymentStatus==="paid"&&payment?.status!=="completed") ? "Payment records syncing" : job.paymentStatus);
  const editing = serviceEdit.jobId === job.id && serviceEdit.open && !serviceChangeLocked(job);
  const outside = isOutside(job);
  const names = job.lines?.length ? job.lines.map((l) => l.name) : [service?.name ?? "Service"];

  return (
    <div className="of-page">
      <Head title={car} sub={[plate ? formatPlate(plate) : "", names.join(", ")].filter(Boolean).join(", ")} onBack={() => goBackOrTo(router, "/jobs")} />
      <div className="of-cols of-cols--flat">
        <div className="of-stack">
          <div className="of-facts-row">
            <div className="of-card"><b>{isKeptOutside(job) ? "Parked with us" : outside ? STEP_NOW.dry : statusLabel(job.visitId?visitReviewedServiceStage(sharedVisit.data,job.id,sharedVisit.error):job.status)}</b><small>{job.status === "STANDBY" ? "No bay yet" : outside ? `Goes home ${dayWords(goesHomeOn(job))}` : bayName || "Bay not chosen"}</small></div>
            <div className="of-card"><b>{formatPaise(job.totalAmount)}</b><small>{statusLabel(paid)}</small></div>
          </div>
          {job.visitId&&sharedVisit.progress?<p className="of-soft">{sharedVisit.progress.headline}, {sharedVisit.progress.line}</p>:null}
          {job.visitId&&!sharedVisit.progress?<p className="of-soft" role="status">{sharedVisit.error?"Visit unavailable":"Checking visit"}</p>:<StageTrack current={sharedVisit.progress?.status??job.status} {...(job.visitId?{scope:"visit" as const}:{})} />}
          <JobControls job={job} routeId={id} />
          <CarPerson key={`who:${job.id}`} job={job} />
          <FreeCheck key={`check:${job.id}`} job={job} serviceName={service?.name ?? "Service"} />
          <JobWorkCard key={`work:${job.id}`} job={job} approvals={approvals} booking={booking} />
          {currentScope&&job.status==='DELIVERED'?<VisitFeedback target={{jobId:job.id}}/>:null}
          <JobFinalChecks key={job.id} job={job} />
          <VisitCharges view={sharedVisit.data} funding={visitFunding}/>
          {job.visitId?<>
            <VisitReceiptControl key={JSON.stringify([user?.uid,claims?.tenantId,job.visitId])} visitId={job.visitId} view={sharedVisit.data} bill={visitFunding.bill} onRecorded={sharedVisit.refresh}/>
            <VisitCancelControl key={JSON.stringify([user?.uid,claims?.tenantId,job.visitId])+"cancel"} visitId={job.visitId} view={sharedVisit.data} bill={visitFunding.bill} onCancelled={()=>{sharedVisit.refresh();setAttempt(n=>n+1)}}/>
          </>:null}
          <MembershipSettlement job={job} booking={booking ?? null} />
          {CASH_RECONCILIATION_ENABLED&&currentScope&&currentPayment&&['admin'].includes(claims?.role??'')&&(Boolean((job as ServiceJob&{cashReconciliationId?:string}).cashReconciliationId)||(currentPayment.method==='razorpay_payment_link'&&['pending','processing'].includes(currentPayment.status)))?<CashReconciliationPanel key={[job.id,user?.uid,claims?.tenantId].join('|')} jobId={job.id} paymentId={currentPayment.id}/>:null}
          <JobPaymentPanel compact onRefreshPayment={()=>{setPayment(undefined);setStatus("Checked again. Nothing was charged.");setAttempt(n=>n+1)}}
            job={job}
            booking={booking}
            payment={currentPayment}
            invoice={invoice}
            customer={customer}
            status={status}
            setStatus={setStatus}
            method={method}
            setMethod={setMethod}
            reference={reference}
            setReference={setReference}
            linking={linking}
            recording={recording}
            confirming={confirming}
            onCreateLink={() => void handleCreateLink()}
            onRecordPayment={() => void handleRecordPayment()}
            onConfirmCashPayment={() => void handleConfirmCashPayment()}
            onOpenInvoice={(invoiceId) => router.push(`/invoices/${invoiceId}`)}
          />
          {(OFFLINE_RECEIPT_REGISTER_ENABLED||Boolean(job.combinedPayment)) && currentScope && currentPayment !== undefined ? <OfflineReceiptPanel key={[job.id,user?.uid,claims?.tenantId].join("|")} jobId={job.id} onlyIfUsed={!!job.visitId}/> : null}
          <PayLaterControl key={`later:${job.id}`} job={job} />
          <JobPriceEditor job={job} approvals={approvals} />
          <ChangeTotal key={`total:${job.id}`} job={job} />
          {approvals.length > 0 ? <ExtraWork approvals={approvals} /> : null}
          <JobStoreParts job={job} onOpen={() => router.push("/store?show=orders")} />
        </div>

        <div className="of-stack">
          <div className="of-stand"><CarPic look={carLook(vehicle ?? job.vehicleSnapshot)} view="three" /></div>
          <Reach phone={customer?.phone} name={customer?.name ?? "the customer"} />
          <TellHere about={[job.id, job.bookingId]} onApp={customer ? onTheApp(customer) : undefined} />
          <Rows>
            <Row href={`/customers/${job.customerId}`} title={customer?.name ?? "Customer"} sub={[customer ? customerKind(customer) : "", job.isWalkIn ? "Came without booking" : "Booked"].filter(Boolean).join(", ")} end="Open" />
            <Row title="Started" end={job.status === "STANDBY" ? "Waiting" : formatDateTime(job.scheduledAt)} tone="plain" />
            <Row title={job.stay ? "Work ends" : "Ready by"} sub={job.scheduledDate !== job.estimatedEndDate ? `Bay kept ${formatDate(job.scheduledDate)} to ${formatDate(job.estimatedEndDate)}` : ""} end={hasPlannedEnd(job) ? formatDateTime(job.estimatedEndAt) : "Not set yet"} tone="plain" />
            {job.sealedAt ? <Row title="Work locked" end={formatDateTime(job.sealedAt)} tone="plain" /> : null}
          </Rows>
          {warranty ? (
            <Sec title="Protection">
              <Rows><Row title={warranty.warrantyLabel} sub={warranty.revokedAt ? `Cancelled. ${warranty.revokedReason ?? ""}` : warranty.endDate ? `Until ${formatDate(warranty.endDate)}` : "No end date"} {...(warranty.productBatchNumber ? { end: warranty.productBatchNumber } : {})} /></Rows>
              <WarrantyCertificateControl warranty={warranty} onAttached={(path) => setWarranty({ ...warranty, certificatePath: path })} />
            </Sec>
          ) : null}
          <div className="of-stack of-stack--close">
            {inspection ? (
              <Fold title="Check-up">
                {inspection.finalizedAt ? <p className="of-soft">Finished {formatDateTime(inspection.finalizedAt)}</p> : <p className="of-soft">Not finished yet</p>}
                {AREAS.map(([area, name]) => {
                  const items = inspection.checklist.filter((i) => i.area === area && i.rating);
                  return items.length ? <Sec key={area} title={name}><Rows>{items.map((i) => <Row key={i.key} title={i.label} sub={i.notes ?? ""} end={statusLabel(i.rating ?? "")} tone="plain" />)}</Rows></Sec> : null;
                })}
                {inspection.overallNotes ? <p>{inspection.overallNotes}</p> : null}
              </Fold>
            ) : null}
            {/* A car made ready before the job card existed still has its list to close by hand. */}
            {job.status === "READY_FOR_DELIVERY" && !job.workSteps && ((job.lines?.length ?? 0) > 1 || approvals.some((a) => a.status === "approved")) ? <Fold title="Work done"><JobWorkCoverage key={job.id} job={job}/></Fold> : null}
            <Fold title="What happened when"><Rows>{[...job.statusHistory].reverse().map((h, i) => <Row key={i} title={statusLabel(h.status)} sub={h.notes ?? ""} end={formatDateTime(h.changedAt)} tone="plain" />)}</Rows></Fold>
          </div>
          {booking ? <BookingPanels compact booking={booking} job={job} service={service} bayName={bayName} onError={setError} /> : null}
          <JobDelayControl key={JSON.stringify([user?.uid,claims?.tenantId,job.id,job.updatedAt])} job={job}/>
          {serviceEdit.jobId === job.id && serviceEdit.msg ? <p className="of-ok" role="status">{serviceEdit.msg}</p> : null}
          {editing ? <JobServiceEditor key={job.id + job.updatedAt} job={job} onClose={() => setServiceEdit({ jobId: job.id, open: false, msg: null })} onDone={(msg) => setServiceEdit({ jobId: job.id, open: false, msg })} />
            : serviceChangeLocked(job) ? null : <button type="button" className="of-btn" onClick={() => setServiceEdit({ jobId: job.id, open: true, msg: null })}>Change the service</button>}
          <JobCancelControl key={job.id + job.status} job={job}/>
        </div>
      </div>
    </div>
  );
}
