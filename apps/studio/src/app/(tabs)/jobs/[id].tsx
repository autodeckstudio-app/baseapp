import { arrivesHere } from "../../../lib/car-arrival";
import { CarArrivalNote, CarReadyPhoto } from "../../../components/car-condition";
import { NEXT_STEP_LABEL } from "../../../lib/next-step";
import{usePublishedServices}from'../../../hooks/usePublishedServices';
import{JobDelayControl}from'../../../components/JobDelayControl';
import{VisitReceiptControl}from'../../../components/VisitReceiptControl';
import{useVisitBill}from'../../../lib/use-visit-bill';
import{visitFundingLabel}from'@autodeck/core';
import {jobStageCommand,JOB_STATUS_LABEL} from "@autodeck/core";
import{VisitCharges}from'../../../components/VisitCharges';
import{VisitScheduleControl}from'../../../components/VisitScheduleControl';
import {VisitBayControl} from '../../../components/VisitBayControl';
import {JoinVisit} from '../../../components/JoinVisit';
import {useSharedVisit} from '../../../lib/use-shared-visit';
import {visitReviewedServiceStage} from "@autodeck/core";
import { CarPerson } from "../../../components/CarPerson";
import{CombinedCashReceipt}from "../../../components/CombinedCashReceipt";
import { FittedSheet, FoundOnCar, WaitingSheet, WorkCard } from "../../../components/WorkCard";
import { useJobWork } from "../../../lib/use-job-work";
import { ClubTodayRow } from "../../../components/ClubTodayRow";
import { Dock, FloorPage, Hall, HallCar, HallWords, ListRow, Panel, Quiet, Section as Block, StageLine, TopBar, TopIcon, Tube, WIDE, heading, panel } from "../../../components/floor-kit";
import { Sheet } from "../../../components/Sheet";
import { carFace } from "../../../lib/job-people";
import { bookedTimePassed, isKeptOutside, startsWord, writesPrices, cardTeam, cardTrack, customerKind, goesHomeOn, hasPlannedEnd, isOutside, partDone, partProgress, STEP_BUTTON, STEP_NOW, todayCar, type WorkPart, type WorkStep } from "@autodeck/core";
import { clock } from "../../../lib/coming-in";
import { JobMaterials } from "../../../components/JobMaterials";
import { JobStoreParts } from "../../../components/JobStoreParts";
import { GarageQuotation } from "../../../components/GarageQuotation";
import { InspectionQuote } from "../../../components/InspectionQuote";
import { GarageExtraWork } from "../../../components/GarageExtraWork";
import { JobPriceEditor } from "../../../components/JobPriceEditor";
import { useMyDay } from "../../../hooks/useMyDay";
import { JobServiceEditor } from "../../../components/JobServiceEditor";
import { FinalChecklist } from "../../../components/FinalChecklist";
import { finalChecksForServices, type FinalCheck } from "@autodeck/core";
import {ReleaseCompletedBayPane} from "../../../components/ReleaseCompletedBayPane";
import { httpsCallable } from "firebase/functions";
import { MEMBERSHIP_SETTLEMENT_ENABLED, ADMIN_APPROVAL_ENABLED, UPI_RECORD_ENABLED } from "../../../lib/backend-features";
import { AdminRequestPanel } from "../../../components/AdminRequestPanel";
import { PayLaterAsk } from "../../../components/PayLaterAsk";
import { canRecordPayment, payErrorNote, recordInput, type RecordMethod } from "../../../lib/record-payment-rules";
import { claimUpiPayment } from "../../../lib/payment-service";
import { RecordPaymentFields } from "../../../components/RecordPaymentFields";
import { membershipCoveredLabel } from "../../../lib/membership-covered-label";
import { refreshVisitState } from "../../../lib/membership-refresh";
import { RefreshBenefitPanel } from "../../../components/RefreshBenefitPanel";
import { floor as board } from "@autodeck/ui";
import { useState, useEffect, useRef } from "react";
import { View, Text, ScrollView, TouchableOpacity, useWindowDimensions } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { doc, getDoc, onSnapshot } from "firebase/firestore";
import { db, functions } from "../../../lib/firebase";
import { updateStandby, advanceJobStatus, cancelWalkinJob, assignBay, moveOutsideToDry, getStudioConfig, getReslotOptions, reslotBooking, onStaffAuthChanged, staffAuthFingerprint, type ReslotOption, type StaffAuth } from "../../../lib/studio-service";
import { DeliveryConfirmPane } from "../../../components/DeliveryConfirmPane";
import {
  recordManualPayment,
  confirmManualPayment,
  listenToPaymentForJob,
  listenToInvoiceForJob,
} from "../../../lib/payment-service";
import { getCustomerMembership } from "../../../lib/membership-service";
import { approvalSendButton, pendingApprovalNote } from "../../../lib/approval-send";
import { createApproval, cancelApproval, listenToApprovalsForJob } from "../../../lib/approval-service";
import { listenToInspection, startInspection } from "../../../lib/inspection-service";
import type { Vehicle, Customer, ServiceJob, StudioConfig, Payment, Invoice, Booking, Membership, ApprovalRequest, Service, Inspection } from "@autodeck/core";
import { JOB_STATUS_TRANSITIONS, formatDuration, mayGoHomeUnpaid, orderOnItsWay } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { pickList } from "../../../lib/pick-list";
import {
  colors,
  spacing,
  radius,
  typography,
  Button,
  TextInput,
  StatusBadge,
  statusTone,
  LoadingState,
  ErrorState,
  formatPaise,
  formatTime,
} from "@autodeck/ui";

const APPROVAL_STATUS_LABELS: Record<string, string> = {
  pending: "Awaiting customer",
  approved: "Approved",
  rejected: "Declined",
  expired: "Expired",
  cancelled: "Cancelled",
};

const PAYMENT_STATUS_LABELS: Record<string, string> = {
  pending: "Awaiting confirmation",
  processing: "Processing",
  completed: "Paid",
  failed: "Failed",
  cancelled: "Cancelled",
  refunded: "Refunded",
};

const JOB_STATUS_LABELS: Record<string, string> = JOB_STATUS_LABEL; // one shared name per state

const ADVANCE_ACTION_LABELS: Record<string, string> = NEXT_STEP_LABEL;

