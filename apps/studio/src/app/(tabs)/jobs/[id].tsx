import { L } from "../../../lib/language";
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
import{CombinedCashReceipt}from "../../../components/CombinedCashReceipt";
import { JobWorkSession } from "../../../components/JobWorkSession";
import { JobHero } from "../../../components/JobHero";
import { JobTabs, type JobTab } from "../../../components/JobTabs";
import { JobMaterials } from "../../../components/JobMaterials";
import { JobStoreParts } from "../../../components/JobStoreParts";
import { GarageQuotation } from "../../../components/GarageQuotation";
import { InspectionQuote } from "../../../components/InspectionQuote";
import { GarageExtraWork } from "../../../components/GarageExtraWork";
import { JobPriceEditor } from "../../../components/JobPriceEditor";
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
import { isNightPalette as nightMaterial , floor as board } from "@autodeck/ui";
import { Platform as NightPlatform } from "react-native";
import { nightGroundStyle, nightSurfaceStyle } from "@autodeck/ui/theme";
import { useState, useEffect, useRef } from "react";
import { Platform, View, Text, ScrollView, TouchableOpacity } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { doc, getDoc, onSnapshot } from "firebase/firestore";
import { db, functions } from "../../../lib/firebase";
import { updateStandby, advanceJobStatus, cancelWalkinJob, assignBay, getStudioConfig, getReslotOptions, reslotBooking, onStaffAuthChanged, staffAuthFingerprint, type ReslotOption, type StaffAuth } from "../../../lib/studio-service";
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
import { JOB_STATUS_TRANSITIONS, formatDuration, mayGoHomeUnpaid } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { pickList } from "../../../lib/pick-list";
import {
  colors,
  isNightPalette,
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
  const groupedPaymentLabel=job?.visitId?(visitFundingLabel(sharedVisit.data,visitFunding.bill,job.id,visitFunding.error)??'Checking visit bill'):null;
  const [inspection, setInspection] = useState<Inspection | null>(null);
  const [startingInspection, setStartingInspection] = useState(false);
  const [vehicle,setVehicle] = useState<Vehicle|null>(null);
  const [customerName,setCustomerName] = useState<string|null>(null);
  const [serviceName,setServiceName] = useState<string|null>(null);
  const [requiredBayType, setRequiredBayType] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(t); }, []);
  const [moreOpen, setMoreOpen] = useState(false);
  const [configRaw, setConfig] = useState<StudioConfig | null>(null);const[configStudio,setConfigStudio]=useState<string|null>(null);const config=configStudio===job?.studioId?configRaw:null;
  const[configRead,setConfigRead]=useState<'loading'|'ready'|'error'>('loading');
  const currentConfigRead=configStudio===job?.studioId?configRead:'loading';
  useEffect(()=>{let active=true;setConfig(null);setConfigStudio(job?.studioId??null);setConfigRead('loading');if(job?.studioId)void getStudioConfig(job.studioId).then(c=>{if(active){if(!c||c.tenantId!==job.tenantId||!Array.isArray(c.bays))throw Error('Studio bays unavailable');setConfig(c);setConfigRead('ready')}}).catch(()=>{if(active)setConfigRead('error')});return()=>{active=false}},[job?.studioId,job?.tenantId]);
  const [feedError,setFeedError] = useState<string|null>(null);
  const [attempt,setAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  const [advancing, setAdvancing] = useState(false);
  const [finalMissing, setFinalMissing] = useState(0);
  const [warnedMissing, setWarnedMissing] = useState(false);
  const [checkRefs, setCheckRefs] = useState<{ name: string; category: string }[]>([]);
  const checkServiceKey = job ? [job.serviceId, ...(job.lines ?? []).map((l) => l.serviceId)].join("|") : "";
  useEffect(() => {
    let alive = true;
    setCheckRefs([]);
    const ids = checkServiceKey ? [...new Set(checkServiceKey.split("|").filter(Boolean))] : [];
    if (ids.length === 0) return;
    void Promise.all(ids.map((sid) => getDoc(doc(db, COLLECTIONS.services(), sid)))).then((snaps) => {
      if (!alive) return;
      setCheckRefs(snaps.filter((x) => x.exists()).map((x) => { const d = x.data() as Service; return { name: d.name, category: d.category }; }));
    }).catch(() => { if (alive) setCheckRefs([]); });
    return () => { alive = false; };
  }, [checkServiceKey]);
  const finalChecks: FinalCheck[] = checkRefs.length ? finalChecksForServices(checkRefs) : [];
  useEffect(() => { setWarnedMissing(false); }, [finalMissing, job?.status]);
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
  const [approvals, setApprovals] = useState<ApprovalRequest[]>([]);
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
  // QA brief S6: which section is open, kept per job so another job opens on its own default.
  const [tabPick, setTabPick] = useState<{ jobId: string; tab: JobTab } | null>(null);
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
          void getDoc(doc(db,COLLECTIONS.customers(),j.customerId)).then(s=>alive&&setCustomerName((s.data() as Customer|undefined)?.name??null)).catch(()=>{if(alive)setCustomerName(null)});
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
      const message = e instanceof Error ? e.message : "Could not record the interior refresh.";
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
      setActionError(err instanceof Error ? err.message : "Failed to start inspection.");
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
      if(approvalLive.current===scope)setActionError(err instanceof Error ? err.message : "Failed to request approval.");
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
      setActionError(err instanceof Error ? err.message : "Failed to cancel approval.");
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
      setPaySent({ jobId: jobId ?? "", key: `${latest.payment?.id ?? ""}:${latest.payment?.status ?? ""}`, label: mode === "confirm" ? "Cash received - updating" : UPI_RECORD_ENABLED && payMethod === "upi_manual" ? "Sent to the office - updating" : "Cash recorded - updating" });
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
    try { setReslotOptions(await getReslotOptions(job)); }
    catch (err) { setReslotError(err instanceof Error ? err.message : "Could not load upcoming slots."); }
    finally { setReslotLoading(false); }
  }
  async function confirmReslot() {
    if (!job?.bookingId || !reslotPick) return;
    setReslotBusy(true); setReslotError(null);
    try { await reslotBooking(job.bookingId, reslotPick); setReslotOpen(false); setReslotPick(null); setReslotDone(true); }
    catch (err) { setReslotError(err instanceof Error ? err.message : "Could not reschedule. Reload the available times."); }
    finally { setReslotBusy(false); }
  }
  function slotLabel(slot: ReslotOption): string {
    return new Date(slot.startAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }) + " IST";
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
      setStaffAction(null);
    } catch (err) { setActionError(err instanceof Error ? err.message : "Could not update job."); }
    finally { setAdvancing(false); }
  }
  async function handleAdvance() {
    if (!job || !id || advancing) return;
    setActionError(null);setAdvancing(true);
    try {
      const res = await advanceJobStatus(id,undefined,undefined,undefined,undefined,undefined,jobStageCommand(job));
      if (res && typeof (res as { newStatus?: unknown }).newStatus === "string") { const to = (res as { newStatus: string }).newStatus; setStageSent({ jobId: job.id, from: job.status, updatedAt: job.updatedAt, to }); setTold(to === "READY_FOR_DELIVERY" ? "Done · customer told" : "Done · customer sees it"); }
      setAdvanceConfirm(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to advance status.");
    } finally {
      setAdvancing(false);
    }
  }

  const [cancelConfirm, setCancelConfirm] = useState(false);
  const [leaveConfirm, setLeaveConfirm] = useState(false);
  async function handleCancelWalkin() {
    if (!job || !id || advancing) return;
    setActionError(null); setAdvancing(true);
    try { await cancelWalkinJob(id, "Walk-in started by mistake"); setCancelConfirm(false); }
    catch (err) { setActionError(err instanceof Error ? err.message : "Could not cancel this walk-in."); }
    finally { setAdvancing(false); }
  }

  async function handleLeaveWaiting() {
    if (!job || !id || advancing) return;
    setActionError(null); setAdvancing(true);
    try { await cancelWalkinJob(id, "Car left the waiting area"); setLeaveConfirm(false); }
    catch (err) { setActionError(err instanceof Error ? err.message : "Could not take this car off the waiting list."); }
    finally { setAdvancing(false); }
  }

  async function handleReassignBay(bayId: string) {
    if (!job || !id || reassigning) return;
    setActionError(null);setReassigning(true);
    try {
      await assignBay({ jobId: id, bayId, reason: "Manual reassignment by studio" });
      setReassignPick(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to reassign bay.");
    } finally {
      setReassigning(false);
    }
  }

  if(feedError) return <ErrorState title="Job unavailable" message={feedError} onRetry={()=>setAttempt(n=>n+1)}/>;
  if (loading) return <LoadingState />;
  if (!job) return <ErrorState title="Job not found" />;

  const transitions = JOB_STATUS_TRANSITIONS[job.status] ?? [];
  const jobTab: JobTab = tabPick?.jobId === job.id ? tabPick.tab : job.status === "READY_FOR_DELIVERY" && job.paymentStatus !== "paid" ? "money" : "work";
  const shownStatus = stageSent && stageSent.jobId === job.id && stageSent.from === job.status && stageSent.updatedAt === job.updatedAt ? stageSent.to : job.status;
  const payOptimistic = paySent && paySent.jobId === job.id && paySent.key === `${payment?.id ?? ""}:${payment?.status ?? ""}` && job.paymentStatus !== "paid" ? paySent.label : null;
  const canAdvance = !job.visitBayPause&&!(job.visitId&&job.status==='PENDING_VEHICLE')&&job.status !== "STANDBY" && transitions.some((s) => s !== "CANCELLED");
  const quotePaymentHold=Boolean(job.bookingId)&&(!booking||(booking.priceOnRequest===true||(booking as Booking & {requiresPriceApproval?:boolean}).requiresPriceApproval===true)&&booking.quoteStatus!=='approved');
  const quoteWorkHold=job.status==='VEHICLE_RECEIVED'&&Boolean(job.bookingId)&&(!booking||(booking.priceOnRequest===true||(booking as Booking & {requiresPriceApproval?:boolean}).requiresPriceApproval===true)&&booking.quoteStatus!=='approved');
  const advanceLabel = ADVANCE_ACTION_LABELS[job.status] ?? "Advance";
  const statusLabel = JOB_STATUS_LABELS[job.status] ?? job.status;

  const scheduledTime = new Date(job.scheduledAt).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });

  const paymentReview=(payment as (Payment & {invoiceReviewNeeded?:boolean})|null)?.invoiceReviewNeeded===true;
  const paymentSyncing=paymentRead==='ready'&&!paymentReview&&((payment?.status==='completed'&&job.paymentStatus!=='paid')||(job.paymentStatus==='paid'&&payment?.status!=='completed'));
  const unifiedPaymentLabel=groupedPaymentLabel??(!payment&&paymentRead==='ready'?(job.paymentStatus==='paid'?'No payment record found':'Not yet initiated'):paymentReview?'Received - needs office review':paymentSyncing?'Payment records syncing - do not collect again':job.paymentStatus==='paid'?'Paid':payment?.status==='completed'?'Checking payment status':payment?PAYMENT_STATUS_LABELS[payment.status]??payment.status:job.paymentStatus==='unpaid'?'Unpaid':job.paymentStatus);
  const isMultiDay = job.scheduledDate !== job.estimatedEndDate;
  const dayNo = (d: string) => Math.round(Date.parse(`${d}T00:00:00Z`) / 864e5);
  const todayKey = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const dayCount = { at: Math.min(Math.max(dayNo(todayKey) - dayNo(job.scheduledDate) + 1, 1), dayNo(job.estimatedEndDate) - dayNo(job.scheduledDate) + 1), of: dayNo(job.estimatedEndDate) - dayNo(job.scheduledDate) + 1 };
  const checkHold = false; // Missing final checks warn before Mark ready, they never block it.
  const showFinalChecks = (job.status === "IN_PROGRESS" || job.status === "QUALITY_CHECK" || job.status === "READY_FOR_DELIVERY") && finalChecks.length > 0;
  const missingWarning = job.status === "QUALITY_CHECK" && showFinalChecks && finalMissing > 0;
  const estimatedEndTime = new Date(job.estimatedEndAt).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
  const durationLabel =
    job.estimatedDurationMinutes < 24 * 60
      ? `~${formatDuration(job.estimatedDurationMinutes)}`
      : `~${Math.round(job.estimatedDurationMinutes / 60)} hrs of service time`;

  const compatibleBays = config?.bays?.filter((b) => b.active && b.id !== job.bayId && b.bayType === requiredBayType) ?? [];

  return (
    <ScrollView style={{ flex: 1, backgroundColor: isNightPalette ? "transparent" : board.ground }} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 130, width:"100%",maxWidth: 1040,alignSelf:"center" }}>
      <JobHero job={shownStatus === job.status ? job : { ...job, status: shownStatus as ServiceJob["status"] }} bayType={requiredBayType} registration={vehicle?.registrationNumber??"Vehicle details"} vehicleLine={`${vehicle?`${vehicle.make} ${vehicle.model}`:"Loading vehicle..."}${customerName?` · ${customerName}`:""}`} serviceName={serviceName} bayName={job.status === "STANDBY" ? "No bay reserved" : currentConfigRead==='loading'?"Checking bay…":currentConfigRead==='error'?"Bay unavailable":!job.bayId?"No bay assigned":config?.bays.find(b=>b.id===job.bayId)?.name??"Bay needs review"} paymentLabel={job.visitId?"On the visit bill":membershipCoveredLabel(job) ?? (booking && job.totalAmount === 0 ? membershipCoveredLabel(booking) : null) ?? payOptimistic ?? unifiedPaymentLabel} paid={job.paymentStatus==="paid"} isWalkIn={Boolean(job.isWalkIn)} now={now} />
      {job.studioNotes?.trim()?<Section><Text style={{...typography.caption,color:colors.textSecondary}}>Note on this visit</Text><Text testID="job-visit-note" style={{...typography.body,color:colors.textPrimary}}>{job.studioNotes.trim()}</Text></Section>:null}
      {job.customerId&&job.status!=="CANCELLED"?<TouchableOpacity accessibilityRole="button" accessibilityLabel={`Message ${customerName?.split(/\s+/)[0]??"the customer"}`} onPress={()=>router.push(`/(tabs)/jobs/messages/${job.id}`)} style={{minHeight:44,justifyContent:"center",alignSelf:"flex-start",marginTop:-spacing.xs,marginBottom:spacing.xs}}><Text numberOfLines={1} style={{...typography.bodyMedium,color:colors.textPrimary,textDecorationLine:"underline"} as never}>Message {customerName?.split(/\s+/)[0]??"the customer"}</Text></TouchableOpacity>:null}
      {job.visitId?<View style={{marginBottom:spacing.md}}><StatusBadge label={'Service · '+visitReviewedServiceStage(sharedVisit.data,job.id,sharedVisit.error)} tone={statusTone(job.status)} /></View>:null}

      {advanceConfirm && job ? <Section>{job.status === "READY_FOR_DELIVERY" ? <DeliveryConfirmPane key={`${job.id}:${job.vehicleId}`} job={job} noProtectionWork={requiredBayType!==null&&requiredBayType!=="protection"} onDelivered={()=>setAdvanceConfirm(null)} onCancel={()=>setAdvanceConfirm(null)}/> : <><Text style={{color:colors.textPrimary}}>{advanceLabel}? This updates the studio floor and customer tracker.</Text><Button label={`Confirm ${advanceLabel.toLowerCase()}`} onPress={()=>void handleAdvance()} loading={advancing}/><Button label="Cancel" variant="secondary" disabled={advancing} onPress={()=>setAdvanceConfirm(null)}/></>}</Section> : null}
      {!job.visitId&&job.status === "READY_FOR_DELIVERY" ? <Section><ReleaseCompletedBayPane key={`${job.id}:${job.status}:${job.bayReleasedAt??''}`} job={job}/></Section> : null}
      {job.status !== "READY_FOR_DELIVERY" || job.paymentStatus === "paid" ? null : job.totalAmount > 0 && ADMIN_APPROVAL_ENABLED
        ? <PayLaterAsk key={`later:${job.id}`} job={job} />
        : <Text style={{color: colors.textPrimary, marginBottom: spacing.md}}>{MEMBERSHIP_SETTLEMENT_ENABLED && booking?.membershipWashUsed && job.totalAmount === 0 ? "Settle the membership-covered visit before marking delivered." : "Collect and confirm full payment before marking delivered."}</Text>}
      {/* While a confirmation is open the original advance control stays
          hidden: only the confirmation's Confirm/Cancel may act - no second
          arm/reset path competing with it. */}
      {canAdvance && !advanceConfirm ? (
        <><CarReadyPhoto key={`ready:${job.id}`} job={job} />{showFinalChecks ? <Fold title="Final check" hint={`${finalChecks.length - finalMissing} of ${finalChecks.length} done`} defaultOpen={missingWarning}><FinalChecklist key={job.id} jobId={job.id} checks={finalChecks} saved={job.finalChecks} onMissing={setFinalMissing} /></Fold> : null}{missingWarning && warnedMissing ? <Text accessibilityRole="alert" style={{ ...typography.body, color: colors.textPrimary, marginBottom: spacing.sm }}>{finalMissing} final {finalMissing === 1 ? "check is" : "checks are"} not ticked. Tap Mark ready again to hand over anyway.</Text> : null}{quoteWorkHold?<View style={{marginBottom:spacing.sm}}><Text style={{color:colors.textSecondary}}>{bookingRead==='loading'?'Checking linked booking before work and payment.':!booking?'Linked booking unavailable. Retry before work or payment.':'Waiting for customer price approval before work and payment.'}</Text>{bookingRead!=='loading'&&!booking?<Button label="Retry linked booking" size="md" variant="secondary" onPress={()=>setBookingRetry(n=>n+1)}/>:null}</View>:null}<View style={stickyAction}><Button label={told ?? advanceLabel} variant={told ? "primary" : job.status === "READY_FOR_DELIVERY" ? "secondary" : "primary"} disabled={quoteWorkHold||checkHold||(job.status === "READY_FOR_DELIVERY" && job.paymentStatus !== "paid" && !mayGoHomeUnpaid(job))} onPress={() => (job.status === "READY_FOR_DELIVERY" ? setAdvanceConfirm({ route: id ?? "", jobId: job.id, status: job.status, epoch: advanceEpoch.current }) : arrivesHere(job) ? router.push(`/(tabs)/jobs/arrive/${job.id}`) : (missingWarning && !warnedMissing ? setWarnedMissing(true) : void handleAdvance()))} loading={advancing} style={{ marginBottom: spacing.md, ...(told ? { backgroundColor: board.done } : {}) }} /></View></>
      ) : null}

      {actionError?<ErrorState title="Action not completed" message={actionError} fill={false}/>:null}
      <JobTabs value={jobTab} onChange={(t)=>setTabPick({jobId:job.id,tab:t})} flags={{money:job.paymentStatus!=="paid"&&job.status!=="CANCELLED"&&!job.visitId&&job.totalAmount>0,office:approvals.some(a=>a.status==="pending")}} />

      <View style={{display: jobTab === "work" ? "flex" : "none"}}>
      {staffAction ? <Section>
        <Text style={{color: colors.textPrimary}}>{staffAction === "enqueue" ? "Mark arrived - standby? Releases the old bay reservation. No slot or service start is promised." : staffAction === "rework" ? "Send back to Work in progress for QC rework?" : "Admit at the actual time? Queue order, occupancy and upcoming reservations are checked before saving."}</Text>
        {staffAction === "admit" ? compatibleBays.map(b => <Button key={b.id} label={b.name} variant={standbyBay === b.id ? "primary" : "secondary"} onPress={() => setStandbyBay(b.id)} />) : null}
        <Button label="Confirm" disabled={staffAction === "admit" && !standbyBay} loading={advancing} onPress={() => void performStaffAction()} />
        <Button label="Cancel" variant="secondary" onPress={() => setStaffAction(null)} disabled={advancing} />
      </Section> : null}
      {!job.visitId&&job.status === "STANDBY" ? <Section><Text style={{color: colors.textPrimary}}>Waiting since {new Date(job.standbyArrivedAt ?? job.createdAt).toLocaleString("en-IN", {timeZone: "Asia/Kolkata"})}. No bay or time reserved.</Text>{quotePaymentHold?<Text style={{color: colors.textSecondary}}>Moves into a bay once the customer approves the quote.</Text>:<Button label="Move into a bay" onPress={() => setStaffAction("admit")} />}</Section> : null}
      <Section>
        {job.visitId?<Row label="Visit" value={sharedVisit.progress?.headline??(sharedVisit.error?"Visit unavailable":"Checking visit…")}/>:null}
        {sharedVisit.progress?.services.map(s=><Row key={s.id} label={s.name} value={s.status}/>)}
        <Row label="Scheduled" value={job.status === "STANDBY" ? "Waiting - no slot reserved" : scheduledTime} />
        <Row label="Duration" value={durationLabel} />
        <Row label={job.visitId?"Service estimate":"Expected ready"} value={job.status === "STANDBY" ? "Set on admission" : estimatedEndTime} />
      </Section>
      {isMultiDay && (
        <Section>
          <Text style={{ ...typography.title, color: colors.textPrimary }}>Day {dayCount.at} of {dayCount.of}</Text>
          <Text style={{ ...typography.caption, color: colors.textMuted }}>The bay stays kept for this car from {job.scheduledDate} to {job.estimatedEndDate}.</Text>
        </Section>
      )}
      {job.visitId&&!["DELIVERED","CANCELLED"].includes(job.status)?<Section><VisitBayControl job={job}/><VisitScheduleControl job={job}/></Section>:null}
      {job.status === "PENDING_VEHICLE" && job.bookingId ? <Button label="Arrived - standby" variant="secondary" disabled={Date.parse(job.scheduledAt) > Date.now()} onPress={() => setStaffAction("enqueue")} style={{marginBottom: spacing.md}} /> : null}
      {!job.visitBayPause&&job.status === "QUALITY_CHECK" ? <Button label="Send back for rework" variant="ghost" onPress={() => setStaffAction("rework")} style={{marginBottom: spacing.md}} /> : null}
      {!["DELIVERED","CANCELLED"].includes(job.status) ? <Fold title="Report a delay"><JobDelayControl key={JSON.stringify([job.id,job.updatedAt])} job={job}/></Fold> : null}
      {requiredBayType==='protection'&&['IN_PROGRESS','QUALITY_CHECK','READY_FOR_DELIVERY','DELIVERED'].includes(job.status) ? <Section><JobWorkSession key={job.id} job={job}/></Section> : null}
      {booking?.inspectionQuoteId&&job.status!=="CANCELLED"?<Fold title="Quote" hint="free inspection" defaultOpen><Section><InspectionQuote quoteId={booking.inspectionQuoteId} jobId={job.id}/></Section></Fold>:null}
      {booking?.priceOnRequest===true&&!booking.inspectionQuoteId&&job.status!=="CANCELLED"?<Fold title="Quotation" hint={booking.quoteStatus ?? "not started"} defaultOpen={booking.quoteStatus!=="approved"}><Section><GarageQuotation booking={booking}/>{booking.quoteStatus==="approved"&&!["DELIVERED","READY_FOR_DELIVERY"].includes(job.status)?<GarageExtraWork jobId={job.id}/>:null}</Section></Fold>:null}
      <CarArrivalNote job={job} onEdit={() => router.push(`/(tabs)/jobs/arrive/${job.id}`)} />
      <Fold title="Full check-up" hint={inspection ? (inspection.status === "finalized" ? "done" : "started") : undefined}>
      <Section>
        {inspection ? (
          <>
            <Row label="Status" value={inspection.status === "finalized" ? "Finalized" : "In progress"} />
            <Button
              label={inspection.status === "finalized" ? "View inspection" : "Continue inspection"}
              variant="secondary"
              onPress={() => openInspection()}
            />
          </>
        ) : job.status === "CANCELLED" || job.status === "DELIVERED" ? (
          <Text style={{ ...typography.caption, color: colors.textMuted }}>No check-up was recorded.</Text>
        ) : (
          <Button label="Start check-up" onPress={() => void handleStartInspection()} loading={startingInspection} />
        )}
      </Section>
      </Fold>
      <JoinVisit key={job.id} job={job}/>
      {job.statusHistory.length?<Fold title="History" hint={String(job.statusHistory.length)}>
      <Section>
        {job.statusHistory.map((entry, i) => (
          <View key={i} style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text style={{ ...typography.caption, color: colors.textPrimary }}>{JOB_STATUS_LABELS[entry.status] ?? entry.status}</Text>
            <Text style={{ ...typography.caption, color: colors.textMuted }}>{formatTime(entry.changedAt)}</Text>
          </View>
        ))}
      </Section></Fold>:null}
      {(!job.visitId&&job.status === "PENDING_VEHICLE" && Boolean(job.bookingId)) || (Boolean(job.isWalkIn) && job.status === "VEHICLE_RECEIVED" && job.paymentStatus === "unpaid") || (!job.visitId&&compatibleBays.length > 0 && !["STANDBY","DELIVERED","CANCELLED"].includes(job.status)) ? (
        <View style={{marginTop: spacing.sm}}>
          <TouchableOpacity accessibilityRole="button" accessibilityState={{expanded: moreOpen}} onPress={() => setMoreOpen((o) => !o)} style={{flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: spacing.md, marginBottom: spacing.sm, borderTopWidth: 1, borderTopColor: colors.divider}}>
            <Text style={{...typography.bodyMedium, color: colors.textPrimary}}><L>More actions</L></Text>
            <Text style={{...typography.body, color: colors.textMuted}}>{moreOpen ? "Hide" : [!job.visitId&&job.status === "PENDING_VEHICLE" && job.bookingId ? "Reschedule" : null, !job.visitId&&compatibleBays.length > 0 && !["STANDBY","DELIVERED","CANCELLED"].includes(job.status) ? "Bay" : null, job.isWalkIn && job.status === "VEHICLE_RECEIVED" && job.paymentStatus === "unpaid" ? "Cancel" : null].filter(Boolean).join(", ")}</Text>
          </TouchableOpacity>
          {moreOpen ? <>
      {!job.visitId&&job.status === "PENDING_VEHICLE" && job.bookingId ? (
        <Section>
          <Text style={{ ...typography.bodyMedium, color: colors.textPrimary }}>Reschedule booking</Text>
          <Text style={{ ...typography.caption, color: colors.textMuted }}>Late arrival? Move this booking to an upcoming slot before check-in. Same booking and job kept.</Text>
          {reslotDone ? <Text style={{ ...typography.caption, color: colors.textPrimary }}>Booking rescheduled. The new time is shown above.</Text> : null}
          {!reslotOpen ? <Button label="Reschedule" variant="secondary" onPress={() => void openReslot()} /> : (
            <View style={{ gap: spacing.sm }}>
              {reslotLoading ? <Text style={{ color: colors.textMuted }}>Loading upcoming slots...</Text> : null}
              {reslotError ? <Text accessibilityRole="alert" style={{ color: colors.textPrimary }}>{reslotError}</Text> : null}
              {!reslotLoading && !reslotError && reslotOptions.length === 0 ? <Text style={{ color: colors.textMuted }}>No upcoming slots in the next 14 days.</Text> : null}
              <ScrollView style={{ maxHeight: 260 }}>
                {reslotOptions.map(slot => <TouchableOpacity key={slot.startAt} disabled={reslotBusy} accessibilityRole="button" accessibilityState={{ selected: reslotPick?.startAt === slot.startAt }} onPress={() => setReslotPick(slot)} style={{ padding: spacing.md, marginBottom: spacing.xs, borderRadius: radius.md, borderWidth: 1, borderColor: reslotPick?.startAt === slot.startAt ? colors.accent : colors.textMuted }}><Text style={{ color: colors.textPrimary }}>{slotLabel(slot)}</Text></TouchableOpacity>)}
              </ScrollView>
              {reslotPick ? <><Text style={{ color: colors.textPrimary }}>Move this booking to {slotLabel(reslotPick)}? The studio will recheck bay capacity before saving.</Text><Button label="Confirm reschedule" onPress={() => void confirmReslot()} loading={reslotBusy} /></> : null}
              <Button label="Reload available times" variant="secondary" onPress={() => void openReslot()} disabled={reslotBusy || reslotLoading} />
              <Button label="Cancel" variant="secondary" onPress={() => { setReslotOpen(false); setReslotPick(null); }} disabled={reslotBusy} />
            </View>
          )}
        </Section>
      ) : null}

      {job.isWalkIn && job.status === "VEHICLE_RECEIVED" && job.paymentStatus === "unpaid" ? (
        cancelConfirm
          ? <Section><Text style={{color:colors.textPrimary}}>Cancel this walk-in? It was started by mistake. The bay is freed and nothing is charged.</Text><Button label="Confirm cancel" onPress={()=>void handleCancelWalkin()} loading={advancing}/><Button label="Keep walk-in" variant="secondary" disabled={advancing} onPress={()=>setCancelConfirm(false)}/></Section>
          : <Button label="Cancel walk-in" variant="secondary" onPress={()=>setCancelConfirm(true)} style={{marginBottom: spacing.md}} />
      ) : null}

      {job.isWalkIn && job.status === "STANDBY" && job.paymentStatus === "unpaid" && booking?.priceOnRequest === true && !booking.inspectionQuoteId && booking.quoteStatus !== "approved" ? (
        leaveConfirm
          ? <Section><Text style={{color:colors.textPrimary}}>Take this car off the waiting list? Use this when the car has left or the row is a duplicate. Nothing is charged.</Text><Button label="Yes, take it off" onPress={()=>void handleLeaveWaiting()} loading={advancing}/><Button label="Keep it" variant="secondary" disabled={advancing} onPress={()=>setLeaveConfirm(false)}/></Section>
          : <Button label="Car left the waiting area" variant="secondary" onPress={()=>setLeaveConfirm(true)} style={{marginBottom: spacing.md}} />
      ) : null}

      {!(job.isWalkIn && job.status === "VEHICLE_RECEIVED" && job.paymentStatus === "unpaid") && !(job.isWalkIn && job.status === "STANDBY" && booking?.priceOnRequest === true) && !["DELIVERED","CANCELLED"].includes(job.status) ? <Text style={{...typography.caption, color: colors.textMuted, marginBottom: spacing.md}}>To cancel this job once work has started, ask the office. They cancel it with a reason and handle any refund.</Text> : null}
      {!job.visitId&&compatibleBays.length > 0 && job.status !== "STANDBY" && job.status !== "DELIVERED" && job.status !== "CANCELLED" && (
        <>
          <Text style={sectionTitle}>Reassign Bay</Text>
          {reassignPick?<Section><Text style={{color:colors.textPrimary}}>Move this job to {reassignPick.name}?</Text><Button label="Confirm bay change" loading={reassigning} onPress={()=>void handleReassignBay(reassignPick.id)}/><Button label="Keep current bay" variant="secondary" disabled={reassigning} onPress={()=>setReassignPick(null)}/></Section>:null}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs, marginBottom: spacing.md }}>
            {compatibleBays.map((bay) => (
              <TouchableOpacity
                key={bay.id}
                style={{
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.sm,
                  borderRadius: radius.md,
                  borderWidth: 1,
                  borderColor: colors.textPrimary,
                  opacity: reassigning ? 0.5 : 1,
                }}
                onPress={() => setReassignPick({id:bay.id,name:bay.name})}
                disabled={reassigning}
              >
                <Text style={{ ...typography.captionMedium, color: colors.textPrimary }}>{bay.name}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </>
      )}
          </> : null}
        </View>
      ) : null}
      <JobStoreParts orderIds={job.storeOrderIds ?? []} />
      <JobMaterials jobId={job.id} studioId={job.studioId} locked={job.status === "DELIVERED" || job.status === "CANCELLED"} />
      </View>

      <View style={{display: jobTab === "money" ? "flex" : "none"}}>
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
              {bookingMembership.washUsed ? "Wash credit used" : bookingMembership.discountApplied ? "Membership discount applied" : "Member"}
            </Text>
          ) : (
            <Text style={{ ...typography.caption, color: colors.textMuted, flexShrink: 1 }}>
              Membership not active - no benefits apply yet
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
      {MEMBERSHIP_SETTLEMENT_ENABLED && booking?.membershipWashUsed && booking.totalAmount === 0 && job.totalAmount === 0 && !(job as { settlementKind?: string }).settlementKind && job.status !== "CANCELLED" && !["CANCELLED","EXPIRED"].includes(booking.status) ? <Section>
        <Text style={{color:colors.textPrimary}}>Membership-covered, not yet settled</Text>
        <Button label="Settle membership-covered visit" loading={paymentActionLoading} onPress={()=>{setPaymentActionLoading(true);setActionError(null);void httpsCallable(functions,"settleMembershipCoveredJob")({jobId:job.id}).catch(e=>setActionError(e instanceof Error?e.message:"Could not settle this visit.")).finally(()=>setPaymentActionLoading(false));}} />
      </Section> : null}
      <Text style={sectionTitle}>{job.visitId?"Service payment":"Payment"}</Text>
      <Section>
        <Row label="Status" value={job.cashReconciliationId&&job.paymentStatus!=="paid"?"Cash receipt under review - do not collect again":membershipCoveredLabel(job) ?? (booking && job.totalAmount === 0 ? membershipCoveredLabel(booking) : null) ?? payOptimistic ?? (paymentRead === "loading" ? "Checking payment status..." : paymentRead === "error" ? "Payment status unavailable" : unifiedPaymentLabel)} />
        {paymentRead === "error" && (
          <>
            <Text style={{ ...typography.caption, color: colors.textMuted, marginTop: spacing.xs }}>
              The payment record could not be loaded. Do not record or collect a payment until the real status loads - the job may already be paid.
            </Text>
            <Button label="Retry payment status" size="md" variant="secondary" style={{ marginTop: spacing.xs }} onPress={() => setPaymentRetryTick((t) => t + 1)} />
          </>
        )}
        {!job.visitId&&paymentRead === "ready" && !payment && job.paymentStatus === "paid" && (
          <Text style={{ ...typography.caption, color: colors.textMuted, marginTop: spacing.xs }}>
            This job is marked paid, but no payment record was found. Do not collect again - ask the office to reconcile the payment record.
          </Text>
        )}
        {(payment as (Payment & {invoiceReviewNeeded?:boolean})|null)?.invoiceReviewNeeded ? <Text style={{color:colors.textMuted}}>Money received, but this payment needs office review. The job is not marked paid. Do not collect another payment.</Text> : null}
        {payment?.method === "cash" && ["failed","cancelled"].includes(payment.status) ? <Text style={{color:colors.textMuted}}>The previous recording attempt did not complete. Check whether cash is already in hand before recording it. Do not collect it again.</Text> : null}
        <JobServiceEditor key={job.id} job={job} serviceName={serviceName} owner={advanceAuth?staffAuthFingerprint(advanceAuth):null} tenantId={advanceAuth?.tenantId??null} />
        <JobPriceEditor job={job} approvals={approvals} />
        <Row label="Job total" value={formatPaise(job.totalAmount)} />
        {job.combinedSettlement?<><Row label="Verified advance" value={formatPaise(job.combinedSettlement.advanceCapturedPaise)}/><Row label="Balance due" value={formatPaise(job.combinedSettlement.balanceDuePaise)}/></>:null}
        {!job.visitId&&!job.cashReconciliationId&&job.combinedPayment&&(job.combinedPayment.choice==="full"||Boolean(job.combinedSettlement?.advancePaymentId))&&job.paymentStatus!=="paid"&&job.status!=="CANCELLED"&&paymentRead==="ready"&&!quotePaymentHold&&(!payment||["failed","cancelled"].includes(payment.status))&&job.combinedSettlement?.balanceDuePaise!==0?<CombinedCashReceipt jobId={job.id} balancePaise={Math.max(0,job.totalAmount-(job.combinedSettlement?.advanceCapturedPaise??0)-(job.offlineSettlement?.appliedPaise??0))}/>:null}
        {payment ? <Row label="Method" value={payment.method === "cash" ? "Cash" : payment.method === "razorpay_payment_link" ? "Online payment link" : payment.method === "upi_manual" ? "UPI - office confirmation" : "Bank transfer - office confirmation"} /> : null}
        {invoice && <Row label="Invoice" value={invoice.invoiceNumber} />}
        {paymentRead === "ready" && payment?.method === "razorpay_payment_link" && ["pending","processing"].includes(payment.status)?<Button label="Refresh recorded payment status" size="md" variant="secondary" onPress={()=>setPaymentRetryTick(t=>t+1)}/>:null}

        {!job.visitId&&!job.cashReconciliationId&&!(MEMBERSHIP_SETTLEMENT_ENABLED && (membershipCoveredLabel(job) || (booking && membershipCoveredLabel(booking)))) && !job.combinedPayment && !cashConfirmLive && !payOptimistic && paymentRead === "ready" && (!payment || (payment.method === "cash" && ["failed","cancelled"].includes(payment.status))) && job.paymentStatus !== "paid" && job.status !== "CANCELLED" && (
          <Button
            label={UPI_RECORD_ENABLED ? "Record payment" : "Record cash payment"}
            disabled={quotePaymentHold}
            onPress={() => void handleRecordCashPayment()}
            loading={paymentActionLoading}
            size="md"
            style={{ marginTop: spacing.xs }}
          />
        )}
        {!job.cashReconciliationId&&!cashConfirmLive && !payOptimistic && paymentRead === "ready" && payment &&
          payment.jobId === job.id &&
          payment.tenantId === job.tenantId &&
          job.paymentStatus !== "paid" &&
          (payment.status === "pending" || payment.status === "processing") &&
          payment.method === "cash" && (
            <Button
              label="Confirm cash received"
              onPress={handleConfirmCashPayment}
              loading={paymentActionLoading}
              size="md"
              style={{ marginTop: spacing.xs }}
            />
          )}
        {paymentRead === "ready" && payment &&
          payment.jobId === job.id &&
          (payment.status === "pending" || payment.status === "processing") &&
          payment.method !== "cash" &&
          payment.method !== "razorpay_payment_link" && (
            <Text style={{ ...typography.caption, color: colors.textMuted, marginTop: spacing.xs }}>
              UPI payment claimed. Waiting for the office to check the account and confirm.
            </Text>
          )}
        {paymentRead === "ready" && payment && payment.jobId === job.id && payment.status === "pending" && payment.method === "razorpay_payment_link" && (
          <Text style={{ ...typography.caption, color: colors.textMuted, marginTop: spacing.xs }}>
            Payment link pending. No payment is confirmed in AutoDeck yet. Counter collection is on hold. A safe switch is not available here yet; do not collect a second payment.
          </Text>
        )}
      {cashConfirm && cashConfirmLive ? <View style={{marginTop:spacing.md,gap:spacing.sm}}>
        {UPI_RECORD_ENABLED && cashConfirm.mode === "record" && job ? <RecordPaymentFields totalPaise={job.totalAmount} method={payMethod} onMethod={setPayMethod} verified={payVerified} onVerified={setPayVerified} reference={payRef} onReference={setPayRef} /> : null}

        <Text style={{color: colors.textPrimary}}>{cashConfirm.mode === "record" ? (UPI_RECORD_ENABLED && payMethod === "upi_manual" ? "Payment claimed? Sends the full amount to the office to check the account and mark paid. The job stays unpaid until then." : "Record cash payment? Confirms the customer paid in full at the studio.") : "Confirm cash received? Marks this payment complete and issues the invoice."}</Text>
        {cashError ? <Text accessibilityRole="alert" style={{color: colors.textPrimary}}>{cashError}</Text> : null}
        <Button label="Confirm" onPress={() => void performCashAction(cashConfirm.armId)} loading={paymentActionLoading} />
        <Button label="Cancel" variant="secondary" disabled={paymentActionLoading} onPress={() => { setCashConfirm(null); setCashError(null); }} />
      </View> : null}
      </Section>
      </View>

      <View style={{display: jobTab === "office" ? "flex" : "none"}}>
      <Text style={sectionTitle}>Approvals</Text>
      {pendingApprovalNote(creatingApproval ? "sending" : approvalSent ? "sent" : "idle", approvals.length, approvalsBefore) ? (
        <Section>
          <Text style={{ ...typography.caption, color: colors.textMuted }}>{pendingApprovalNote(creatingApproval ? "sending" : approvalSent ? "sent" : "idle", approvals.length, approvalsBefore)}</Text>
        </Section>
      ) : null}
      {approvals.length === 0 && !showApprovalForm && !creatingApproval && !approvalSent && (
        <Section>
          <Text style={{ ...typography.caption, color: colors.textMuted }}>No additional work requested.</Text>
        </Section>
      )}
      {approvals.map((a) => (
        <Section key={a.id}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
            <View style={{ flex: 1 }}>
              <Text style={{ ...typography.bodyMedium, color: colors.textPrimary }}>
                {a.serviceName}
                {a.quantity > 1 ? ` ×${a.quantity}` : ""}
              </Text>
              <Text style={{ ...typography.caption, color: colors.textMuted, marginTop: spacing.xxs }}>{a.reason}</Text>
              <Text style={{ ...typography.caption, color: colors.textMuted, marginTop: spacing.xxs }}>
                +{formatPaise(a.priceImpact)} · New total {formatPaise(a.newTotal)}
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
        </Section>
      ))}

      {quotePaymentHold ? <Text style={{...typography.body,color:colors.textSecondary,marginBottom:spacing.md}}>The customer must approve the original booking quote before additional work can be requested. Existing requests stay available after that approval.</Text> : null}
      {!quotePaymentHold && job.status !== "DELIVERED" && job.status !== "CANCELLED" && (
        <>
          {!showApprovalForm ? (
            <Button
              label="Request Approval"
              variant="secondary"
              onPress={openApprovalForm}
              style={{ marginBottom: spacing.md }}
            />
          ) : (
            <Section>
              <Text style={{ ...typography.captionMedium, color: colors.textSecondary, marginBottom: spacing.xs }}>
                Additional service
              </Text>
              {/* A long catalogue is searched, not shown as a wall of buttons: at most 6 matches, the chosen one first. */}
              {services.length > 6 ? <TextInput label="Find a service" placeholder="Type a name, e.g. ceramic" value={serviceQuery} onChangeText={setServiceQuery} /> : null}
              <View style={{ gap: spacing.xs, marginBottom: spacing.sm }}>
                {catalogue.loading?<Text>Checking the accepted service list…</Text>:null}{catalogue.error?<Text>{catalogue.error}</Text>:null}{catalogue.error?<Button label="Refresh services" variant="secondary" onPress={catalogue.refresh}/>:null}{pickList(services, serviceQuery, selectedServiceId).map((s) => {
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
            </Section>
          )}
        </>
      )}
      {ADMIN_APPROVAL_ENABLED && job ? <Section><AdminRequestPanel targetType="job" targetId={job.id} tenantId={job.tenantId} studioId={job.studioId} /></Section> : null}
      </View>
    </ScrollView>
  );
}

// QA brief S6: the one primary action stays in reach while the sections scroll (web; native keeps it in place).
const stickyAction = (Platform.OS === "web" ? { position: "sticky", top: 8, zIndex: 5 } : {}) as object;
const sectionTitle = { ...typography.title, color: colors.textPrimary, marginBottom: spacing.sm } as const;

// Closed by default; children stay mounted so saved ticks and counters keep working.
function Fold({ title, hint, defaultOpen, children }: { title: string; hint?: string | undefined; defaultOpen?: boolean | undefined; children: React.ReactNode }) {
  const [open, setOpen] = useState(Boolean(defaultOpen));
  return (
    <View style={{ marginBottom: spacing.md }}>
      <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${title}${hint ? `, ${hint}` : ""}`} onPress={() => setOpen((o) => !o)}
        style={{ minHeight: 56, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingHorizontal: 18, borderRadius: 18, backgroundColor: isNightPalette ? "rgba(55,55,53,0.92)" : board.card }}>
        <Text style={{ ...typography.bodyMedium, color: colors.textPrimary }}>{title}</Text>
        <Text style={{ ...typography.caption, color: colors.textMuted }}>{hint ? `${hint}  ` : ""}{open ? "Hide" : "›"}</Text>
      </TouchableOpacity>
      <View style={{ display: open ? "flex" : "none", marginTop: spacing.sm }}>{children}</View>
    </View>
  );
}

function Section({ children }: { children: React.ReactNode }) {
  return (
    <View style={{ backgroundColor: isNightPalette ? "rgba(55,55,53,0.92)" : board.card, borderRadius: 22, padding: 20, marginBottom: spacing.md, gap: spacing.sm }}>
      {children}
    </View>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
      <Text style={{ ...typography.caption, color: colors.textMuted }}>{label}</Text>
      <Text style={{ ...typography.captionMedium, color: colors.textPrimary, maxWidth: "60%", textAlign: "right" }}>{value}</Text>
    </View>
  );
}