export default function JobDetailScreen() {

  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [reslotOpen, setReslotOpen] = useState(false);
  const [reslotOptions, setReslotOptions] = useState<ReslotOption[]>([]);
  const [reslotLoading, setReslotLoading] = useState(false);
  const [reslotBusy, setReslotBusy] = useState(false);
  const [reslotError, setReslotError] = useState<string | null>(null);
  const [reslotPick, setReslotPick] = useState<ReslotOption | null>(null);
  const [reslotDone, setReslotDone] = useState(false);
  const [job, setJob] = useState<ServiceJob | null>(null);
  const [bookingSnap, setBookingSnap] = useState<{key:string;read:"ready"|"error";record:Booking|null}|null>(null);
  const [bookingRetry,setBookingRetry]=useState(0);
  const bookingKey=job?`${job.tenantId}|${job.id}|${job.bookingId??""}|${bookingRetry}`:"";
  const booking=bookingSnap?.key===bookingKey?bookingSnap.record:null;
  const bookingRead=bookingSnap?.key===bookingKey?bookingSnap.read:"loading";
  const sharedVisit=useSharedVisit(job,booking?.updatedAt);
  const visitFunding=useVisitBill(sharedVisit.data);
  const groupedPaymentLabel=job?.visitId?(visitFundingLabel(sharedVisit.data,visitFunding.bill,job.id,visitFunding.error)??'Checking the bill'):null;
  const [inspection, setInspection] = useState<Inspection | null>(null);
  const [startingInspection, setStartingInspection] = useState(false);
  const [vehicle,setVehicle] = useState<Vehicle|null>(null);
  const [customerName,setCustomerName] = useState<string|null>(null);
  const [customerIs,setCustomerIs] = useState("");
  const [serviceName,setServiceName] = useState<string|null>(null);
  const [requiredBayType, setRequiredBayType] = useState<string | null>(null);
  const me = useMyDay().person;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(t); }, []);
  const wide = useWindowDimensions().width >= WIDE;
  // Kept per car, so another car opens clean.
  const [sheet, setSheet] = useState<{ jobId: string; name: CarSheet } | null>(null);
  const [billPick, setBillPick] = useState<string | null>(null);
  const [configRaw, setConfig] = useState<StudioConfig | null>(null);const[configStudio,setConfigStudio]=useState<string|null>(null);const config=configStudio===job?.studioId?configRaw:null;
  const[configRead,setConfigRead]=useState<'loading'|'ready'|'error'>('loading');
  const currentConfigRead=configStudio===job?.studioId?configRead:'loading';
  useEffect(()=>{let active=true;setConfig(null);setConfigStudio(job?.studioId??null);setConfigRead('loading');if(job?.studioId)void getStudioConfig(job.studioId).then(c=>{if(active){if(!c||c.tenantId!==job.tenantId||!Array.isArray(c.bays))throw Error('The bays did not load');setConfig(c);setConfigRead('ready')}}).catch(()=>{if(active)setConfigRead('error')});return()=>{active=false}},[job?.studioId,job?.tenantId]);
  const [feedError,setFeedError] = useState<string|null>(null);
  const [attempt,setAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  const [advancing, setAdvancing] = useState(false);
  const [finalMissing, setFinalMissing] = useState(0);
  const [warnedMissing, setWarnedMissing] = useState(false);
  // Every service on this car, the agreed extra work too. Null until they have loaded.
  const [serviceDocs, setServiceDocs] = useState<{ key: string; map: ReadonlyMap<string, Service> } | null>(null);
  const [approvals, setApprovals] = useState<ApprovalRequest[]>([]);
  const checkServiceKey = job ? [...new Set([job.serviceId, ...(job.lines ?? []).map((l) => l.serviceId), ...approvals.filter((a) => a.status === "approved").map((a) => a.serviceId)])].filter(Boolean).join("|") : "";
  useEffect(() => {
    let alive = true;
    if (!checkServiceKey) return undefined;
    void Promise.all(checkServiceKey.split("|").map((sid) => getDoc(doc(db, COLLECTIONS.services(), sid)))).then((snaps) => {
      if (alive) setServiceDocs({ key: checkServiceKey, map: new Map(snaps.filter((x) => x.exists()).map((x) => [x.id, { ...(x.data() as Service), id: x.id }])) });
    }).catch(() => { if (alive) setServiceDocs(null); });
    return () => { alive = false; };
  }, [checkServiceKey]);
  const jobServices = serviceDocs?.key === checkServiceKey ? serviceDocs.map : null;
  const finalChecks: FinalCheck[] = jobServices?.size ? finalChecksForServices([...jobServices.values()].map((d) => ({ name: d.name, category: d.category }))) : [];
  const work = useJobWork(job, jobServices, approvals, booking);
  useEffect(() => { setWarnedMissing(false); }, [finalMissing, job?.status, work?.focus.part?.lineId, work?.focus.part && partProgress(work.focus.part, work.ticks).left.length]);
  const [askStep, setAskStep] = useState<WorkStep | null>(null);
  const [askPart, setAskPart] = useState<WorkPart | null>(null);
  // Set while "PPF done" waits for the answer to "What was fitted?", so the answer carries on where the button stopped.
  const finishing = useRef<{ skipDry: boolean } | null>(null);
  const [reassignPick,setReassignPick] = useState<{id:string;name:string}|null>(null);
  const [actionError,setActionError] = useState<string|null>(null);
  const [reassigning, setReassigning] = useState(false);
  const [paymentRetryTick, setPaymentRetryTick] = useState(0);
  // ReadSnapshot: the payment read state TOGETHER WITH the exact scope that
  // produced it (job id + tenant + retry generation + subscription epoch).
  // Ambient "ready/null" authenticates nothing: a render under a changed
  // job/tenant/retry sees the old snapshot's scope no longer matches and
  // treats the read as still loading - synchronously, before any effect.
  type ReadSnap = { jobId: string; tenantId: string; retry: number; epoch: number; read: "ready" | "error"; record: Payment | null };
  const [paySnap, setPaySnap] = useState<ReadSnap | null>(null);
  // Monotonic epoch for the payment listener: a late callback from an older
  // subscription (pre-retry, pre-route, pre-tenant-change) must never write
  // into the current read state. Mirrors the advanceConfirm epoch pattern.
  const billRef = useRef<View>(null);
  const paymentEpoch = useRef(0);
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [paymentActionLoading, setPaymentActionLoading] = useState(false);
  const [advanceAuth, setAdvanceAuth] = useState<StaffAuth | null | undefined>(undefined);
  useEffect(() => onStaffAuthChanged(setAdvanceAuth), []);
  const refreshScope = [id, job?.id, job?.tenantId, job?.customerId, job?.bookingId, job?.status, staffAuthFingerprint(advanceAuth)].join("|");
  const refreshGeneration = useRef({ scope: refreshScope, epoch: 0 });
  if (refreshGeneration.current.scope !== refreshScope) refreshGeneration.current = { scope: refreshScope, epoch: refreshGeneration.current.epoch + 1 };
  const refreshEpoch = refreshGeneration.current.epoch;
  useEffect(() => () => { refreshGeneration.current = { scope: "unmounted", epoch: refreshGeneration.current.epoch + 1 }; }, []);
  const refreshBusy = useRef<number | null>(null);
  const [bookingMembershipRaw, setBookingMembership] = useState<{
    epoch: number;
    membership: Membership;
    washUsed: boolean;
    discountApplied: boolean;
    // Platinum interior refresh benefit: balance plus this visit's live record.
    // usageUnverified: the visit-record read failed - no Record until verified.
    refresh: { used: number; total: number; recordedRowId: string | null; usageUnverified?: boolean } | null;
  } | null>(null);
  const bookingMembership = bookingMembershipRaw?.epoch === refreshEpoch ? bookingMembershipRaw : null;
  const [recordingRefreshEpoch, setRecordingRefreshEpoch] = useState<number | null>(null);
  const recordingRefresh = recordingRefreshEpoch === refreshEpoch;
  // Fail-closed counters review: the backend rejected recording for this job
  // with "counters need staff review" - retrying cannot succeed until staff
  // fix the counters, so the visit surface stops offering the action. Keyed
  // by job so it never leaks into another job's view; a fresh keyed read
  // (after review, or on job change) clears it.
  const [refreshBlockedJobId, setRefreshBlockedJobId] = useState<string | null>(null);
  // Re-read tick: the retry affordance for a failed refresh-usage read.
  const [membershipRetryTick, setMembershipRetryTick] = useState(0);
  const [cancellingApprovalId, setCancellingApprovalId] = useState<string | null>(null);
  const [showApprovalForm, setShowApprovalForm] = useState(false);

  const catalogue=usePublishedServices(advanceAuth?staffAuthFingerprint(advanceAuth):null,advanceAuth?.tenantId??null,showApprovalForm);
  const services=catalogue.services;
  useEffect(()=>{setSelectedServiceId(null)},[catalogue.revision]);
  const [selectedServiceId, setSelectedServiceId] = useState<string | null>(null);
  const [serviceQuery, setServiceQuery] = useState("");
  const [approvalReason, setApprovalReason] = useState("");
  const approvalScope=JSON.stringify([id,job?.id,job?.tenantId,staffAuthFingerprint(advanceAuth),catalogue.revision]);const approvalLive=useRef(approvalScope);approvalLive.current=approvalScope;
  const [creatingApproval, setCreatingApproval] = useState(false);
  useEffect(()=>{setCreatingApproval(false)},[approvalScope]);
  const [approvalSent, setApprovalSent] = useState(false);
  const [approvalsBefore, setApprovalsBefore] = useState(0);
  // QA D6: what the floor just did, shown at once until the live record catches up. Display only: every guard
  // and button still reads the real job and payment records, so nothing can be collected or advanced twice.
  // Brief green "Done" on the big button after a stage change (Studio board: the floor sees the customer was told).
  const [told, setTold] = useState<string | null>(null);
  useEffect(() => { if (!told) return undefined; const t = setTimeout(() => setTold(null), 1600); return () => clearTimeout(t); }, [told]);
  const [stageSent, setStageSent] = useState<{ jobId: string; from: string; updatedAt: string; to: string } | null>(null);
  const [paySent, setPaySent] = useState<{ jobId: string; key: string; label: string } | null>(null);

  useEffect(() => {
    if (!id) {setLoading(false);return;}
    // Route change: clear the previous job and any open confirm pane FIRST -
    // until this route's listener delivers, nothing from the old job may
    // stay on screen (a delivery declaration is about exactly one job).
    setJob(null);setVehicle(null);setCustomerName(null);setServiceName(null);setConfig(null);setAdvanceConfirm(null);setStaffAction(null);
    setFeedError(null);setLoading(true);
    let alive=true;
    const unsub = onSnapshot(
      doc(db, COLLECTIONS.jobs(), id),
      (snap) => {
        if(!alive)return;
        setFeedError(null);
        if (snap.exists()) {
          const j = snap.data() as ServiceJob;
          setJob(j);
          void getDoc(doc(db,COLLECTIONS.vehicles(),j.vehicleId)).then(s=>alive&&setVehicle(s.exists()?s.data() as Vehicle:null)).catch(()=>{if(alive)setVehicle(null)});
          void getDoc(doc(db,COLLECTIONS.customers(),j.customerId)).then(s=>{if(!alive)return;const c=s.data() as Customer|undefined;setCustomerName(c?.name??null);setCustomerIs(c?customerKind(c):"")}).catch(()=>{if(alive)setCustomerName(null)});
          void getDoc(doc(db, COLLECTIONS.services(), j.serviceId)).then(s => { if(!alive)return;const data=s.data() as Service|undefined; setRequiredBayType(data?.requiredBayType??null);setServiceName(data?.name??null); }).catch(()=>{if(alive)setServiceName(null)});

        }
        setLoading(false);
      },
      (err) => {
        setFeedError(err.message);
        setLoading(false);
      },
    );
    return()=>{alive=false;unsub()};
  }, [id,attempt]);

  // A live stage change under an open advance confirm must RESET it: the
  // confirm was affirmed for the stage it named, and a stage move never
  // transforms it into a different action's confirm.
  useEffect(() => { setAdvanceConfirm(null); }, [job?.status]);

  useEffect(() => {
    if (!job) {
      paymentEpoch.current += 1;
      setPaySnap(null);
      setInvoice(null);
      return;
    }
    const jobId = job.id;
    const tenantId = job.tenantId;
    const retry = paymentRetryTick;
    const epoch = ++paymentEpoch.current;
    // Restarting the subscription invalidates the previous snapshot: never
    // let the old scope's (or an older attempt's) read survive into this one.
    setPaySnap(null);
    const unsubPayment = listenToPaymentForJob(jobId, tenantId,
      (rec) => { if (paymentEpoch.current !== epoch) return; setPaySnap({ jobId, tenantId, retry, epoch, read: "ready", record: rec }); },
      () => { if (paymentEpoch.current !== epoch) return; setPaySnap({ jobId, tenantId, retry, epoch, read: "error", record: null }); });
    const unsubInvoice = listenToInvoiceForJob(jobId, tenantId,
      (inv) => { if (paymentEpoch.current !== epoch) return; setInvoice(inv); },
      () => undefined);
    return () => {
      // Retire the epoch BEFORE unsubscribing: a late callback racing the
      // teardown (or firing after unmount) finds a dead epoch and drops its
      // delivery instead of publishing into the next subscription or a
      // mounted-new screen.
      paymentEpoch.current += 1;
      unsubPayment();
      unsubInvoice();
    };
  }, [job?.id, job?.tenantId, paymentRetryTick]);

  // Live booking for this job: drives the covered-settlement gate and label.
  useEffect(() => {
    if (!job?.bookingId) return;
    let active=true;const key=bookingKey;
    const unsub=onSnapshot(doc(db, COLLECTIONS.bookings(), job.bookingId), snap => {if(active)setBookingSnap({key,read:"ready",record:snap.exists()?snap.data() as Booking:null});},()=>{if(active)setBookingSnap({key,read:"error",record:null});});
    return()=>{active=false;unsub();};
  }, [bookingKey]);

  // Read-only membership status for this job's booking (if any) — studio can
  // see it but has no authority to alter it (doc08 §8.2). Keyed on the whole
  // job/customer/booking identity: a late read from an earlier job must never
  // write the previous customer's membership into this view, and a job whose
  // booking has no membership must not inherit the previous job's badge.
  useEffect(() => {
    setBookingMembership(null);
    setRefreshBlockedJobId(null);
    if (!job?.bookingId || !job.customerId) return;
    let alive = true;
    const valid = () => alive && refreshGeneration.current.epoch === refreshEpoch;
    void (async () => {
      const freshBookingSnap = await getDoc(doc(db, COLLECTIONS.bookings(), job.bookingId as string));
      if (!valid() || !freshBookingSnap.exists()) return;
      const membershipBooking = freshBookingSnap.data() as Booking;
      if (!membershipBooking.membershipId) return;
      const membership = await getCustomerMembership(job.customerId, membershipBooking.membershipId);
      if (!valid() || !membership) return;
      // Interior refresh readout: the balance rides on the membership doc;
      // this visit's record comes from the separate refresh usage list.
      let refresh: { used: number; total: number; recordedRowId: string | null; usageUnverified?: boolean } | null = null;
      const refreshTotal = membership.refreshesTotal ?? 0;
      if (refreshTotal > 0) {
        refresh = { used: membership.refreshesUsed ?? 0, total: refreshTotal, recordedRowId: null, usageUnverified: false };
        try {
          const usageResult = await httpsCallable<{ membershipId: string }, { refreshUsage?: { id: string; jobId: string; restoredAt: string | null }[] }>(functions, "getMembershipUsage")({ membershipId: membership.id });
          const live = (usageResult.data.refreshUsage ?? []).find((r) => r.jobId === job.id && !r.restoredAt);
          if (live) refresh.recordedRowId = live.id;
        } catch {
          // The visit record could not be verified: showing recordable here
          // could double-record a visit. Show a retryable error, never Record.
          refresh.usageUnverified = true;
        }
      }
      if (!valid()) return;
      setBookingMembership({
        epoch: refreshEpoch,
        membership,
        washUsed: membershipBooking.membershipWashUsed,
        discountApplied: membershipBooking.membershipDiscountApplied,
        refresh,
      });
    })().catch(() => {
      if (valid()) setBookingMembership(null);
    });
    return () => { alive = false; };
  }, [refreshScope, membershipRetryTick]);

  // Live update: studio sees the customer's approve/reject decision the
  // moment it happens, via the same real-time listener pattern as
  // payment/invoice above (Phase 3 requirement — no separate polling).
  useEffect(() => {
    if (!job) {
      setApprovals([]);
      return undefined;
    }
    return listenToApprovalsForJob(job.id, job.tenantId, setApprovals, () => undefined);
  }, [job?.id]);

  useEffect(() => {
    if (!job) {
      setInspection(null);
      return undefined;
    }
    return listenToInspection(job.id, setInspection, () => undefined);
  }, [job?.id]);

  // Staff action for the Platinum interior refresh benefit: one record per
  // visit job, idempotent on the backend (replay returns the same row).
  async function handleRecordRefresh() {
    if (refreshGeneration.current.epoch !== refreshEpoch || refreshBusy.current === refreshEpoch || !job || !bookingMembership?.refresh) return;
    if (!advanceAuth || !["studio", "admin"].includes(advanceAuth.role ?? "") || advanceAuth.tenantId !== job.tenantId) return;
    if (refreshVisitState(bookingMembership.membership, job, bookingMembership.refresh.recordedRowId) !== "recordable" || refreshBlockedJobId === job.id) return;
    if (bookingMembership.refresh.usageUnverified) return; // verify the visit record first
    refreshBusy.current = refreshEpoch;
    const membershipId = bookingMembership.membership.id;
    setActionError(null);
    setRecordingRefreshEpoch(refreshEpoch);
    try {
      const res = await httpsCallable<
        { membershipId: string; jobId: string },
        { refreshUsageId: string; refreshesUsed: number }
      >(functions, "recordMembershipRefresh")({ membershipId, jobId: job.id });
      // The job context may have changed under the in-flight action; never
      // write the response into another context's view.
      if (refreshGeneration.current.epoch !== refreshEpoch) return;
      setBookingMembership((prev) =>
        prev && prev.epoch === refreshEpoch && prev.membership.id === membershipId && prev.refresh
          ? { ...prev, refresh: { ...prev.refresh, used: res.data.refreshesUsed, recordedRowId: res.data.refreshUsageId } }
          : prev,
      );
    } catch (e) {
      if (refreshGeneration.current.epoch !== refreshEpoch) return;
      const message = e instanceof Error ? e.message : "Not saved. Try again.";
      // The fail-closed counters rejection is permanent until staff review:
      // pause the action instead of offering a retry that can only fail again.
      // Transient failures keep the retryable button.
      if (/staff review/i.test(message)) setRefreshBlockedJobId(job.id);
      setActionError(message);
    } finally {
      if (refreshBusy.current === refreshEpoch) refreshBusy.current = null;
      setRecordingRefreshEpoch((prev) => prev === refreshEpoch ? null : prev);
    }
  }

  function openInspection() {
    if (!job) return;
    router.push({ pathname: "/(tabs)/jobs/inspection/[jobId]", params: { jobId: job.id, car: vehicle ? [vehicle.make, vehicle.model].filter(Boolean).join(" ") : "" } });
  }

  async function handleStartInspection() {
    if (!job || startingInspection) return;
    setActionError(null);setStartingInspection(true);
    try {
      await startInspection(job.id);
      openInspection();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "The check did not start. Try again.");
    } finally {
      setStartingInspection(false);
    }
  }

  async function handleCreateApproval() {
    if(approvalLive.current!==approvalScope)return;
    if (!job || quotePaymentHold || creatingApproval || !catalogue.isCurrent() || catalogue.loading || catalogue.error || !selectedServiceId || !services.some(s=>s.id===selectedServiceId) || !approvalReason.trim()) return;
    const scope=approvalScope;setActionError(null);setApprovalsBefore(approvals.length);setApprovalSent(false);setCreatingApproval(true);
    try {
      await createApproval({ jobId: job.id, serviceId: selectedServiceId, reason: approvalReason.trim() });
      if(approvalLive.current!==scope)return;
      setApprovalSent(true);
      setShowApprovalForm(false);
      setSelectedServiceId(null);
      setApprovalReason("");
    } catch (err) {
      if(approvalLive.current===scope)setActionError(err instanceof Error ? err.message : "Not sent. Try again.");
    } finally {
      if(approvalLive.current===scope)setCreatingApproval(false);
    }
  }

  async function handleCancelApproval(approvalId: string) {
    if(cancellingApprovalId) return;
    setActionError(null);setCancellingApprovalId(approvalId);
    try {
      await cancelApproval(approvalId);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Not cancelled. Try again.");
    } finally {
      setCancellingApprovalId(null);
    }
  }

  function openApprovalForm() {
    setShowApprovalForm(true);

  }

  const payBusyRef = useRef(false);
  // Identity-bound payment confirmation: the panel captures a FROZEN target
  // at open (mode + job id + tenant + payment id + read epoch). A same-job
  // record swap (p1 -> p2), a tenant/route change, a retry, or a status/
  // method flip can never retarget an armed panel - the binding is compared
  // synchronously against the current render context AND re-checked against
  // the latest-state ref inside the handler before any mutation.

  type CashBinding = { mode: "record" | "confirm"; armId: number; jobId: string; tenantId: string; paymentId: string | null; epoch: number; gen: number };
  // Monotonic arm identity: every click arms a NEW id, even for the same
  // record. A retained callback from an older arm can never match the
  // currently armed identity.
  const payArmSeq = useRef(0);
  const [cashConfirm, setCashConfirm] = useState<CashBinding | null>(null);
  const [cashError, setCashError] = useState<string | null>(null);
  const [payMethod, setPayMethod] = useState<RecordMethod>("cash");
  const [payVerified, setPayVerified] = useState(false);
  const [payRef, setPayRef] = useState("");

  // Latest-state ref: updated synchronously during render so the mutation
  // handler checks CURRENT state, never a stale render closure.
  // The read state is ONLY the snapshot whose producing scope exactly matches
  // the current render's expected scope (job id + tenant + retry + live
  // subscription epoch). Anything else - including a one-render window before
  // the resubscribe effect lands - is "loading", never the old scope's ready.
  const snapLive = paySnap !== null && job !== null
    && paySnap.jobId === job.id && paySnap.tenantId === job.tenantId
    && paySnap.retry === paymentRetryTick && paySnap.epoch === paymentEpoch.current
    ? paySnap : null;
  const payment: Payment | null = snapLive?.record ?? null;
  const paymentRead: "loading" | "ready" | "error" = snapLive?.read ?? "loading";

  const payLatestRef = useRef<{ job: ServiceJob | null; payment: Payment | null; read: "loading" | "ready" | "error"; epoch: number }>({ job: null, payment: null, read: "loading", epoch: 0 });
  payLatestRef.current = { job, payment, read: paymentRead, epoch: paymentEpoch.current };
  // The CURRENTLY armed binding, updated synchronously at render: a handler
  // invoked through a retained callback (post-Cancel, post-kill, post-unmount)
  // must never act on the binding its own render closure captured.
  const payBindingRef = useRef<CashBinding | null>(null);
  payBindingRef.current = cashConfirm;

  // Mounted/live flag: false before mount effects run and after unmount.
  const payMountedRef = useRef(false);
  useEffect(() => { payMountedRef.current = true; return () => { payMountedRef.current = false; }; }, []);

  // Scope generation: a synchronous, render-time counter that bumps whenever
  // ANY value that could authenticate a payment binding changes - job id,
  // tenant, retry generation, read state, the record's identity/status/
  // method, the job's paid flag and stage. An A -> B -> A round-trip mints a
  // NEW generation, so a binding killed by any mismatch is dead permanently:
  // returning to the old values can never revive it; a fresh click binds a
  // fresh generation. The read state (including ready/null) is only valid
  // under the exact scope that produced it - an unscoped null authenticates
  // nothing.
  const payScopeKey = `${staffAuthFingerprint(advanceAuth)}|${job?.id ?? "none"}|${job?.tenantId ?? ""}|${paymentRetryTick}|${paymentRead}|${payment?.id ?? "null"}|${payment?.status ?? ""}|${payment?.method ?? ""}|${job?.paymentStatus ?? ""}|${job?.status ?? ""}|${job?.cashReconciliationId ?? ""}`;
  const payGenRef = useRef({ n: 0, key: "" });
  if (payGenRef.current.key !== payScopeKey) { payGenRef.current = { n: payGenRef.current.n + 1, key: payScopeKey }; }
  const payGen = payGenRef.current.n;

  // Synchronous binding check, evaluated at render: an invalid binding never
  // reaches the screen, even on the render before any effect could run.
  function cashBindingLive(b: CashBinding | null, j: ServiceJob | null, pay: Payment | null, read: "loading" | "ready" | "error", epoch: number, gen: number): b is CashBinding {
    if (!b || !j || j.cashReconciliationId) return false;
    // Generation equality subsumes every scope input: any change (including
    // an A -> B -> A return) has minted a new generation.
    if (b.gen !== gen) return false;
    if (b.jobId !== j.id || b.tenantId !== j.tenantId || b.epoch !== epoch) return false;
    if (read !== "ready" || j.status === "CANCELLED" || j.paymentStatus === "paid") return false;
    if (b.mode === "record") return pay === null || (pay.method === "cash" && ["failed","cancelled"].includes(pay.status));
    return pay !== null
      && pay.id === b.paymentId
      && pay.jobId === j.id
      && pay.tenantId === j.tenantId
      && (pay.status === "pending" || pay.status === "processing")
      && pay.method === "cash";
  }
  const cashConfirmLive = cashBindingLive(cashConfirm, job, payment, paymentRead, paymentEpoch.current, payGen);


  function handleRecordCashPayment() {
    if(job?.bookingId&&(!booking||(booking.priceOnRequest===true||(booking as Booking & {requiresPriceApproval?:boolean}).requiresPriceApproval===true)&&booking.quoteStatus!=="approved"))return;
    if (!job?.id||!advanceAuth||advanceAuth.tenantId!==job.tenantId||!["studio","admin"].includes(advanceAuth.role??"")||(advanceAuth.role==="studio"&&advanceAuth.studioId!==job.studioId)) return;
    setCashError(null); setPayMethod("cash"); setPayVerified(false); setPayRef("");
    setCashConfirm({ mode: "record", armId: ++payArmSeq.current, jobId: job.id, tenantId: job.tenantId, paymentId: null, epoch: paymentEpoch.current, gen: payGen });
  }

  function handleConfirmCashPayment() {
    if (!job || !payment) return;
    setCashError(null);
    setCashConfirm({ mode: "confirm", armId: ++payArmSeq.current, jobId: job.id, tenantId: job.tenantId, paymentId: payment.id, epoch: paymentEpoch.current, gen: payGen });
  }

  async function performCashAction(armedId: number) {
    // Immutable affirmation identity: the onPress captured its arm's id at
    // render. A retained callback from an older arm - after Cancel, after a
    // kill, after a fresh arm of ANY record including the same one - names a
    // different id than the currently armed binding and stops here.
    const binding = payBindingRef.current;
    if (!binding || binding.armId !== armedId) return;
    const mode = binding.mode;
    const jobId = binding.jobId;
    if (paymentActionLoading || payBusyRef.current) return;
    // Revalidate against CURRENT state before any mutation: the panel may
    // have been armed against a record/job that has since changed. Never
    // record or confirm against a stale record, a cancelled job, or a job
    // already marked paid.
    if (!payMountedRef.current) { setCashConfirm(null); return; }
    const cur = payLatestRef.current;
    // Live epoch, not a saved value: a retained callback after Cancel sees no
    // binding, and after unmount this handler has already returned above.
    if (!cashBindingLive(binding, cur.job, cur.payment, cur.read, paymentEpoch.current, payGenRef.current.n)) { setCashConfirm(null); return; }
    payBusyRef.current = true;
    setPaymentActionLoading(true); setCashError(null);
    try {
      if (mode === "record") { if (!jobId) return; { if (UPI_RECORD_ENABLED) { if (payMethod === "upi_manual") { await claimUpiPayment(jobId); } else { const bad = canRecordPayment({ method: payMethod, verified: payVerified, reference: payRef }); if (bad) { setCashError(bad); return; } await recordManualPayment(recordInput(jobId, { method: payMethod, reference: payRef })); } } else await recordManualPayment({ jobId, method: "cash" }); } }
      else if (binding.paymentId) await confirmManualPayment(binding.paymentId);
      const latest = payLatestRef.current;
      setPaySent({ jobId: jobId ?? "", key: `${latest.payment?.id ?? ""}:${latest.payment?.status ?? ""}`, label: mode === "confirm" ? "Cash received, saving" : UPI_RECORD_ENABLED && payMethod === "upi_manual" ? "Sent to the office" : "Cash saved" });
      setCashConfirm(null);
    } catch (err) {
      setCashError(payErrorNote(err, mode));
    } finally {
      payBusyRef.current = false;
      setPaymentActionLoading(false);
    }
  }

  async function openReslot() {
    if (!job) return;
    setReslotOpen(true); setReslotLoading(true); setReslotError(null); setReslotPick(null); setReslotDone(false);
    try { setReslotOptions(await getReslotOptions(job, late)); }
    catch (err) { setReslotError(err instanceof Error ? err.message : "The times did not load."); }
    finally { setReslotLoading(false); }
  }
  async function confirmReslot() {
    if (!job?.bookingId || !reslotPick) return;
    setReslotBusy(true); setReslotError(null);
    try { await reslotBooking(job.bookingId, reslotPick); setReslotOpen(false); setReslotPick(null); setReslotDone(true); }
    catch (err) { setReslotError(err instanceof Error ? err.message : "The time did not change. Load the times again."); }
    finally { setReslotBusy(false); }
  }
  function slotLabel(slot: ReslotOption): string {
    return new Date(slot.startAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", ...(late ? {} : { weekday: "short", day: "numeric", month: "short" }), hour: "numeric", minute: "2-digit", hour12: true });
  }

  const [staffAction, setStaffAction] = useState<"enqueue" | "admit" | "rework" | null>(null);
  // The armed advance confirm is an IDENTITY TOKEN, not a flag: it names the
  // job, the stage and the operator it was affirmed for. The confirm UI below
  // renders ONLY while all three still match - synchronously, at render time -
  // so a route move, a live stage flip or an account switch can never let an
  // old affirmation ride onto a different action (not even for one render).
  const [advanceConfirm,setAdvanceConfirm] = useState<{ route: string; jobId: string; status: string; epoch: number } | null>(null);

  // Monotonic operator-scope epoch: bumps on EVERY verified-fingerprint
  // change, either direction - including a same-uid re-scope (A -> B -> A) -
  // so an affirmation armed under an earlier scope can NEVER revive. The
  // fingerprint binds uid + role + tenant + studio, not the uid alone.
  const advanceFpPrev = useRef<string | undefined>(undefined);
  const advanceEpoch = useRef(0);
  const advanceFp = staffAuthFingerprint(advanceAuth);
  if (advanceFpPrev.current !== advanceFp) { advanceFpPrev.current = advanceFp; advanceEpoch.current += 1; }
  // Kill a stale armed confirmation BEFORE the loading/error/not-found early
  // returns below can skip the check: wrong route, superseded operator-scope
  // epoch, or a live job/status move - including a terminal round-trip such
  // as READY -> DELIVERED -> READY after a correction - disarms it on THIS
  // render, not one effect later.
  if (advanceConfirm && (advanceConfirm.route !== (id ?? "") || advanceConfirm.epoch !== advanceEpoch.current || (job !== null && (advanceConfirm.jobId !== job.id || advanceConfirm.status !== job.status)))) {
    setAdvanceConfirm(null);
  }
  const [standbyBay, setStandbyBay] = useState("");
  async function performStaffAction() {
    if (!id || !staffAction || advancing) return;
    setActionError(null);setAdvancing(true);
    try {
      if (staffAction === "rework") await advanceJobStatus(id, "Sent back for rework", true,undefined,undefined,undefined,jobStageCommand(job!,true));
      else await updateStandby(id, staffAction, staffAction === "admit" ? standbyBay : undefined);
      setStaffAction(null); setSheet(null);
    } catch (err) { setActionError(err instanceof Error ? err.message : "Not saved. Try again."); }
    finally { setAdvancing(false); }
  }
  async function handleAdvance(savedVersion?: string) {
    if (!job || !id || advancing) return;
    setActionError(null);setAdvancing(true);
    try {
      const res = await advanceJobStatus(id,undefined,undefined,undefined,undefined,undefined,jobStageCommand(savedVersion ? { ...job, updatedAt: savedVersion } : job));
      if (res && typeof (res as { newStatus?: unknown }).newStatus === "string") { const to = (res as { newStatus: string }).newStatus; setStageSent({ jobId: job.id, from: job.status, updatedAt: job.updatedAt, to }); setTold(to === "READY_FOR_DELIVERY" ? "Done, customer told" : "Done"); }
      setAdvanceConfirm(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Not saved. Try again.");
    } finally {
      setAdvancing(false);
    }
  }

  async function handleGoOutside() {
    if (!job || !id || advancing) return;
    setActionError(null); setAdvancing(true);
    try { await moveOutsideToDry(id); }
    catch (err) { setActionError(err instanceof Error ? err.message : "Not saved. Try again."); }
    finally { setAdvancing(false); }
  }

  const [cancelConfirm, setCancelConfirm] = useState(false);
  const [leaveConfirm, setLeaveConfirm] = useState(false);
  async function handleCancelWalkin() {
    if (!job || !id || advancing) return;
    setActionError(null); setAdvancing(true);
    try { await cancelWalkinJob(id, "Walk-in started by mistake"); setCancelConfirm(false); setSheet(null); }
    catch (err) { setActionError(err instanceof Error ? err.message : "Could not cancel this walk-in."); }
    finally { setAdvancing(false); }
  }

  async function handleLeaveWaiting() {
    if (!job || !id || advancing) return;
    setActionError(null); setAdvancing(true);
    try { await cancelWalkinJob(id, "Car left the waiting area"); setLeaveConfirm(false); setSheet(null); }
    catch (err) { setActionError(err instanceof Error ? err.message : "Could not take this car off the waiting list."); }
    finally { setAdvancing(false); }
  }

  async function handleReassignBay(bayId: string) {
    if (!job || !id || reassigning) return;
    setActionError(null);setReassigning(true);
    try {
      await assignBay({ jobId: id, bayId, reason: "Manual reassignment by studio" });
      setReassignPick(null); setSheet(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "The car did not move. Try again.");
    } finally {
      setReassigning(false);
    }
  }

  if(feedError) return <ErrorState title="This car did not load" message={feedError} onRetry={()=>setAttempt(n=>n+1)}/>;
  if (loading) return <LoadingState />;
  if (!job) return <ErrorState title="Job not found" />;

  const transitions = JOB_STATUS_TRANSITIONS[job.status] ?? [];
  const shownStatus = stageSent && stageSent.jobId === job.id && stageSent.from === job.status && stageSent.updatedAt === job.updatedAt ? stageSent.to : job.status;
  const payOptimistic = paySent && paySent.jobId === job.id && paySent.key === `${payment?.id ?? ""}:${payment?.status ?? ""}` && job.paymentStatus !== "paid" ? paySent.label : null;
  const canAdvance = !job.visitBayPause&&!(job.visitId&&job.status==='PENDING_VEHICLE')&&job.status !== "STANDBY" && transitions.some((s) => s !== "CANCELLED");
  const quotePaymentHold=Boolean(job.bookingId)&&(!booking||(booking.priceOnRequest===true||(booking as Booking & {requiresPriceApproval?:boolean}).requiresPriceApproval===true)&&booking.quoteStatus!=='approved');
  const quoteWorkHold=job.status==='VEHICLE_RECEIVED'&&Boolean(job.bookingId)&&(!booking||(booking.priceOnRequest===true||(booking as Booking & {requiresPriceApproval?:boolean}).requiresPriceApproval===true)&&booking.quoteStatus!=='approved');
  const advanceLabel = isOutside(job) && job.status === "IN_PROGRESS" ? STEP_BUTTON.dry : isKeptOutside(job) ? "Put in its bay" : ADVANCE_ACTION_LABELS[job.status] ?? "Advance";


  const paymentReview=(payment as (Payment & {invoiceReviewNeeded?:boolean})|null)?.invoiceReviewNeeded===true;
  const paymentSyncing=paymentRead==='ready'&&!paymentReview&&((payment?.status==='completed'&&job.paymentStatus!=='paid')||(job.paymentStatus==='paid'&&payment?.status!=='completed'));
  const unifiedPaymentLabel=groupedPaymentLabel??(!payment&&paymentRead==='ready'?(job.paymentStatus==='paid'?'No payment record found':'Not paid yet'):paymentReview?'Received, the office is checking':paymentSyncing?'Checking the payment. Do not take money again.':job.paymentStatus==='paid'?'Paid':payment?.status==='completed'?'Checking payment':payment?PAYMENT_STATUS_LABELS[payment.status]??payment.status:job.paymentStatus==='unpaid'?'Not paid yet':job.paymentStatus);
  const isMultiDay = job.scheduledDate !== job.estimatedEndDate;
  const dayNo = (d: string) => Math.round(Date.parse(`${d}T00:00:00Z`) / 864e5);
  const todayKey = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const dayCount = { at: Math.min(Math.max(dayNo(todayKey) - dayNo(job.scheduledDate) + 1, 1), dayNo(job.estimatedEndDate) - dayNo(job.scheduledDate) + 1), of: dayNo(job.estimatedEndDate) - dayNo(job.scheduledDate) + 1 };
  const showFinalChecks = (job.status === "IN_PROGRESS" || job.status === "QUALITY_CHECK" || job.status === "READY_FOR_DELIVERY") && finalChecks.length > 0;
  const missingWarning = job.status === "QUALITY_CHECK" && showFinalChecks && finalMissing > 0;
  const durationLabel = !(job.estimatedDurationMinutes > 0) ? undefined
    : job.estimatedDurationMinutes < 24 * 60
      ? `About ${formatDuration(job.estimatedDurationMinutes)}`
      : `About ${Math.round(job.estimatedDurationMinutes / 60)} hours of work`;

  // Work done but not ready: the car stands outside and its old bay is free like any other.
  const outside = isOutside(job);
  // The part being worked decides the bay: a car in for a repair and film goes from the garage to a film bay.
  const focus = work?.focus.part ?? null;
  const focusLine = focus?.lineId.startsWith("booked-") ? job.lines?.[Number(focus.lineId.slice(7))]?.serviceId : focus ? approvals.find((a) => `extra-${a.id}` === focus.lineId)?.serviceId : undefined;
  const wantedBay = (focusLine ? jobServices?.get(focusLine)?.requiredBayType : undefined) ?? requiredBayType;
  const compatibleBays = config?.bays?.filter((b) => b.active && (outside || b.id !== job.bayId) && b.bayType === wantedBay) ?? [];
  const bayNow = config?.bays?.find((b) => b.id === job.bayId);
  const keptBay = compatibleBays.find((b) => job.bayPlan?.some((p) => p.bayId === b.id && p.serviceId === focusLine)) ?? null;
  const moveNext = !job.visitId && job.status === "IN_PROGRESS" && !outside && focus !== null && focus.lineId.startsWith("booked-") && bayNow !== undefined && bayNow.bayType !== wantedBay && compatibleBays.length > 0;

  const closed = ["DELIVERED", "CANCELLED"].includes(job.status);
  const shown = shownStatus === job.status ? job : { ...job, status: shownStatus as ServiceJob["status"] };
  const quote = booking && (booking.priceOnRequest === true || (booking as Booking & { requiresPriceApproval?: boolean }).requiresPriceApproval === true) ? booking.quoteStatus ?? "requested" : booking?.quoteStatus;
  const at = todayCar(shown, quote, now);
  const step = at.step;
  const face = carFace(vehicle ?? job.vehicleSnapshot);
  const garage = work ? cardTeam(work.parts, work.ticks) === "garage" : requiredBayType === "general";
  const bayName = job.status === "STANDBY" ? "No bay yet" : outside ? "Outside, the bay is free" : currentConfigRead === "loading" ? "Checking bay" : currentConfigRead === "error" ? "Bay did not load" : !job.bayId ? "No bay yet" : config?.bays.find((b) => b.id === job.bayId)?.name ?? "Ask the office about the bay";
  const laterBay = job.status === "IN_PROGRESS" || job.status === "VEHICLE_RECEIVED" ? config?.bays?.find((b) => b.id !== job.bayId && job.bayPlan?.some((p) => p.bayId === b.id && work?.parts.some((x) => !partProgress(x, work.ticks).finished && job.lines?.[Number(x.lineId.slice(7))]?.serviceId === p.serviceId))) : undefined;
  const canMoveBay = !job.visitId && compatibleBays.length > 0 && !["STANDBY", "DELIVERED", "CANCELLED"].includes(job.status);
  // Film and coatings dry outside before the final check, so the next car can go in.
  const canDry = !job.visitId && !outside && Boolean(job.bayId) && !job.visitBayPause && (job.status === "IN_PROGRESS" || job.status === "QUALITY_CHECK");
  const dries = Boolean(job.stay) || requiredBayType === "protection" || (work?.parts.some((p) => p.trade === "film" || p.trade === "coat") ?? false);
  const lastPart = work ? work.focus.last : true;
  const dryNext = canDry && job.status === "IN_PROGRESS" && dries && lastPart;
  const canRetime = !job.visitId && job.status === "PENDING_VEHICLE" && Boolean(job.bookingId);
  const canCancelWalkin = Boolean(job.isWalkIn) && job.status === "VEHICLE_RECEIVED" && job.paymentStatus === "unpaid";
  const canLeave = Boolean(job.isWalkIn) && job.status === "STANDBY" && job.paymentStatus === "unpaid" && booking?.priceOnRequest === true && !booking.inspectionQuoteId && booking.quoteStatus !== "approved";
  const covered = membershipCoveredLabel(job) ?? (booking && job.totalAmount === 0 ? membershipCoveredLabel(booking) : null);
  const payLine = job.visitId ? "On the visit bill" : (job.status === "CANCELLED" && job.paymentStatus === "unpaid" ? "Nothing to pay" : null) ?? covered ?? payOptimistic ?? unifiedPaymentLabel;
  const needsMoney = job.status === "READY_FOR_DELIVERY" && job.paymentStatus !== "paid" && !mayGoHomeUnpaid(job);
  const billOpen = step === "give" || billPick === job.id;
  const customer = customerName?.split(/\s+/)[0] ?? "the customer";
  const names = job.lines?.length ? job.lines.map((l) => l.name) : [serviceName ?? "Work"];
  const back = () => (router.canGoBack() ? router.back() : router.replace("/(tabs)"));
  const openSheet = (s: CarSheet) => { setActionError(null); setSheet({ jobId: job.id, name: s }); };
  const closeSheet = () => { finishing.current = null; setSheet(null); setStaffAction(null); setReassignPick(null); setCancelConfirm(false); setLeaveConfirm(false); };
  const open = sheet?.jobId === job.id ? sheet.name : null;

  // Taking the money. Once the car is ready this is the page's one black button; before that it sits in the bill.
  // Nothing is collected for a car that did not come at its time: it can still be moved to later today, or it ends at closing.
  // It did not come that day and the booking is kept: it can take any free time, or wait here if it comes now.
  const waits = Boolean(job.waitingSince) && job.status === "PENDING_VEHICLE";
  // A product on order: nobody missed anything. The Office follows it, and a time is picked once it is here.
  const onOrder = waits && job.onOrder === true, coming = onOrder && (!booking || orderOnItsWay(booking));
  const late = !waits && bookedTimePassed(booking ?? { status: "CONFIRMED", scheduledAt: job.scheduledAt }, job.bookingId ? job.status : "WALK_IN", now);
  const canTakePay = !late&&!waits&&!job.visitId&&!job.cashReconciliationId&&!(MEMBERSHIP_SETTLEMENT_ENABLED && (membershipCoveredLabel(job) || (booking && membershipCoveredLabel(booking)))) && !job.combinedPayment && !cashConfirmLive && !payOptimistic && paymentRead === "ready" && (!payment || (payment.method === "cash" && ["failed","cancelled"].includes(payment.status))) && job.paymentStatus !== "paid" && job.status !== "CANCELLED";
  const canConfirmCash = !job.cashReconciliationId&&!cashConfirmLive && !payOptimistic && paymentRead === "ready" && payment &&
          payment.jobId === job.id &&
          payment.tenantId === job.tenantId &&
          job.paymentStatus !== "paid" &&
          (payment.status === "pending" || payment.status === "processing") &&
          payment.method === "cash";
  const toBill = () => (billRef.current as unknown as { scrollIntoView?: (o: object) => void } | null)?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  const payFirst = needsMoney && !quoteWorkHold;
  const takePay = <Button label={UPI_RECORD_ENABLED ? "Take payment" : "Take cash"} disabled={quotePaymentHold} onPress={() => { void handleRecordCashPayment(); if (payFirst) toBill(); }} loading={paymentActionLoading} />;
  const confirmCash = <Button label="I have the cash" onPress={() => { handleConfirmCashPayment(); if (payFirst) toBill(); }} loading={paymentActionLoading} />;

  // Finishing a part: say what is left, ask what was fitted, tick the rest, then on to the next part or the next step.
  const cardStep = work && focus && (job.status === "IN_PROGRESS" && step === "work" || job.status === "QUALITY_CHECK" && (work.parts.length > 1 || Boolean(job.visitId) || work.focus.unanswered || Object.keys(work.fitted).length > 0));
  const cardAt = cardStep ? partProgress(focus, work.ticks) : null;
  const cardLeft = cardAt && focus && focus.steps.length > 1 ? cardAt.left.length : 0;
  const cardWaiting = cardAt?.waiting[0] ?? null;
  const goOn = (version?: string, skipDry = false) => (dryNext && !skipDry ? void handleGoOutside() : void handleAdvance(version));
  async function finishPart({ answered, skipDry = false }: { answered?: string; skipDry?: boolean } = {}) {
    if (!cardStep || !focus || !work || !cardAt) { goOn(undefined, skipDry); return; }
    if (cardLeft > 0 && !warnedMissing) { setWarnedMissing(true); return; }
    if (work.focus.unanswered && answered === undefined) { finishing.current = { skipDry }; setAskPart(focus); openSheet("fitted"); return; }
    const rest = cardAt.left.map((s) => s.id);
    const version = rest.length ? await work.save({ tick: rest }) : answered;
    if (version === null) return;
    // At the final check the car moves on only once every part is ticked; the final list is asked next.
    if (work.focus.last && (job!.status === "IN_PROGRESS" || !missingWarning)) goOn(version, skipDry);
  }

  // The one black button. While a delivery confirmation is open it stays away, so only that confirmation can act.
  const holdLine = quoteWorkHold ? (bookingRead === "loading" ? "Checking the booking." : !booking ? "The booking did not load. Try again before starting." : "Waiting for the customer to say yes.")
    : needsMoney ? (canTakePay || canConfirmCash ? null : paymentRead === "ready" && payment && payment.method !== "cash" && ["pending", "processing"].includes(payment.status) ? "The office is checking the payment." : "Take the payment first.") : !warnedMissing ? null : cardLeft > 0 ? (cardWaiting ? `${cardWaiting.label} has not come yet. Tap again if it is fitted.` : `${cardLeft} not ticked. Tap again if ${cardLeft === 1 ? "it is" : "they are"} done.`) : missingWarning ? `${finalMissing} not ticked. Tap again to go ahead anyway.` : null;
  const press = () => (job.status === "READY_FOR_DELIVERY" ? setAdvanceConfirm({ route: id ?? "", jobId: job.id, status: job.status, epoch: advanceEpoch.current }) : arrivesHere(job) ? router.push(`/(tabs)/jobs/arrive/${job.id}`) : cardStep ? void finishPart() : (missingWarning && !warnedMissing ? setWarnedMissing(true) : void handleAdvance()));
  const openTime = () => { openSheet("time"); if (!reslotOpen) void openReslot(); };
  const openWait = () => { openSheet("wait"); setStaffAction("enqueue"); };
  const goDry = () => void handleGoOutside();
  const doneWord = focus ? partDone(focus) : work?.parts.length ? partDone(work.parts.at(-1)!) : "Work done";
  const main = moveNext ? <Button label={keptBay ? `Move to ${keptBay.name}` : "Pick the next bay"} loading={reassigning} onPress={() => (keptBay ? void handleReassignBay(keptBay.id) : openSheet("bay"))} />
    : dryNext ? <Button label={`${doneWord}, dry outside`} onPress={() => void finishPart()} loading={advancing} /> : payFirst && canTakePay ? takePay : payFirst && canConfirmCash ? confirmCash : payFirst && cashConfirmLive ? null : coming ? null : waits ? (quoteWorkHold ? <Button label="Pick a new time" onPress={openTime} /> : <Button label="Car is here" onPress={openWait} />) : canAdvance && !advanceConfirm ? (
    <Button label={told ?? (step === "work" && work ? (lastPart && garage ? `${doneWord}, test drive` : doneWord) : advanceLabel)} disabled={quoteWorkHold || needsMoney} onPress={press} loading={advancing} style={told ? { backgroundColor: board.done } : {}} />
  ) : !job.visitId && job.status === "STANDBY" && !quotePaymentHold ? <Button label="Put in a bay" onPress={() => openSheet("bay")} />
    : job.status === "DELIVERED" ? <Button label="Next car" onPress={() => router.replace("/(tabs)")} /> : null;
  const action = main ? (
    <View style={{ gap: 8 }}>
      {main}
      {holdLine ? <Text accessibilityRole={warnedMissing ? "alert" : undefined} style={{ textAlign: "center", fontSize: 12, lineHeight: 18, color: board.soft }}>{holdLine}</Text> : null}
      {quoteWorkHold && bookingRead !== "loading" && !booking ? <Button label="Try again" size="md" variant="secondary" onPress={() => setBookingRetry((n) => n + 1)} /> : null}
    </View>
  ) : null;

  // Washers and garage helpers see an agreed price, but never write one. The server refuses it too.
  const prices = !me || writesPrices(me);
  const quoteBlock = !prices && booking && booking.quoteStatus !== "approved" ? (booking.priceOnRequest === true && job.status !== "CANCELLED" ? <Block title="Price"><Quiet>{me.work === "garage_helper" ? "The garage manager writes the price." : "A detailer or the office writes the price."}</Quiet></Block> : null) : <>
    {booking?.inspectionQuoteId && job.status !== "CANCELLED" ? <Block title="Price"><Box><InspectionQuote quoteId={booking.inspectionQuoteId} jobId={job.id} /></Box></Block> : null}
    {booking?.priceOnRequest === true && !booking.inspectionQuoteId && job.status !== "CANCELLED" ? <Block title="Price"><Box><GarageQuotation booking={booking} />{prices && booking.quoteStatus === "approved" && !["DELIVERED", "READY_FOR_DELIVERY"].includes(job.status) ? <GarageExtraWork jobId={job.id} /> : null}</Box></Block> : null}
  </>;

  const billBlock = (
        <View ref={billRef}><Block title="Bill">
          {step === "give" ? null : <Panel><ListRow title={formatPaise(job.totalAmount)} sub={payLine} end={billOpen ? "Close" : "Open"} onPress={() => setBillPick(billOpen ? null : job.id)} /></Panel>}
          <View style={{ display: billOpen ? "flex" : "none", gap: 10 }}>
      {bookingMembership && (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: spacing.sm,
            backgroundColor: colors.accentMuted,
            borderRadius: radius.lg,
            padding: spacing.md,
            marginBottom: spacing.md,
          }}
        >
          <StatusBadge label={`${bookingMembership.membership.tier} member`} tone="accent" />
          {bookingMembership.membership.status === "active" ? (
            <Text style={{ ...typography.caption, color: colors.accentPressed, flexShrink: 1 }}>
              {bookingMembership.washUsed ? "Wash credit used" : bookingMembership.discountApplied ? "Club discount used" : "Member"}
            </Text>
          ) : (
            <Text style={{ ...typography.caption, color: colors.textMuted, flexShrink: 1 }}>
              Club plan not active yet, no benefits
            </Text>
          )}
        </View>
      )}
      {bookingMembership?.refresh ? (
        <RefreshBenefitPanel
          used={bookingMembership.refresh.used}
          total={bookingMembership.refresh.total}
          state={refreshVisitState(bookingMembership.membership, job, bookingMembership.refresh.recordedRowId)}
          recording={recordingRefresh}
          blocked={refreshBlockedJobId === job.id}
          usageUnverified={bookingMembership.refresh.usageUnverified === true}
          onRetry={() => setMembershipRetryTick((t) => t + 1)}
          onRecord={() => void handleRecordRefresh()}
        />
      ) : null}
      <VisitCharges view={sharedVisit.data} funding={visitFunding}/>
      {job.visitId?<VisitReceiptControl key={JSON.stringify([job.id,job.visitId])} visitId={job.visitId} view={sharedVisit.data} bill={visitFunding.bill} onRecorded={sharedVisit.refresh}/>:null}
      {MEMBERSHIP_SETTLEMENT_ENABLED && booking?.membershipWashUsed && booking.totalAmount === 0 && job.totalAmount === 0 && !(job as { settlementKind?: string }).settlementKind && job.status !== "CANCELLED" && !["CANCELLED","EXPIRED"].includes(booking.status) ? <Box>
        <Text style={{color:colors.textPrimary}}>Covered by Club, not closed yet</Text>
        <Button label="Close it with the Club plan" loading={paymentActionLoading} onPress={()=>{setPaymentActionLoading(true);setActionError(null);void httpsCallable(functions,"settleMembershipCoveredJob")({jobId:job.id}).catch(e=>setActionError(e instanceof Error?e.message:"This did not close. Try again.")).finally(()=>setPaymentActionLoading(false));}} />
      </Box> : null}
      <Box>
        <Row label="Status" value={job.cashReconciliationId&&job.paymentStatus!=="paid"?"Cash is being checked. Do not take it again.":membershipCoveredLabel(job) ?? (booking && job.totalAmount === 0 ? membershipCoveredLabel(booking) : null) ?? payOptimistic ?? (paymentRead === "loading" ? "Checking payment" : paymentRead === "error" ? "Payment did not load" : unifiedPaymentLabel)} />
        {paymentRead === "error" && (
          <>
            <Text style={{ ...typography.caption, color: colors.textMuted, marginTop: spacing.xs }}>
              The payment record could not be loaded. Do not record or collect a payment until the real status loads - the job may already be paid.
            </Text>
            <Button label="Check payment again" size="md" variant="secondary" style={{ marginTop: spacing.xs }} onPress={() => setPaymentRetryTick((t) => t + 1)} />
          </>
        )}
        {!job.visitId&&paymentRead === "ready" && !payment && job.paymentStatus === "paid" && (
          <Text style={{ ...typography.caption, color: colors.textMuted, marginTop: spacing.xs }}>
            Marked paid, but we cannot find the payment. Do not take money again. Ask the office.
          </Text>
        )}
        {(payment as (Payment & {invoiceReviewNeeded?:boolean})|null)?.invoiceReviewNeeded ? <Text style={{color:colors.textMuted}}>Money came in and the office is checking it. It is not marked paid yet. Do not take money again.</Text> : null}
        {payment?.method === "cash" && ["failed","cancelled"].includes(payment.status) ? <Text style={{color:colors.textMuted}}>The last try did not finish. Check if you already have the cash. Do not take it again.</Text> : null}
        <Row label="Total" value={formatPaise(job.totalAmount)} strong />
        {job.combinedSettlement?<><Row label="Paid before" value={formatPaise(job.combinedSettlement.advanceCapturedPaise)}/><Row label="Left to pay" value={formatPaise(job.combinedSettlement.balanceDuePaise)}/></>:null}
        {!job.visitId&&!job.cashReconciliationId&&job.combinedPayment&&(job.combinedPayment.choice==="full"||Boolean(job.combinedSettlement?.advancePaymentId))&&job.paymentStatus!=="paid"&&job.status!=="CANCELLED"&&paymentRead==="ready"&&!quotePaymentHold&&(!payment||["failed","cancelled"].includes(payment.status))&&job.combinedSettlement?.balanceDuePaise!==0?<CombinedCashReceipt jobId={job.id} balancePaise={Math.max(0,job.totalAmount-(job.combinedSettlement?.advanceCapturedPaise??0)-(job.offlineSettlement?.appliedPaise??0))}/>:null}
        {payment ? <Row label="Method" value={payment.method === "cash" ? "Cash" : payment.method === "razorpay_payment_link" ? "Online payment link" : payment.method === "upi_manual" ? "UPI - office confirmation" : "Bank transfer, the office checks it"} /> : null}
        {invoice && <Row label="Bill number" value={invoice.invoiceNumber} />}
        {paymentRead === "ready" && payment?.method === "razorpay_payment_link" && ["pending","processing"].includes(payment.status)?<Button label="Check payment again" size="md" variant="secondary" onPress={()=>setPaymentRetryTick(t=>t+1)}/>:null}

        {canTakePay && !needsMoney ? takePay : null}
        {canConfirmCash && !needsMoney ? confirmCash : null}
        {paymentRead === "ready" && payment &&
          payment.jobId === job.id &&
          (payment.status === "pending" || payment.status === "processing") &&
          payment.method !== "cash" &&
          payment.method !== "razorpay_payment_link" && (
            <Text style={{ ...typography.caption, color: colors.textMuted, marginTop: spacing.xs }}>
              UPI sent to the office. They check the account first.
            </Text>
          )}
        {paymentRead === "ready" && payment && payment.jobId === job.id && payment.status === "pending" && payment.method === "razorpay_payment_link" && (
          <Text style={{ ...typography.caption, color: colors.textMuted, marginTop: spacing.xs }}>
            The customer has a payment link open. It is not paid yet. Do not take money here, or they may pay twice.
          </Text>
        )}
      {cashConfirm && cashConfirmLive ? <View style={{marginTop:spacing.md,gap:spacing.sm}}>
        {UPI_RECORD_ENABLED && cashConfirm.mode === "record" && job ? <RecordPaymentFields totalPaise={job.totalAmount} method={payMethod} onMethod={setPayMethod} verified={payVerified} onVerified={setPayVerified} /> : null}

        {cashConfirm.mode === "confirm" ? <Text style={{ fontSize: 14, lineHeight: 20, color: board.ink }}>Do you have the cash? This closes the payment and makes the bill.</Text> : UPI_RECORD_ENABLED && payMethod === "upi_manual" ? <Text style={{ fontSize: 12, lineHeight: 18, color: board.soft }}>The office checks the account. The bill stays unpaid until then.</Text> : UPI_RECORD_ENABLED ? null : <Text style={{ fontSize: 14, lineHeight: 20, color: board.ink }}>Did the customer pay the full amount in cash?</Text>}
        {cashError ? <Text accessibilityRole="alert" style={{color: colors.textPrimary}}>{cashError}</Text> : null}
        <Button label={cashConfirm.mode === "record" && UPI_RECORD_ENABLED && payMethod === "upi_manual" ? "They paid, tell the office" : cashConfirm.mode === "record" ? `Save ${formatPaise(job.totalAmount)} cash` : "Yes, I have it"} onPress={() => void performCashAction(cashConfirm.armId)} loading={paymentActionLoading} />
        <Button label="Cancel" variant="secondary" disabled={paymentActionLoading} onPress={() => { setCashConfirm(null); setCashError(null); }} />
      </View> : null}
      </Box>
      {job.status !== "READY_FOR_DELIVERY" || job.paymentStatus === "paid" ? null : job.totalAmount > 0 && ADMIN_APPROVAL_ENABLED
        ? <View style={{ display: cashConfirmLive ? "none" : "flex" }}><Box><PayLaterAsk key={`later:${job.id}`} job={job} /></Box></View>
        : <Text style={{ fontSize: 13, color: board.soft }}>{MEMBERSHIP_SETTLEMENT_ENABLED && booking?.membershipWashUsed && job.totalAmount === 0 ? "Close the Club visit before giving the car back." : "Take the full payment before giving the car back."}</Text>}
          </View>
        </Block></View>
  );

  const more = [
    !closed ? <ListRow key="extra" title="Found something more" sub="The price goes to the customer" end="Add" onPress={() => openSheet("extra")} /> : null,
    ["VEHICLE_RECEIVED", "IN_PROGRESS", "QUALITY_CHECK"].includes(job.status) ? <ListRow key="late" title="Running late" sub={job.delayReported ? "The customer knows" : "Tells the customer"} end="Tell" onPress={() => openSheet("late")} /> : null,
    dryNext ? <ListRow key="nodry" title="No drying needed" sub="Goes straight to the final check" end="Skip" onPress={() => { closeSheet(); void finishPart({ skipDry: true }); }} /> : null,
    canDry && !dryNext ? <ListRow key="dry" title="Move the car outside" sub="Frees the bay for the next car" end="Move" onPress={() => { closeSheet(); goDry(); }} /> : null,
    canMoveBay || (job.visitId && !closed) ? <ListRow key="bay" title={job.visitId ? "Bay and time" : outside ? "Bring it back into a bay" : "Move to another bay"} end="Move" onPress={() => openSheet("bay")} /> : null,
    canRetime && !coming ? <ListRow key="time" title={onOrder ? "Pick a time" : "Change the time"} sub={waits ? "Any free day" : late ? "Later today only" : "Before the car arrives"} end="Change" onPress={openTime} /> : null,
    job.status === "PENDING_VEHICLE" && !waits && job.bookingId && Date.parse(job.scheduledAt) <= now ? <ListRow key="wait" title="Car is here, but no bay is free" end="Wait" onPress={openWait} /> : null,
    !closed && job.paymentStatus !== "paid" ? <ListRow key="work" title={prices ? "Change the work or price" : "Change the work"} end="Change" onPress={() => openSheet("work")} /> : null,
    !closed ? <ListRow key="join" title="Same car, one more job" sub="Joins two jobs into one visit" end="Join" onPress={() => openSheet("join")} /> : null,
    <ListRow key="who" title="Customer and past visits" end="Open" onPress={() => { closeSheet(); router.push(`/(tabs)/lookup/customer/${job.customerId}`); }} />,
    <ListRow key="history" title="What happened so far" end="See" onPress={() => openSheet("history")} />,
    ADMIN_APPROVAL_ENABLED ? <ListRow key="office" title="Ask the office" sub={closed ? undefined : "Also to cancel after work has started"} end="Ask" onPress={() => openSheet("office")} /> : null,
    canCancelWalkin ? <ListRow key="cancel" title="Started by mistake" sub="Nothing is charged" end="Cancel" tone="late" onPress={() => { openSheet("cancel"); setCancelConfirm(true); }} /> : null,
    canLeave ? <ListRow key="left" title="The car has left" sub="Takes it off the waiting list" end="Remove" tone="late" onPress={() => { openSheet("cancel"); setLeaveConfirm(true); }} /> : null,
  ];

  const hall = (
    <Hall low={step === "come"}>
      <TopBar onBack={back} right={<>
        {job.customerId && job.status !== "CANCELLED" ? <TopIcon icon="message" label={`Message ${customer}`} onPress={() => router.push(`/(tabs)/jobs/messages/${job.id}`)} /> : null}
        <TopIcon icon="more" label="More" onPress={() => openSheet("more")} />
      </>} />
      {step === "come" ? null : <HallCar look={face.look} name={face.name} />}
      <HallWords title={face.name} sub={[names.join(", "), face.plate].filter(Boolean).join(", ")} now={job.status === "CANCELLED" ? "Cancelled" : job.visitId ? visitReviewedServiceStage(sharedVisit.data, job.id, sharedVisit.error) : coming ? "Product on order" : onOrder ? "Product is here" : waits ? (booking?.movedByUs ? "We asked for a new day" : "Did not come") : isKeptOutside(job) ? "Parked with us" : STEP_NOW[step]} note={isKeptOutside(job) ? startsWord(job, now) : coming ? "The Office follows it" : onOrder ? "Pick a time, or start now" : waits ? "Kept. It needs a new time" : at.note} late={at.late && !waits}>
        {work && !job.visitId ? <StageLine garage={garage} steps={cardTrack(work.parts, work.ticks, step, quote !== undefined && quote !== null)} /> : <Tube progress={at.progress} garage={garage} label={STEP_NOW[step]} />}
        {wide && action ? <View style={{ marginTop: 16 }}>{action}</View> : null}
      </HallWords>
    </Hall>
  );

  return (
    <View style={{ flex: 1, backgroundColor: board.ground }}>
      <FloorPage label={face.name} hall={hall} docked={Boolean(action)}>
        {advanceConfirm ? <Box>{job.status === "READY_FOR_DELIVERY" ? <DeliveryConfirmPane key={`${job.id}:${job.vehicleId}`} job={job} noProtectionWork={requiredBayType!==null&&requiredBayType!=="protection"} onDelivered={()=>setAdvanceConfirm(null)} onCancel={()=>setAdvanceConfirm(null)}/> : null}</Box> : null}
        <View style={{ gap: 24, display: advanceConfirm ? "none" : "flex" }}>
        {actionError && !open ? <Text accessibilityRole="alert" style={alertText}>{actionError}</Text> : null}
        {job.studioNotes?.trim() ? <Block title="Note"><Box><Text testID="job-visit-note" style={{ fontSize: 14, lineHeight: 22, color: board.ink }}>{job.studioNotes.trim()}</Text></Box></Block> : null}

        {step === "price" || step === "ok" ? quoteBlock : null}

        {step === "give" && needsMoney ? billBlock : null}
        {step === "final" || step === "give" ? <CarReadyPhoto key={`ready:${job.id}`} job={job} /> : null}
        {work && !closed && !["come", "price", "ok", "bay"].includes(step) ? <WorkCard work={work} locked={!["IN_PROGRESS", "QUALITY_CHECK"].includes(job.status)} onFitted={(p) => { finishing.current = null; setAskPart(p); openSheet("fitted"); }} onWaiting={(s) => { setAskStep(s); openSheet("waiting"); }} /> : null}
        {garage && !["come"].includes(step) && job.status !== "CANCELLED" ? <FoundOnCar inspection={inspection} busy={startingInspection} closed={closed} onOpen={() => (inspection ? openInspection() : void handleStartInspection())} /> : null}
        {showFinalChecks && step !== "work" ? <Block title="Look once more" note={`${finalChecks.length - finalMissing} of ${finalChecks.length}`}><FinalChecklist key={job.id} jobId={job.id} checks={finalChecks} saved={job.finalChecks} onMissing={setFinalMissing} /></Block> : null}
        {!job.visitBayPause && job.status === "QUALITY_CHECK" ? <Panel>{outside
          ? <ListRow title="Something is not right" sub="Bring the car back into a bay first" end="Pick a bay" onPress={() => openSheet("bay")} />
          : <ListRow title="Something is not right" sub="Goes back to work in the same bay" end="Do again" onPress={() => { openSheet("again"); setStaffAction("rework"); }} />}</Panel> : null}

        {step === "give" && !needsMoney ? billBlock : null}

        <Block title="Work">
          <Panel>
            <CarPerson job={job} />
            {job.visitId ? <ListRow title={sharedVisit.progress?.headline ?? (sharedVisit.error ? "This visit did not load" : "Checking visit")} sub="One visit, more than one job" /> : null}
            {(job.visitId && sharedVisit.progress ? sharedVisit.progress.services.map((s) => ({ id: s.id, name: s.name, status: s.status as string | undefined })) : work && !closed && !["come", "price", "ok", "bay"].includes(step) ? [] : names.map((name) => ({ id: name, name, status: undefined }))).map((s) => <ListRow key={s.id} title={s.name} end={s.status} tone="ink" />)}
            {job.shelf?.length ? <ListRow title="Product is on the shelf" sub="Kept for this car" /> : null}
            {waits ? null : job.status === "STANDBY" ? <ListRow title="No bay yet" sub={`Waiting since ${clock(job.standbyArrivedAt ?? job.createdAt)}`} /> : <ListRow title={bayName} sub={isMultiDay && !outside ? `Day ${dayCount.at} of ${dayCount.of}, kept until ${dayWord(job.estimatedEndDate)}` : laterBay ? `Then ${laterBay.name}, kept for this car` : undefined} {...(canMoveBay ? { end: outside ? "Bring back" : "Move", onPress: () => openSheet("bay") } : {})} />}
            {closed || waits ? null : <ListRow title={job.status === "STANDBY" || (job.status !== "PENDING_VEHICLE" && !hasPlannedEnd(job)) ? "Time not set yet" : job.status === "PENDING_VEHICLE" ? (isKeptOutside(job) ? "Starts" : "Comes at") : job.visitId ? "Service estimate" : job.stay ? "Work ends" : "Ready by"} sub={durationLabel} end={job.status === "STANDBY" || (job.status !== "PENDING_VEHICLE" && !hasPlannedEnd(job)) ? undefined : when(job.status === "PENDING_VEHICLE" ? job.scheduledAt : job.estimatedEndAt)} tone="ink" />}
            {closed || !job.stay ? null : <ListRow title="Goes home" sub={`Stays ${job.stay.days} days`} end={dayWord(goesHomeOn(job))} tone="ink" />}
          </Panel>
        </Block>
        {step === "give" ? null : billBlock}
        <JobStoreParts orderIds={job.storeOrderIds ?? []} />
        <JobMaterials jobId={job.id} studioId={job.studioId} locked={closed} />
        {step === "price" || step === "ok" ? null : quoteBlock}
        {!job.visitId && job.status === "READY_FOR_DELIVERY" ? <Box><ReleaseCompletedBayPane key={`${job.id}:${job.status}:${job.bayReleasedAt??''}`} job={job}/></Box> : null}

        <Block title="This car">
          <Panel>
            <ClubTodayRow job={job} />
            <ListRow title={customerName ?? "Customer"} sub={[customerIs, job.isWalkIn ? "Came without booking" : "Booked"].filter(Boolean).join(", ")} end="Open" onPress={() => router.push(`/(tabs)/lookup/customer/${job.customerId}`)} />
            {garage ? null : <ListRow title="Full check-up" sub={inspection ? (inspection.status === "finalized" ? "Done" : "Started") : closed ? "Not done" : undefined} {...(inspection ? { end: inspection.status === "finalized" ? "See" : "Go on", onPress: openInspection } : closed ? {} : { end: startingInspection ? "Opening" : "Start", onPress: () => void handleStartInspection() })} />}
            <CarArrivalNote job={job} onEdit={() => router.push(`/(tabs)/jobs/arrive/${job.id}`)} />
          </Panel>
        </Block>
        </View>
      </FloorPage>
      {!wide && action ? <Dock>{action}</Dock> : null}

      <Sheet open={open !== null} title={open ? SHEET_TITLE[open] ?? face.name : ""} onClose={closeSheet}>
        {actionError ? <Text accessibilityRole="alert" style={alertText}>{actionError}</Text> : null}
        {open === "more" ? <Panel>{more}</Panel> : null}
        {open === "fitted" && work && askPart ? <FittedSheet key={askPart.lineId} job={job} part={askPart} work={work} onSaved={(version) => { const go = finishing.current; closeSheet(); if (go) void finishPart({ answered: version, skipDry: go.skipDry }); }} /> : null}
        {open === "waiting" && work && askStep ? <WaitingSheet key={askStep.id} step={askStep} work={work} onSaved={closeSheet} /> : null}
        {open === "extra" ? <View style={{ gap: 12 }}>
      {pendingApprovalNote(creatingApproval ? "sending" : approvalSent ? "sent" : "idle", approvals.length, approvalsBefore) ? (
        <Box>
          <Text style={{ ...typography.caption, color: colors.textMuted }}>{pendingApprovalNote(creatingApproval ? "sending" : approvalSent ? "sent" : "idle", approvals.length, approvalsBefore)}</Text>
        </Box>
      ) : null}
      {approvals.length === 0 && !showApprovalForm && !creatingApproval && !approvalSent && (
        <Box>
          <Text style={{ ...typography.caption, color: colors.textMuted }}>Nothing asked yet.</Text>
        </Box>
      )}
      {approvals.map((a) => (
        <Box key={a.id}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
            <View style={{ flex: 1 }}>
              <Text style={{ ...typography.bodyMedium, color: colors.textPrimary }}>
                {a.serviceName}
                {a.quantity > 1 ? ` ×${a.quantity}` : ""}
              </Text>
              <Text style={{ ...typography.caption, color: colors.textMuted, marginTop: spacing.xxs }}>{a.reason}</Text>
              <Text style={{ ...typography.caption, color: colors.textMuted, marginTop: spacing.xxs }}>
                +{formatPaise(a.priceImpact)}, new total {formatPaise(a.newTotal)}
              </Text>
            </View>
            <StatusBadge label={APPROVAL_STATUS_LABELS[a.status] ?? a.status} tone={statusTone(a.status)} />
          </View>
          {a.status === "pending" && (
            <Button
              label="Cancel request"
              variant="ghost"
              size="md"
              loading={cancellingApprovalId === a.id}
              onPress={() => void handleCancelApproval(a.id)}
              style={{ marginTop: spacing.sm }}
            />
          )}
        </Box>
      ))}

      {quotePaymentHold ? <Text style={{...typography.body,color:colors.textSecondary,marginBottom:spacing.md}}>The customer must say yes to the first price before you ask for more work.</Text> : null}
      {!quotePaymentHold && job.status !== "DELIVERED" && job.status !== "CANCELLED" && (
        <>
          {!showApprovalForm ? (
            <Button label="Ask the customer" onPress={openApprovalForm} />
          ) : (
            <Box>
              <Text style={{ ...typography.captionMedium, color: colors.textSecondary, marginBottom: spacing.xs }}>
                What needs doing?
              </Text>
              {/* A long catalogue is searched, not shown as a wall of buttons: at most 6 matches, the chosen one first. */}
              {services.length > 6 ? <TextInput label="Find a service" placeholder="Type a name, e.g. ceramic" value={serviceQuery} onChangeText={setServiceQuery} /> : null}
              <View style={{ gap: spacing.xs, marginBottom: spacing.sm }}>
                {catalogue.loading?<Text>Loading services</Text>:null}{catalogue.error?<Text>{catalogue.error}</Text>:null}{catalogue.error?<Button label="Load again" variant="secondary" onPress={catalogue.refresh}/>:null}{pickList(services, serviceQuery, selectedServiceId).map((s) => {
                  const selected = selectedServiceId === s.id;
                  return (
                    <TouchableOpacity
                      key={s.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => setSelectedServiceId(s.id)}
                      style={{
                        minHeight: 48,
                        justifyContent: "center",
                        paddingHorizontal: spacing.md,
                        borderRadius: radius.md,
                        borderWidth: 1.5,
                        borderColor: selected ? colors.accent : colors.border,
                        backgroundColor: selected ? colors.accentMuted : colors.surface,
                      }}
                    >
                      <Text style={{ ...typography.body, color: selected ? colors.accentPressed : colors.textPrimary }} numberOfLines={1}>
                        {s.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
                {services.length > 6 && serviceQuery.trim() && pickList(services, serviceQuery, null).length === 0 ? <Text style={{ ...typography.caption, color: colors.textMuted }}>No service matches “{serviceQuery.trim()}”.</Text> : null}
              </View>
              <TextInput
                label="Reason"
                placeholder="What did you find?"
                value={approvalReason}
                onChangeText={setApprovalReason}
                multiline
              />
              <Button
                label={approvalSendButton(creatingApproval ? "sending" : "idle", !catalogue.loading && !catalogue.error && !!selectedServiceId && services.some(s=>s.id===selectedServiceId) && !!approvalReason.trim()).label}
                onPress={() => void handleCreateApproval()}
                loading={creatingApproval}
                disabled={approvalSendButton(creatingApproval ? "sending" : "idle", !catalogue.loading && !catalogue.error && !!selectedServiceId && services.some(s=>s.id===selectedServiceId) && !!approvalReason.trim()).disabled}
              />
              <View style={{ height: spacing.sm }} />
              <Button
                label="Cancel"
                variant="ghost"
                onPress={() => {
                  setShowApprovalForm(false);
                  setSelectedServiceId(null);
                  setApprovalReason("");
                  setServiceQuery("");
                }}
              />
            </Box>
          )}
        </>
      )}
        </View> : null}
        {open === "late" ? <Box><JobDelayControl key={JSON.stringify([job.id, job.updatedAt])} job={job} /></Box> : null}
        {open === "work" ? <Box><JobServiceEditor key={job.id} job={job} serviceName={serviceName} owner={advanceAuth?staffAuthFingerprint(advanceAuth):null} tenantId={advanceAuth?.tenantId??null} />{prices ? <JobPriceEditor job={job} approvals={approvals} /> : null}</Box> : null}
        {open === "join" ? <Box><JoinVisit key={job.id} job={job} /></Box> : null}
        {open === "office" && ADMIN_APPROVAL_ENABLED ? <Box><AdminRequestPanel targetType="job" targetId={job.id} tenantId={job.tenantId} studioId={job.studioId} /></Box> : null}
        {open === "history" ? <Panel>{job.statusHistory.map((entry, i) => <ListRow key={i} title={JOB_STATUS_LABELS[entry.status] ?? entry.status} end={formatTime(entry.changedAt)} tone="ink" />)}</Panel> : null}
        {open === "bay" && job.visitId ? <Box><VisitBayControl job={job} /><VisitScheduleControl job={job} /></Box> : null}
        {open === "bay" && !job.visitId ? <>
          {compatibleBays.length ? <Panel>{compatibleBays.map((b) => <ListRow key={b.id} title={b.name} end={b.id === (job.status === "STANDBY" ? standbyBay : reassignPick?.id) ? "Picked" : "Pick"} tone={b.id === (job.status === "STANDBY" ? standbyBay : reassignPick?.id) ? "ink" : "link"} onPress={() => (job.status === "STANDBY" ? (setStandbyBay(b.id), setStaffAction("admit")) : setReassignPick({ id: b.id, name: b.name }))} />)}</Panel> : <Quiet>{currentConfigRead === "ready" ? "No other bay fits this work." : "The bays did not load. Close this and try again."}</Quiet>}
          {job.status === "STANDBY"
            ? <Button label={standbyBay ? `Put in ${compatibleBays.find((b) => b.id === standbyBay)?.name ?? "this bay"}` : "Pick a bay"} disabled={!standbyBay || staffAction !== "admit"} loading={advancing} onPress={() => void performStaffAction()} />
            : <Button label={reassignPick ? `Move to ${reassignPick.name}` : "Pick a bay"} disabled={!reassignPick} loading={reassigning} onPress={() => { if (reassignPick) void handleReassignBay(reassignPick.id); }} />}
        </> : null}
        {open === "again" || open === "wait" ? <>
          <Quiet>{open === "again" ? "The car goes back to work. The customer sees that work goes on." : "The car waits in the free area. Its booked bay is given up, and no new time is promised."}</Quiet>
          <Button label={open === "again" ? "Do the work again" : "Car waits here"} loading={advancing} disabled={!staffAction} onPress={() => void performStaffAction()} />
        </> : null}
        {open === "time" ? <View style={{ gap: 12 }}>
          {reslotDone ? <Quiet>The time is changed. Close this to see it.</Quiet> : null}
          {!reslotOpen ? <Button label="Reschedule" variant="secondary" onPress={() => void openReslot()} /> : (
            <View style={{ gap: spacing.sm }}>
              {reslotLoading ? <Text style={{ color: colors.textMuted }}>Loading times</Text> : null}
              {reslotError ? <Text accessibilityRole="alert" style={{ color: colors.textPrimary }}>{reslotError}</Text> : null}
              {!reslotLoading && !reslotError && reslotOptions.length === 0 ? <Text style={{ color: colors.textMuted }}>{late ? "Nothing free later today. The office can pick another day." : "No free time in the next 14 days."}</Text> : null}
              <ScrollView style={{ maxHeight: 260 }} contentContainerStyle={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {reslotOptions.map((slot) => { const on = reslotPick?.startAt === slot.startAt; return <TouchableOpacity key={slot.startAt} disabled={reslotBusy} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setReslotPick(slot)} style={{ minHeight: 40, paddingHorizontal: 14, justifyContent: "center", borderRadius: 20, borderWidth: 1, borderColor: on ? board.ink : board.choiceEdge, backgroundColor: on ? board.ink : board.card }}><Text style={{ fontSize: 13, fontWeight: "600", color: on ? board.onInk : board.ink }}>{slotLabel(slot)}</Text></TouchableOpacity>; })}
              </ScrollView>
              <Button label={reslotPick ? `Move to ${slotLabel(reslotPick)}` : "Pick a time"} disabled={!reslotPick} onPress={() => void confirmReslot()} loading={reslotBusy} />
              {reslotError || (!reslotLoading && !reslotOptions.length) ? <Button label="Load the times again" variant="secondary" onPress={() => void openReslot()} disabled={reslotBusy || reslotLoading} /> : null}
            </View>
          )}
        </View> : null}
        {open === "cancel" ? <>
          <Quiet>{cancelConfirm ? "The bay is freed and nothing is charged." : "Use this when the car has left, or was added twice. Nothing is charged."}</Quiet>
          {cancelConfirm ? <Button label="Cancel this car" loading={advancing} onPress={() => void handleCancelWalkin()} /> : leaveConfirm ? <Button label="Take it off the list" loading={advancing} onPress={() => void handleLeaveWaiting()} /> : null}
          <Button label="Keep it" variant="ghost" disabled={advancing} onPress={closeSheet} />
        </> : null}
      </Sheet>
    </View>
  );
}

type CarSheet = "fitted" | "waiting" | "more" | "extra" | "late" | "bay" | "time" | "wait" | "work" | "join" | "history" | "office" | "again" | "cancel";
const SHEET_TITLE: Partial<Record<CarSheet, string>> = {
  fitted: "What was fitted?", waiting: "Not here yet", extra: "Found something more", late: "Running late", bay: "Which bay?", time: "Change the time", wait: "No bay is free", work: "Change the work or price", join: "Same car, one more job",
  history: "What happened so far", office: "Ask the office", again: "Something is not right", cancel: "Take this car off?",
};
const alertText = { fontSize: 13, lineHeight: 20, fontWeight: "600", color: board.late } as const;
/** "11:40" for today, "Fri 26 Dec, 11:40" for another day. */
const when = (iso: string) => {
  const day = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  return day(new Date(iso)) === day(new Date()) ? clock(iso) : `${dayWord(day(new Date(iso)))}, ${clock(iso)}`;
};
const dayWord = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

/** A white box for forms and longer content. */
function Box({ children }: { children: React.ReactNode }) {
  return <View style={{ ...panel, padding: 14, gap: 10 }}>{children}</View>;
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 12 }}>
      <Text style={{ fontSize: 13, lineHeight: 20, color: board.soft, flexShrink: 0 }}>{label}</Text>
      <Text style={strong ? { ...heading(17), textAlign: "right" } : { fontSize: 13, lineHeight: 20, fontWeight: "600", color: board.ink, flexShrink: 1, textAlign: "right" }}>{value}</Text>
    </View>
  );
}
