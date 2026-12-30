import{useVisitBill}from'../../../lib/use-visit-bill';
import{visitFundingLabel}from'@autodeck/core';
import{VisitCharges}from'../../../ui/VisitCharges';
import {useSharedVisit} from '../../../hooks/useSharedVisit';
import { customerErrorCopy } from "../../../lib/server-error";
import {recordedReadyAt,visitProgress,vehicleSnapshotLabel,REFUND_START_WORKING_DAYS} from '@autodeck/core';
import {VisitFeedback} from '../../../ui/VisitFeedback';
import { cancellationErrorMessage } from "../../../lib/cancellation-error";
import{verifyMyCustomerDocId}from'../../../lib/auth-service';
import { bookingPayOutcomeMessage } from "../../../lib/native-pay-core";
import { listOwnerKey } from "../../../lib/owner-key";
import { useOnline } from "../../../lib/online";
import { SavedCopyPanel } from "../../../ui/saved-copy";
import { useMinuteNow } from "@autodeck/ui/clock";
import { carLook, isToCollect, rulesOf, jobDuePaise, membershipCoveredLabel, nextVisitDay, visitTiming, customerTimingLine } from "@autodeck/core";
import { formatDateShort } from "@autodeck/ui";
import { ClubToday } from "../../../ui/ClubToday";
import { manualRefundNotice } from "../../../lib/manual-refund-notice";
import { orderWords, pickBy } from "../../../lib/order-words";
import { NextVisit } from "../../../ui/NextVisit";
import { OrderSteps } from "../../../ui/OrderSteps";
import { formatServiceTime } from "../../../lib/duration";
import { invoiceHref } from "../../../lib/invoice-display";
import {canResumeBookingAdvance,canResumeJobPayment,customerPaymentLabel}from "../../../lib/existing-job-payment";
import { useState, useEffect, useRef } from "react";
import { listenToMyVehicles } from "../../../lib/vehicle-service";
import { useAuth } from "../../../hooks/useAuth";
import type { Vehicle, Warranty } from "@autodeck/core";
import { listenToVehicleWarranties } from "../../../lib/warranty-service";
import { eWarrantyCards } from "../../../lib/protection-plan";
import { EWarrantyCard } from "../../../ui/EWarrantyCard";
import { Linking, Platform, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { listenToBooking, todayIST, cancelBooking, approveBookingQuote, declineBookingQuote } from "../../../lib/booking-service";
import { GarageQuoteCard } from "../../../ui/GarageQuoteCard";
import { getJobIdForBooking } from "../../../lib/job-service";
import { initiatePayment, requestAdvancePayment } from "../../../lib/payment-service";
import { payOnline, payWithPaymentLink } from "../../../lib/razorpay-checkout";
import { useLang } from "../../../lib/i18n";
import { listenToJobForBooking, listenToJobById, bookingFromJob } from "../../../lib/job-service";
import { listenToPaymentForJob } from "../../../lib/payment-service";
import { listenToApprovalsForJob, respondToApproval } from "../../../lib/approval-service";
import { getReview, submitReview } from "../../../lib/review-service";
import { PickupCard } from "../../../ui/PickupCard";
import { listenToInspection } from "../../../lib/inspection-service";
import type { Booking, Service, ServiceJob, Payment, ApprovalRequest, Inspection } from "@autodeck/core";
import { bookedTimePassed, bookingMissedAt, isBookingMissed, keptForNewTime, needsNewTime, noTimeYet, visitPaid, isBookingLateToday, bookingCode } from "@autodeck/core";
import type * as BookingDevSample from "../../../lib/booking-dev-sample";
// Dev-only sample data: required only under __DEV__ so production bundles never contain it (see metro.config.js and scripts/prod-bundle-guard.mjs).
const devSample = __DEV__ ? (require("../../../lib/booking-dev-sample") as typeof BookingDevSample) : null;
import { space } from "@autodeck/ui/theme";
import { getRescheduleEligibility, rescheduleEntry, cancelState, expectedReady, readyRowTitle, showsPlannedEnd } from "../../../lib/booking-rules";
import { googleCalendarUrl, icsFor } from "../../../lib/calendar-link";
import { enablePush, pushPermission } from "../../../lib/push";
import { shouldAskPush, PUSH_ASKED_KEY } from "../../../lib/push-ask";
import { CancelBooking } from "../../../ui/CancelBooking";
import { TakenOff, TakeServiceOff } from "../../../ui/TakeServiceOff";
import { EveningBefore, withUsWords } from "../../../ui/EveningBefore";
import { LiveJobCard } from "../../../ui/LiveJobCard";
import { JobTimeline } from "../../../ui/JobTimeline";
import { clockTime } from "../../../lib/clock";
import { FinalChecksPane } from "../../../ui/FinalChecksPane";
import { dryingStage, jobStage } from "../../../ui/job-stage";
import { getServiceCatalogue } from "../../../lib/catalogue-service";
import { Facts } from "../../../ui/choices";
import { Button, Kicker, Loading, Notice, Pane, Row, Screen, SectionTitle, T, formatPlate, rupees } from "../../../ui/kit";
import { NeedAnything } from "../../../ui/need-anything";
import { AfterVisit } from "../../../ui/after-visit";
import { CheckInCode } from "../../../ui/check-in-code";
import { VisitPhotos } from "../../../ui/visit-photos";
import { problemHref, tellUsBy } from "../../../lib/problem-report";
import { readyHero } from "../../../lib/ready-hero";
import { peekVisit, rememberVisits, visitOwner } from "../../../lib/visit-snapshot";
import { QuickTrack } from "../../../ui/QuickTrack";
import { carCut, useSharedPictures } from "../../../ui/car-cut";
import { CoverPull, VisitScene, type CoverHandle } from "../../../ui/VisitScene";
import { Panel, PanelRow, Section } from "../../../ui/floor";
import { PAY_TO_KEEP, dayWords } from "../../../lib/home-stage";
import { ShowOff } from "../../../ui/ShowOff";
import { lightReached, minutesLeft, rememberUnveiled, wasUnveiled } from "../../../lib/visit-stage";

const EXISTING_PAYMENT_PENDING = "Payment is not confirmed yet. This page updates after server verification. Do not pay a second time.";
const EXISTING_PAYMENT_OPEN_FAILED = "Could not open the existing payment. Do not start a second payment; contact the studio.";


const BOOKING_STATUS_LABELS: Record<string, string> = {
  PENDING: "Pending",
  CONFIRMED: "Confirmed",
  ACTIVE: "Vehicle at studio",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  EXPIRED: "Expired",
};


// Multi-day PPF services run into thousands of minutes - express as hours
// once past a day (this is service-time, not calendar time; the
// authoritative calendar span is shown separately via "Expected ready").

export default function BookingDetailScreen() {
  const { id, already, placed, next, mock, pickup, returnTo } = useLocalSearchParams<{ id: string; already?: string; next?: string; placed?: string; mock?: string; pickup?: string; returnTo?: string }>();
  // Opened from Notifications: Back returns to that list, not an unrelated default.
  // Dev preview only (?mock=1/2, __DEV__): sample screens render without a session,
  // but a persisted Firebase session can exist in this browser - so every write and
  // every navigation into a write flow is blocked explicitly, never relying on the
  // fake ids being rejected by the backend.
  const isMock = __DEV__ && !!devSample && (mock === "1" || mock === "2");
  const router = useRouter();
  useLang();
  const [, tick] = useState(0);
  useEffect(() => { const timer = setInterval(() => tick(n => n + 1), 30000); return () => clearInterval(timer); }, []);
  const [retryTick,setRetryTick] = useState(0);
  const [feedError,setFeedError] = useState<string|null>(null);
  const authB = useAuth();
  // Back online: try the booking again by itself.
  const online = useOnline();
  useEffect(() => { if (online && feedError) setRetryTick((n) => n + 1); }, [online]);
  const[resolvedRoute,setResolvedRoute]=useState('');
  const [booking, setBooking] = useState<Booking | null>(null);
  const [walkIn, setWalkIn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);
  const [payingNow, setPayingNow] = useState(false);
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [awaitingLinkId,setAwaitingLinkId]=useState<string|null>(null);
  const routeScope=JSON.stringify([id,authB.status,authB.status==='ready'?listOwnerKey(authB)?.key??null:null,authB.status==='ready'?authB.claims.tenantId:null,retryTick]);const routeRef=useRef(routeScope);routeRef.current=routeScope;const actionEpoch=useRef(0),actionLock=useRef(false);
  useEffect(()=>{actionEpoch.current++;actionLock.current=false;setCancelling(false);setPayingNow(false);setConfirmingCancel(false);setActionError(null);setAwaitingLinkId(null);setStars(0);setNote('');setRated(false);setRateBusy(false);setRateError(null);setDecidingId(null);setDecideError(null);setQuoteBusy(false);setQuoteAction(null);return()=>{actionEpoch.current++}},[routeScope]);
  const mockWriteBlocked = (): boolean => {
    if (!isMock) return false;
    setActionError("Sample preview - changes are not saved.");
    return true;
  };
  const minuteNow = useMinuteNow();
  const [job, setJob] = useState<ServiceJob | null>(null);
  // The visit read has answered at least once for this link (visit found, none yet, or failed).
  const [jobRead, setJobRead] = useState(false);
  const sharedVisit=useSharedVisit(job,booking?.updatedAt);
  const visitFunding=useVisitBill(sharedVisit?.data);
  const groupedPaymentLabel=job?.visitId?(visitFundingLabel(sharedVisit?.data,visitFunding.bill,job.id,visitFunding.error)??'Loading the bill'):null;
  const sharedProgress=sharedVisit?.data?.status==='grouped'?visitProgress(sharedVisit.data):null;
  const [payment, setPayment] = useState<Payment | null>(null);
  const[paymentRead,setPaymentRead]=useState<'loading'|'ready'|'error'>('loading');const[paymentScope,setPaymentScope]=useState('');const paymentGeneration=useRef(0);const resumeLock=useRef(false);

  const [approvals, setApprovals] = useState<ApprovalRequest[]>([]);
  const liveApprovalsRef=useRef(approvals);liveApprovalsRef.current=approvals;
  const [inspection, setInspection] = useState<Inspection | null>(null);
  const cover = useRef<CoverHandle>(null);
  const [unveiled, setUnveiled] = useState<string | null>(null);
  const [showing, setShowing] = useState(false);
  const reviewEdits=useRef(0);
  const [reviewReply,setReviewReply]=useState<string|null>(null);
  const [stars, setStars] = useState(0);
  const [note, setNote] = useState("");
  const [rated, setRated] = useState(false);

  const [rateBusy, setRateBusy] = useState(false);
  const [rateError, setRateError] = useState<string | null>(null);

  async function handleRate() {
    if (mockWriteBlocked()) return;
    if (!id || booking?.status!=="COMPLETED" || stars < 1||actionLock.current) return;
    const scope=routeScope,gen=actionEpoch.current;const current=()=>routeRef.current===scope&&actionEpoch.current===gen;actionLock.current=true;
    setRateBusy(true);
    setRateError(null);
    try {
      await submitReview(id, stars, note,job?.id);
      if(current())setRated(true);
    } catch {
      if(current())setRateError("Couldn't save your rating. Try again.");
    } finally {
      if(current()){actionLock.current=false;setRateBusy(false);}
    }
  }

  useEffect(() => {
    // Dev preview only (__DEV__ is false in production builds): show sample data, no network.
    if (__DEV__ && devSample && mock === "1") { setBooking(devSample.DEV_SAMPLE_BOOKING); setSvc(devSample.DEV_SAMPLE_SERVICE as unknown as Service); setSvcLoaded(true); setLoading(false); setPayment(null); setPaymentRead('ready'); return; }
    if (__DEV__ && devSample && mock === "2") { setBooking(devSample.DEV_SAMPLE_PREMIUM_BOOKING); setSvc(devSample.DEV_SAMPLE_PREMIUM_SERVICE as unknown as Service); setSvcLoaded(true); setLoading(false); setPayment(null); setPaymentRead('ready'); return; }
    if (!id) {setLoading(false);return;}
    let alive=true;setLoading(true);setFeedError(null);setJob(null);setJobRead(false);setPayment(null);setBooking(null);setActionError(null);
    setWalkIn(false);
    let stopJob: (() => void) | undefined;
    let stopQuoteBooking:(()=>void)|undefined;
    // No booking under this id (or it is not readable): a walk-in visit has only a job, and the link carries the job id.
    const fallbackToJob = (err: Error | null) => {
      if(!alive)return;
      stopJob?.();
      stopJob = listenToJobById(
        id,
        (j) => {
          if(!alive)return;setResolvedRoute(id);
          if (j) { setResolvedRoute(id); setWalkIn(true); setFeedError(null); setJob(j);setJobRead(true); setBooking(bookingFromJob(j));if(j.bookingId){stopQuoteBooking?.();stopQuoteBooking=listenToBooking(j.bookingId,b=>{if(alive&&b){setWalkIn(true);setBooking(b);}},e=>{if(alive)setFeedError(customerErrorCopy(e.message,'We could not load this booking. Check your connection and try again.'));});} }
          else if (err) setFeedError(customerErrorCopy(err.message,'We could not load this booking. Check your connection and try again.'));
          else setBooking(null);
          setLoading(false);
        },
        (e) => { if(!alive)return;setResolvedRoute(id);setFeedError(customerErrorCopy((err ?? e).message,'We could not load this booking. Check your connection and try again.')); setLoading(false); },
      );
    };
    // A booking just placed: the customer's own copy can be a few seconds behind, so look again before saying it is missing.
    let stopBooking:(()=>void)|undefined,again:ReturnType<typeof setTimeout>|undefined,looks=0;
    const open = () => {
      stopBooking = listenToBooking(id, (value) => { if(!alive)return;setResolvedRoute(id);if (value) { stopJob?.(); stopJob = undefined; setWalkIn(false); setFeedError(null); setBooking(value); setLoading(false); } else fallbackToJob(null); }, (err) => {
        if (alive && (placed === "1" || already === "1") && looks < 12) { looks += 1; again = setTimeout(open, 1500); } else fallbackToJob(err);
      });
    };
    open();
    return () => { alive=false;clearTimeout(again);stopBooking?.(); stopJob?.();stopQuoteBooking?.(); };
  }, [id,retryTick,placed,already]);

  useEffect(() => {
    if (!id || !booking || walkIn) return;
    let alive=true;const stop=listenToJobForBooking(id, booking.tenantId, booking.customerId,j=>{if(alive){setJob(j);setJobRead(true)}},()=>{if(alive){setJob(null);setJobRead(true);if(!isMock){setPayment(null);setPaymentRead('error')}}});return()=>{alive=false;stop()};
    // The booking is live, the job is read now and then: a new step on the booking reads the job again.
  }, [id, booking?.tenantId, booking?.customerId, booking?.status, booking?.paymentStatus, walkIn]);

  useEffect(() => {
    if (!job) {
      setInspection(null);
      return undefined;
    }
    setInspection(null);let alive=true;const stop=listenToInspection(job.id, value=>{if(alive)setInspection(value)}, () => undefined);return()=>{alive=false;stop()};
  }, [job?.id]);

  const liveBookingRef=useRef(booking),livePaymentRef=useRef(payment);liveBookingRef.current=booking;livePaymentRef.current=payment;
  const [verifiedOwner,setVerifiedOwner]=useState('');
  const bookOwnerKey=authB.status==='ready'?listOwnerKey(authB):null;const ownerKey=authB.status==='ready'&&job&&booking&&job.customerId===booking.customerId&&bookOwnerKey!==null&&bookOwnerKey.key===job.customerId&&job.tenantId===booking.tenantId&&job.tenantId===authB.claims.tenantId&&resolvedRoute===id?[authB.user.uid,authB.claims.tenantId,job.customerId,job.id,id].join('|'):'';
  useEffect(()=>{let alive=true;setVerifiedOwner('');if(ownerKey&&job)void verifyMyCustomerDocId(job.customerId).then(ok=>{if(alive&&ok)setVerifiedOwner(ownerKey)}).catch(()=>{});return()=>{alive=false};},[ownerKey]);
  const ownerVerified=Boolean(ownerKey)&&verifiedOwner===ownerKey;
  useEffect(()=>{
    if(!id||!booking||!ownerVerified||authB.status!=='ready'||booking.tenantId!==authB.claims.tenantId||listOwnerKey(authB)?.key!==booking.customerId||booking?.status!=='COMPLETED'||isMock)return;
    const edit=reviewEdits.current;let alive=true;
    void getReview(id,job?.id).then(r=>{if(alive&&r&&reviewEdits.current===edit){setStars(r.rating);setNote(r.comment);setRated(true);setReviewReply(r.officeReply?.text??null)}}).catch(()=>{});
    return()=>{alive=false};
  },[id,booking?.status,job?.id,ownerVerified,routeScope,isMock]);
  const advanceBinding = booking?.combinedPayment?.choice === "advance20" && booking.paymentStatus === "unpaid" && booking.advancePaymentId ? { paymentId: booking.advancePaymentId, bookingId: booking.id, amount: booking.combinedPayment.payNowPaise, studioId: booking.studioId } : undefined;
  useEffect(() => {
    if(isMock)return;const generation=++paymentGeneration.current;resumeLock.current=false;setPayingNow(false);setPayment(null);setPaymentRead('loading');setPaymentScope('');
    if(!job||authB.status!=="ready"||job.tenantId!==authB.claims.tenantId||!ownerVerified||resolvedRoute!==id)return;
    const scope=[job.id,job.tenantId,job.customerId,advanceBinding?.paymentId??'job'].join('|');
    const stop=listenToPaymentForJob(job.id,job.tenantId,job.customerId,p=>{if(paymentGeneration.current!==generation)return;if(p&&((!advanceBinding&&p.jobId!==job.id)||(advanceBinding&&(p.id!==advanceBinding.paymentId||p.bookingId!==booking?.id||p.jobId!==null))||p.tenantId!==job.tenantId||p.customerId!==job.customerId)){setPayment(null);setPaymentRead('error');setPaymentScope(scope);return}setPayment(p);setPaymentRead('ready');setPaymentScope(scope)},()=>{if(paymentGeneration.current!==generation)return;setPayment(null);setPaymentRead('error');setPaymentScope(scope)},advanceBinding);
    return()=>{paymentGeneration.current++;stop()};
  }, [job?.id,job?.tenantId,job?.customerId,authB.status,authB.status==='ready'?authB.user.uid:null,authB.status==='ready'?authB.claims.tenantId:null,resolvedRoute,id,ownerVerified,advanceBinding?.paymentId,advanceBinding?.amount,advanceBinding?.bookingId,advanceBinding?.studioId]);

  useEffect(() => {
    setApprovals([]);if (!job) return;let alive=true;
    const stop=listenToApprovalsForJob(job.id, job.tenantId, job.customerId, values=>{if(alive)setApprovals(values)}, () => undefined);return()=>{alive=false;stop()};
  }, [job?.id]);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const store = (globalThis as any).localStorage as { getItem(k: string): string | null; setItem(k: string, v: string): void } | undefined;
  const calKey = `autodeck.cal.${id}`;
  const [calAdded, setCalAdded] = useState<boolean>(() => { try { return store?.getItem(calKey) === "1"; } catch { return false; } });
  const [pushAsked, setPushAsked] = useState<boolean>(() => { try { return store?.getItem(PUSH_ASKED_KEY) === "1"; } catch { return false; } });
  const [pushBusy, setPushBusy] = useState(false);
  const [pushResult, setPushResult] = useState<"on" | "denied" | null>(null);
  const currentPaymentScope=job?[job.id,job.tenantId,job.customerId,advanceBinding?.paymentId??'job'].join('|'):'';
  const paymentOwnerCurrent=ownerVerified&&authB.status==='ready'&&job?.tenantId===authB.claims.tenantId&&resolvedRoute===id;
  const paymentIsCurrent=paymentOwnerCurrent&&paymentScope===currentPaymentScope&&paymentRead==='ready';
  const awaitingLinkConfirmation=Boolean(paymentIsCurrent&&payment?.id===awaitingLinkId&&payment.status==='pending');
  const timePassed=!!booking&&bookedTimePassed(booking,job?.status,minuteNow);const resumeReady=paymentIsCurrent&&!timePassed;
  const resumeAllowed=!job?.visitId&&!job?.cashReconciliationId&&!awaitingLinkConfirmation&&(advanceBinding?canResumeBookingAdvance({booking,payment,ready:resumeReady}):canResumeJobPayment({auth:authB.status==='ready'?{uid:job?.customerId??'',tenantId:authB.claims.tenantId}:null,job,payment,ready:resumeReady&&booking?.status!=="CANCELLED"&&booking?.status!=="EXPIRED"}));
  const resumeKey=JSON.stringify([currentPaymentScope,resumeAllowed,payment?.id,job?.cashReconciliationId]);
  const resumeLatest=useRef({key:resumeKey,epoch:0,allowed:resumeAllowed});if(resumeLatest.current.key!==resumeKey)resumeLatest.current={key:resumeKey,epoch:resumeLatest.current.epoch+1,allowed:resumeAllowed};
  const resumeEpoch=resumeLatest.current.epoch;
  async function resumePayment(){if(resumeLatest.current.epoch!==resumeEpoch||!resumeLatest.current.allowed||mockWriteBlocked()||resumeLock.current||payingNow||!resumeAllowed||!payment)return;resumeLock.current=true;const generation=paymentGeneration.current;setPayingNow(true);setActionError(null);try{const outcome=await payWithPaymentLink(payment.id,payment.paymentUrl??null,{webSameTab:true});if(generation===paymentGeneration.current){if(outcome==='pending')setAwaitingLinkId(payment.id);setActionError(outcome==='paid'?null:EXISTING_PAYMENT_PENDING);}}catch{if(generation===paymentGeneration.current)setActionError(EXISTING_PAYMENT_OPEN_FAILED);}finally{if(generation===paymentGeneration.current){resumeLock.current=false;setPayingNow(false)}}}
  const [car, setCar] = useState<Vehicle | null>(null);
  useSharedPictures([car ?? booking?.vehicleSnapshot]);
  useEffect(() => {
    setCar(null);if (authB.status !== "ready" || !booking||!ownerVerified) return;let alive=true;
    const stop=listenToMyVehicles(booking.customerId, authB.claims.tenantId, (vs) => {if(alive)setCar(vs.find((v) => v.id === booking.vehicleId) ?? null)}, () => {});return()=>{alive=false;stop()};
  }, [authB, booking?.vehicleId,ownerVerified,booking?.customerId]);
  // The warranty this visit gave, once the car is home.
  const [given, setGiven] = useState<Warranty[]>([]);
  useEffect(() => {
    setGiven([]); if (authB.status !== "ready" || !ownerVerified || job?.status !== "DELIVERED") return;
    let alive = true; const jobId = job.id;
    const stop = listenToVehicleWarranties(job.vehicleId, authB.claims.tenantId, job.customerId, (rows) => { if (alive) setGiven(rows.filter((w) => w.jobId === jobId)); }, () => undefined);
    return () => { alive = false; stop(); };
  }, [authB, ownerVerified, job?.id, job?.status, job?.vehicleId, job?.customerId]);
  const [svc, setSvc] = useState<Service | null>(null);
  const [svcLoaded, setSvcLoaded] = useState(false);
  const [checkSvcs, setCheckSvcs] = useState<Service[]>([]);
  useEffect(() => {
    if (!booking) return;
    let alive = true;
    if (__DEV__ && mock === "1") return;
    void getServiceCatalogue().then((all) => { if (alive) { setSvc(all.find((x) => x.id === booking.serviceId) ?? null); setSvcLoaded(true); const ids = [booking.serviceId, ...(job?.lines ?? []).map((l) => l.serviceId)]; setCheckSvcs(all.filter((x) => ids.includes(x.id))); } }).catch(() => { if (alive) setSvcLoaded(true); });
    return () => { alive = false; };
  }, [booking?.serviceId, (job?.lines ?? []).map((l) => l.serviceId).join("|")]);

  const quoteWorkOpen = !!job && ["PENDING_VEHICLE", "VEHICLE_RECEIVED", "STANDBY"].includes(job.status);
  const quoteExpired = !booking?.quoteExpiresAt || !Number.isFinite(Date.parse(booking.quoteExpiresAt)) || Date.now() >= Date.parse(booking.quoteExpiresAt);
  const [quoteBusy, setQuoteBusy] = useState(false);
  const [quoteAction,setQuoteAction]=useState<"approve"|"decline"|null>(null);
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [decideError, setDecideError] = useState<string | null>(null);
  async function handleDecide(approvalId: string, decision: "approved" | "rejected") {
    if (mockWriteBlocked()) return;
    if(decision==="approved"&&booking&&(booking.priceOnRequest||(booking as Booking & {requiresPriceApproval?:boolean}).requiresPriceApproval)&&booking.quoteStatus!=="approved"){setDecideError("Approve the original quote on this booking first. Your additional-work request will remain here.");return;}
    if (decidingId||actionLock.current||routeRef.current!==routeScope||!liveApprovalsRef.current.some(a=>a.id===approvalId&&a.status==='pending')) return;
    const scope=routeScope,gen=actionEpoch.current;const current=()=>routeRef.current===scope&&actionEpoch.current===gen;actionLock.current=true;
    setDecidingId(approvalId); setDecideError(null);
    try { await respondToApproval(approvalId, decision); }
    catch (err) { if(current())setDecideError(customerErrorCopy(err instanceof Error ? err.message : "", "Could not record your answer. Try again.")); }
    finally { if(current()){actionLock.current=false;setDecidingId(null);} }
  }
  async function handleApproveQuote(decline = false) {
    if (mockWriteBlocked()) return;
    if (!id||!booking||!ownerVerified||!quoteWorkOpen||quoteExpired||quoteBusy||livePaymentRef.current?.status==='completed'||liveBookingRef.current?.status==='CANCELLED'||liveBookingRef.current?.status==='EXPIRED'||liveBookingRef.current?.status==='COMPLETED'||routeRef.current!==routeScope||actionLock.current) return;
    const scope=routeScope,gen=actionEpoch.current;const current=()=>routeRef.current===scope&&actionEpoch.current===gen;actionLock.current=true;
    setQuoteAction(decline?"decline":"approve");setQuoteBusy(true);
    try {
      await (decline ? declineBookingQuote : approveBookingQuote)(booking.id,booking.totalAmount,booking.updatedAt);
      // The live booking listener, not a stale request closure, projects approval.
    } catch (err) {
      if(current())setActionError(customerErrorCopy(err instanceof Error ? err.message : "", "Could not approve the quote. Try again, or call the studio."));
    } finally {
      if(current()){actionLock.current=false;setQuoteBusy(false);setQuoteAction(null);}
    }
  }

  async function handlePayNow() {
    if (mockWriteBlocked()) return;
    if (job?.cashReconciliationId || awaitingLinkId || payingNow || authB.status !== "ready" || !booking||!ownerVerified||actionLock.current) return;
    const scope=routeScope,gen=actionEpoch.current;const current=()=>routeRef.current===scope&&actionEpoch.current===gen;actionLock.current=true;
    setPayingNow(true);
    setActionError(null);
    try {
      if (booking.payMode === "studio" && booking.status === "PENDING" && Boolean(booking.holdExpiresAt)) {
        const adv = await requestAdvancePayment(booking.id, booking.combinedPayment?.payNowPaise);
        if(!current())return;
        if (!adv.paymentUrl || adv.status === "manual_review") { setActionError("Your advance payment is being checked. Please try again later."); return; }
        const out = await payWithPaymentLink(adv.paymentId, adv.paymentUrl, {webSameTab:true});
        if(current()){if(out === "pending")setAwaitingLinkId(adv.paymentId);setActionError(out === "pending" ? EXISTING_PAYMENT_PENDING : bookingPayOutcomeMessage(out));}
        return;
      }
      const jobId = await getJobIdForBooking(booking.id, authB.claims.tenantId, booking.customerId);
      if(!current())return;
      if (!jobId) throw new Error("no job");
      const pay = await initiatePayment(jobId, "razorpay_payment_link");
      if(!current())return;
      const out = pay.paymentId ? await payOnline({ paymentId: pay.paymentId, paymentUrl: pay.paymentUrl, name: "AutoDeck Studio", description: "Booking" }) : "failed";
      if(current())setActionError(bookingPayOutcomeMessage(out));
    } catch {
      if(current())setActionError("We could not open the payment. Please retry, or call the studio.");
    } finally {
      if(current()){actionLock.current=false;setPayingNow(false);}
    }
  }

  async function handleCancelConfirmed() {
    if (mockWriteBlocked()) return;
    if (!booking || !id||actionLock.current||job&&!['PENDING_VEHICLE','STANDBY','VEHICLE_RECEIVED'].includes(job.status)) return;
    const scope=routeScope,gen=actionEpoch.current;const current=()=>routeRef.current===scope&&actionEpoch.current===gen;actionLock.current=true;
    setCancelling(true);
    setActionError(null);
    try {
      await cancelBooking(id, "Cancelled by customer");
      if(!current())return;
      setBooking((prev) => (prev ? { ...prev, status: "CANCELLED" } : prev));
      setConfirmingCancel(false);
    } catch (err) {
      if(current())setActionError(cancellationErrorMessage(err));
    } finally {
      if(current()){actionLock.current=false;setCancelling(false);}
    }
  }

  const visitKey=authB.status==="ready"?visitOwner(authB.claims.tenantId,listOwnerKey(authB)?.key):null;
  const peek=isMock?null:peekVisit(visitKey,id,bookingFromJob);
  useEffect(()=>{if(isMock||!visitKey||resolvedRoute!==id)return;rememberVisits(visitKey,{bookings:booking&&!walkIn?[booking]:[],jobs:job?[job]:[]});},[visitKey,resolvedRoute,id,booking,job,walkIn,isMock]);
  const originBack = returnTo === "home" ? () => router.navigate("/(tabs)") : returnTo === "notifications" ? () => router.replace("/(tabs)/notifications") : undefined;
  // Track loads fast: while the live reads catch up, show the stage from the copy Home or Bookings left on the phone.
  const waitingLive=loading||(!isMock&&resolvedRoute!==id&&!feedError);
  const waitingStage=!waitingLive&&!feedError&&!jobRead&&!job&&!!peek?.job;
  if (waitingLive||waitingStage) return peek ? <QuickTrack booking={booking??peek.booking} job={peek.job} onBack={originBack} /> : <Loading label="Opening your booking" />;
  if(feedError) return <Screen onBack={originBack}><Notice title="Can't load your booking" body={feedError} action={<Button icon="refresh" label="Retry" onPress={()=>setRetryTick(n=>n+1)}/>} />{authB.status==="ready"&&listOwnerKey(authB)?<SavedCopyPanel owner={`${authB.claims.tenantId}:${authB.user.uid}:${listOwnerKey(authB)?.key}`} only={id}/>:null}</Screen>;
  if (!booking) return <Screen onBack={originBack}><Notice title="Booking not found" body="It may have been removed, or the link is stale." /></Screen>;

  const missed = isBookingMissed(booking);
  const neverTimed = noTimeYet(booking);
  // Work we order a product for: no time, no bay and no code until the product is here and a time is picked.
  const ordered = orderWords(booking);
  // The car did not come and the booking is kept until they pick a new time.
  const waits = needsNewTime(booking, minuteNow) && (!job || job.status === "PENDING_VEHICLE");
  const bookingClosed=["CANCELLED","EXPIRED","COMPLETED"].includes(booking.status);
  const showLiveVisit=!bookingClosed||!!job?.visitId&&!["CANCELLED","EXPIRED"].includes(booking.status);
  const unconfirmedPreArrival=booking.status==="PENDING"&&job?.status==="PENDING_VEHICLE";
  const combinedReturn=(booking as Booking&{combinedReturn?:{stopped?:true;status:string;feePaise:number;refundPaise:number;entries:{method:string;returnPaise:number;returnedPaise:number}[]}}).combinedReturn;
  const owedNotice = combinedReturn||(booking as Booking & {visitServiceReturnId?:string}).visitServiceReturnId?null:manualRefundNotice(booking);
  const autoCancelled = booking.status === "CANCELLED" && booking.cancellationReason?.startsWith("Auto-cancelled:");
  const cancel = cancelState(booking, Date.now(), svc?.category);
  const cancelLifecycleOpen=!job||['PENDING_VEHICLE','STANDBY','VEHICLE_RECEIVED'].includes(job.status);
  const canCancel=cancel.canCancel&&cancelLifecycleOpen;
  const paidAlready = !membershipCoveredLabel(booking) && (booking.paymentStatus === "paid" || booking.paymentStatus === "partial");
  const freeCheck = Boolean(booking.checkOf) && booking.totalAmount === 0;
  const giftCovered = Boolean(booking.giftId) && booking.priceBreakdown.total === 0;
  const noPaymentDue=booking.totalAmount===0&&booking.priceBreakdown.total===0;
  const displayNoPaymentDue=noPaymentDue&&(!job||job.totalAmount===0&&(!job.combinedSettlement||job.combinedSettlement.balanceDuePaise===0));
  const membershipPaymentCopy=membershipCoveredLabel(booking)&&displayNoPaymentDue?"Covered by your membership - nothing to pay":null;
  // The office let this car go home first. The amount stays here until it is paid.
  const wentHomeDue = job && isToCollect(job) && !job.cashReconciliationId ? jobDuePaise(job) : 0;
  const canPay = !job?.visitId&&!job?.cashReconciliationId&&!noPaymentDue&&!membershipCoveredLabel(booking) && !timePassed && (booking.paymentStatus === "unpaid" || Boolean(job?.combinedSettlement&&job.combinedSettlement.balanceDuePaise>0&&!job.offlineSettlement&&booking.paymentStatus==="partial")) && booking.status !== "CANCELLED" && booking.status !== "EXPIRED";
  // Just booked (placed=1 landing view): offering to reschedule seconds after
  // booking is noise, so the section stays hidden. Opened later from the
  // bookings list (no placed param) every rule below applies exactly as before.
  const showRescheduleSection = !orderWords(booking) && placed !== "1" && (!job||job.status==="PENDING_VEHICLE") && !walkIn && booking.status !== "CANCELLED" && booking.status !== "COMPLETED" && booking.status !== "EXPIRED";
  const rescheduleEligibility = getRescheduleEligibility(booking, svc?.category);
  const changed = approvals.filter((a) => a.status === "approved").map((a) => ({ id: a.id, name: a.serviceName, paise: a.priceImpact }));
  // Until every change has loaded, the sum is shown as one line.
  const priceChanges = !job?.additionalWorkDelta ? [] : changed.reduce((n, c) => n + c.paise, 0) === job.additionalWorkDelta ? changed : [{ id: "sum", name: job.additionalWorkDelta > 0 ? "Extra work you agreed to" : "Lower price", paise: job.additionalWorkDelta }];
  const hasPendingApproval = approvals.some((a) => a.status === "pending");

  const scheduledAt = new Date(booking.scheduledAt);
  // Plain, factual timing against the planned slot. No ETA beyond the planned end.
  const vt = job && booking.status !== "CANCELLED" && booking.status !== "EXPIRED" ? visitTiming({ ...job, quoteStatus: booking.quoteStatus }, minuteNow) : null;
  const displayDate = scheduledAt.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", ...(scheduledAt.getFullYear() === new Date(minuteNow).getFullYear() ? {} : { year: "numeric" }) });
  const clock = (at: Date) => at.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true });
  const displayTime = clock(scheduledAt);

  const readyAt=job?.status==='READY_FOR_DELIVERY'?recordedReadyAt(job.statusHistory,minuteNow):null;
  const stay = job?.stay ?? booking.stay ?? null;
  // For a car that stays, the scene names the day it goes home. The hours left in the bay are ours.
  const timingLine = vt && !(stay && ["running", "drying", "overrun"].includes(vt.phase)) ? customerTimingLine(vt) : "";
  const ready = waits || ordered ? null : expectedReady({ ...booking, stay });
  // The calendar entry is the drop-off for a car that stays, never two days of blocked time.
  const calendarVisit = stay ? { ...booking, estimatedEndDate: booking.scheduledDate, estimatedEndTime: booking.scheduledTime } : booking;
  const isMultiDay = ready ? ready.date !== booking.scheduledDate : false;
  const displayEndDate = new Date(`${ready?.date ?? booking.scheduledDate}T12:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
  const readyClock = ready?.time ? clockTime(ready.time) : null;

  // While the car is at the studio the page opens like the design's Live visit: car, where it is now, and when it should be ready.
  const liveStage = !ordered && job && showLiveVisit && !unconfirmedPreArrival && !bookingClosed ? (sharedProgress ? { headline: sharedProgress.headline } : dryingStage(jobStage(job.status, vt?.phase === "due" || vt?.phase === "not_arrived", booking.quoteStatus), job)) : null;
  // Car ready: the visit's own stage cards stay below; the top becomes the design's dark "is ready" card.
  const ready_ = job?.status === "READY_FOR_DELIVERY" && !job.visitId && !bookingClosed ? readyHero({ model: car?.model ?? booking.vehicleSnapshot?.model, readyAt, now: minuteNow }) : null;
  const carLine = [car ? `${car.make} ${car.model}` : (vehicleSnapshotLabel(booking.vehicleSnapshot) || "Your car"), car?.registrationNumber].filter(Boolean).join(", ");
  const leftToPay = job ? job.totalAmount - (job.combinedSettlement?.advanceCapturedPaise ?? 0) - (job.offlineSettlement?.appliedPaise ?? 0) : 0;
  // Price-on-request work is not on the menu the customer reads; the booking itself still knows its name.
  const workName = svc?.name ?? booking.lines?.[0]?.name;
  const mustPay = resumeAllowed && !ordered && booking.status === "PENDING" && !!payment;
  const look = carLook(car ?? booking.vehicleSnapshot), cut = carCut(car ?? (booking.vehicleSnapshot ? { ...booking.vehicleSnapshot, photoUrl: null } : null));
  const showCode = !bookingClosed && !mustPay && !booking.droppedOffAt && !missed && !waits && !ordered && (!job || job.status === "PENDING_VEHICLE");
  const hasFacts = (booking.durationMinutes > 0 && !bookingClosed) || job?.status === "STANDBY" || (job?.status === "READY_FOR_DELIVERY" && !job.visitId) || !!booking.notes?.trim()
    || (!job?.visitId&&!bookingClosed&&!unconfirmedPreArrival&&showsPlannedEnd(vt?.phase) && !!ready);
  // Any payment on record, or one we could not read, always keeps the bill part and its "do not pay again" words on the page.
  // While the price waits for an answer its own card shows the lines and the total; the bill comes after the yes.
  const quoteOpen = booking.quoteStatus === "quoted" && !bookingClosed && booking.paymentStatus === "unpaid" && !payment && paymentRead !== "error";
  const justNow = unveiled === booking.id;
  const showOff = { label: "Show it off", icon: "share" as const, onPress: () => setShowing(true) };
  const reachedNow = sharedProgress?.status ?? job?.status ?? "";
  const liveMinutes = job && !job.visitId && !stay ? minutesLeft(job.estimatedEndAt, minuteNow) : null;
  // The next one is a tap away: the same service and car, opened on the day it is likely due.
  const washing = svc?.category === "washing" || (svc?.category as string | undefined) === "detailing";
  const doneOn = booking.status === "COMPLETED" ? job?.sealedAt ?? booking.scheduledAt : null;
  const nextDay = washing ? nextVisitDay(doneOn ? [doneOn] : [], !!booking.membershipWashUsed, minuteNow) : null;
  const bookNext = () => { if (mockWriteBlocked()) return; router.push({ pathname: "/(tabs)/book/[serviceId]", params: { serviceId: booking.serviceId, vehicleId: booking.vehicleId, ...(nextDay ? { day: nextDay } : {}) } }); };
  const again = { label: "Book again", onPress: bookNext };
  const words: Pick<Parameters<typeof VisitScene>[0], "picture" | "title" | "sub" | "main" | "other" | "big" | "step" | "reached" | "cover"> =
    // The cover stays the same picture after it came off here, so the car is never drawn twice.
    ready_ && (justNow || !wasUnveiled(booking.id)) ? { picture: "covered", cover: <CoverPull look={look} cut={cut} handle={cover} onOff={() => { rememberUnveiled(booking.id); setUnveiled(booking.id); }} />,
      ...(justNow ? { title: "There it is", sub: ready_.line, main: showOff } : { title: cut ? "Turn up the light" : "Pull the cover", sub: ready_.title, main: { label: cut ? "Light it up" : "Pull it for me", onPress: () => cover.current?.pull() } }) }
    : ready_ ? { picture: "lit", title: "There it is", sub: ready_.line, main: showOff }
    : liveStage && reachedNow !== "PENDING_VEHICLE" && booking.quoteStatus === "quoted" && !job?.visitId ? { picture: "live", title: "Your price is ready", sub: "We start only after your yes.", step: jobStage(reachedNow)?.index ?? 0, reached: lightReached(reachedNow) }
    : liveStage && reachedNow !== "PENDING_VEHICLE" ? { picture: "live", title: liveMinutes ? `${liveMinutes} min to go` : liveStage.headline, big: !!liveMinutes, sub: liveMinutes ? liveStage.headline : stay && (jobStage(reachedNow)?.index ?? 0) < 3 ? `Goes home ${dayWords(stay.until, todayIST())}` : svc?.name ?? null, step: jobStage(reachedNow)?.index ?? 0, reached: lightReached(reachedNow), main: { label: "Message us", icon: "chat", onPress: () => router.navigate("/(tabs)/messages") } }
    : booking.status === "COMPLETED" ? { picture: "lit", title: "All done", sub: displayDate, main: again, other: showOff }
    : bookingClosed ? { picture: "none", title: booking.status === "EXPIRED" ? "This one ran out" : "Cancelled", sub: neverTimed ? (booking.order ? "This was an order" : "Free check") : `${displayDate}, ${displayTime}`, main: again }
    : ordered ? { picture: "booked", title: ordered.title, sub: ordered.sub, ...(ordered.canPick ? { main: { label: "Pick a time", onPress: () => openReschedule() } } : resumeAllowed && booking.combinedPayment ? { main: { label: `Pay ${rupees(booking.combinedPayment.payNowPaise)}`, onPress: () => void resumePayment() } } : booking.status === "CONFIRMED" ? { main: { label: "Message us", onPress: () => router.navigate("/(tabs)/messages") } } : {}) }
    // The time is only held for a few minutes, so paying is the one thing to do here.
    : mustPay ? { picture: "booked", title: PAY_TO_KEEP, sub: booking.holdExpiresAt ? `Held till ${clock(new Date(booking.holdExpiresAt))}` : `${displayDate}, ${displayTime}`, main: { label: `Pay ${rupees(payment!.amount)}`, onPress: () => void resumePayment() } }
    : booking.status === "PENDING" ? { picture: "booked", title: "Not confirmed yet", sub: `${displayDate}, ${displayTime}` }
    : waits ? { picture: "booked", title: booking.checkOf ? "Pick a time" : "Pick a new time", sub: booking.checkOf ? "Your free check" : booking.movedByUs ? "We could not take your car that day" : `Your booking is kept until ${pickBy(booking)}`, main: booking.visitId ? { label: "Message us", onPress: () => router.navigate("/(tabs)/messages") } : { label: "Pick a time", onPress: () => openReschedule() } }
    : booking.droppedOffAt ? { picture: "booked", ...withUsWords(booking, todayIST()) }
    : timePassed && !missed ? { picture: "booked", title: "Come in any time today", sub: `Booked for ${displayTime}` }
    : { picture: "booked", title: missed ? "You missed this one" : `See you ${dayWords(booking.scheduledDate, todayIST())}`, sub: missed ? displayTime : `Bring it in at ${displayTime}` };

  const openReschedule = () => { if (mockWriteBlocked()) return; router.push({ pathname: "/(tabs)/bookings/reschedule", params: { bookingId: booking.id } }); };
  const closesAt = new Date(bookingMissedAt(booking.scheduledAt)).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", hour12: true });
  const balanceOnline = canPay&&!ordered&&!job?.cashReconciliationId&&booking.combinedPayment?.choice==="advance20"&&booking.paymentStatus==="partial"&&paymentIsCurrent&&(!payment||payment.status==="failed"||payment.status==="cancelled");
  const payBalance = <Button label={`Pay balance ${rupees(job?.combinedSettlement?.balanceDuePaise??0)}`} busy={payingNow} disabled={payingNow} onPress={()=>void handlePayNow()}/>;
  // The rest of a part-paid visit, when it came in online and not at the counter.
  const paidOnlineLater = job?.paymentStatus === "paid" && !job.offlineSettlement && !job.visitId && job.combinedSettlement?.advanceCapturedPaise && !job.combinedSettlement.balanceDuePaise ? job.totalAmount - job.combinedSettlement.advanceCapturedPaise : 0;
  return (
    <Screen
      onBack={originBack}
      scene={({ bar, gutter }) => <VisitScene testID="booking-identity-header" gutter={gutter} bar={bar} look={look} cut={cut} {...words} done={placed === "1" && words.picture === "booked" && booking.status === "CONFIRMED"} />}
    >
      {/* A price waiting for a yes comes before everything else on the page. */}
      {(booking.priceOnRequest === true||(booking as Booking & {requiresPriceApproval?:boolean}).requiresPriceApproval===true) && booking.quoteStatus === "quoted" && !["CANCELLED","COMPLETED","EXPIRED"].includes(booking.status) ? (
        <GarageQuoteCard
          title={booking.sentQuote ? "Garage quote" : "Studio quote"}
          carLine={[carLine, booking.sentQuote && Number.isFinite(Date.parse(booking.sentQuote.sentAt)) ? `quote sent ${new Date(booking.sentQuote.sentAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}` : null].filter(Boolean).join(", ")}
          quote={booking.sentQuote ?? null}
          totalPaise={booking.totalAmount}
          taxPaise={booking.priceBreakdown?.tax ?? 0}
          validity={booking.quoteExpiresAt && Number.isFinite(Date.parse(booking.quoteExpiresAt)) ? `Valid until ${new Date(booking.quoteExpiresAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}` : "Ask the office to reissue this quote with a validity date."}
          blockedReason={!quoteWorkOpen ? "This job needs an office review before the quote can be answered." : quoteExpired ? "This quote expired or needs a validity date. Ask the office for a new quote. No work is approved." : null}
          canAnswer={ownerVerified && quoteWorkOpen && !quoteExpired && payment?.status !== "completed"}
          busy={quoteBusy ? (quoteAction === "decline" ? "decline" : "approve") : null}
          onApprove={() => void handleApproveQuote()}
          onDecline={() => void handleApproveQuote(true)}
          onAskChange={() => router.navigate("/(tabs)/messages")}
        />
      ) : null}
      {showCode ? <CheckInCode id={booking.id} /> : null}
      {job && !job.visitId && authB.status === "ready" ? <ClubToday tenantId={authB.claims.tenantId} customerId={authB.customerDocId} jobs={[job]} /> : null}
      {job?.status === "READY_FOR_DELIVERY" && !job.visitId && nextDay && svc?.active ? <Panel testID="next-visit"><PanelRow object="bookings" title={`Next ${svc.category === "washing" ? "wash" : "visit"}`} sub={`Around ${formatDateShort(`${nextDay}T06:30:00Z`)}`} word="Book" onPress={bookNext} /></Panel> : null}
      <Panel testID="booking-identity">
        <PanelRow object="bookings" title={workName ?? "Service visit"} sub={neverTimed ? "No time picked yet" : waits ? `Was ${displayDate}` : `${displayDate}, ${displayTime}`} word={liveStage ? null : ordered ? ordered.word : missed ? "Missed" : waits ? "Needs a new time" : booking.status === "PENDING" && (booking.payMode === "online" || Boolean(booking.holdExpiresAt)) ? "Pending payment" : BOOKING_STATUS_LABELS[booking.status] ?? booking.status} tone={missed ? "danger" : undefined} />
        <PanelRow object="garage" title={carLine} sub={`Booking ${bookingCode(booking.id)}`} />
      </Panel>
      {timePassed && isBookingLateToday(booking) ? <Notice title="Running late?" body={`Come in before ${closesAt}, or pick a later time today. After that ${keptForNewTime(booking) ? "your booking waits for a new time" : "the booking ends"}.`} action={rescheduleEligibility.eligible && !job?.visitId ? <Button label="Later today" kind="primary" onPress={openReschedule} /> : undefined} /> : null}
      <OrderSteps booking={booking} />
      {booking.order ? <NextVisit ids={next} vehicleId={booking.vehicleId} /> : null}
      {!isMock && !walkIn && svcLoaded ? <EveningBefore booking={booking} category={svc?.category} today={todayIST()} /> : null}
      {waits && !ordered && visitPaid(booking) ? <Notice title="What you paid is safe" body={booking.movedByUs ? "It stays with this booking. If no other day suits you, cancel and get everything back." : `Pick a new time by ${pickBy(booking)}, it is free. After that the booking ends: the cancellation charge applies and the rest comes back to you.`} /> : null}
      <Facts title={job?.visitId ? sharedProgress?.headline ?? (sharedVisit?.error ? "Visit unavailable" : "Checking visit…") : timingLine && !timePassed && !waits && !ordered && vt?.phase !== "ready" && !liveMinutes && !quoteOpen ? timingLine : null} rows={hasFacts ? [
        job?.status === "STANDBY" && { label: "Slot", value: "Waiting for a free bay" },
        !ordered && !bookingClosed && (stay || booking.durationMinutes > 0) && { label: stay ? "Stays with us" : "Takes", value: stay ? `${stay.days} days` : formatServiceTime(booking.durationMinutes) },
        !job?.visitId && !bookingClosed && !unconfirmedPreArrival && showsPlannedEnd(vt?.phase) && (job?.status === "STANDBY" || !!ready) && { label: job?.status === "READY_FOR_DELIVERY" ? "Planned finish" : readyRowTitle(vt?.phase, !!stay), value: job?.status === "STANDBY" ? "Set once a bay is free" : [displayEndDate, readyClock].filter(Boolean).join(", ") },
        job?.status === "READY_FOR_DELIVERY" && !job.visitId && { label: "Ready since", value: readyAt ? new Date(readyAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : "Ask the studio" },
        booking.notes !== null && booking.notes.trim() !== "" && { label: "Your note", value: booking.notes },
      ] : []} />
      {already === "1" ? <Pane pad="gap"><Row title="Already requested" detail={<T role="caption" tone="secondary">{booking.quoteStatus === "quoted" ? "You asked for this quote already. The price is ready below." : booking.quoteStatus === "approved" ? "You asked for this quote already and approved the price." : "You asked for this quote already. The studio is working on the price."}</T>} last /></Pane> : null}
      {placed === "1" && booking.status === "PENDING" && booking.payMode !== "online" && !booking.holdExpiresAt ? (
        <Notice
          title="Request sent"
          facts={[{"label": "Slot", "text": "The studio has your request and will confirm your slot."}, {"label": "Status", "text": "Updates here."}, {"label": "Payment", "text": "Nothing is charged now."}]}
        />
      ) : null}

      {placed === "1" && !bookingClosed && !mustPay && shouldAskPush(pushPermission(), pushAsked) && pushResult === null ? (
        <Notice
          title="Get live updates"
          body="Get updates at each step: slot confirmed, work started, car ready. Turn off any time."
          action={
            <View style={{ gap: space.breath }}>
              <Button label="Turn on updates" busy={pushBusy} onPress={() => { setPushBusy(true); void enablePush().then((r) => setPushResult(r === "on" ? "on" : "denied")).catch(() => setPushResult("denied")).finally(() => { setPushBusy(false); try { store?.setItem(PUSH_ASKED_KEY, "1"); } catch { /* private mode */ } setPushAsked(true); }); }} />
              <Button label="Not now" kind="quiet" onPress={() => { try { store?.setItem(PUSH_ASKED_KEY, "1"); } catch { /* private mode */ } setPushAsked(true); }} />
            </View>
          }
        />
      ) : null}
      {pushResult === "on" ? <Notice title="Updates are on" body="You will get a message when the studio confirms and when your car is ready." /> : null}

      {!walkIn && !ordered && !waits && !booking.droppedOffAt && booking.status === "CONFIRMED" && !timePassed ? (
        <Button
          kind="quiet"
          label={calAdded ? "Added to calendar" : "Add to calendar"}
          disabled={calAdded}
          onPress={() => {
            if (calAdded) return;
            try { store?.setItem(calKey, "1"); } catch { /* private mode */ }
            setCalAdded(true);
            const name = workName ?? "AutoDeck visit";
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const doc = (globalThis as any).document;
            if (Platform.OS === "web" && doc && /iPhone|iPad|Macintosh/.test((globalThis as any).navigator?.userAgent ?? "")) {
              const url = (globalThis as any).URL.createObjectURL(new (globalThis as any).Blob([icsFor(calendarVisit, name)], { type: "text/calendar" }));
              const a = doc.createElement("a");
              a.href = url;
              a.download = "autodeck-booking.ics";
              doc.body.appendChild(a);
              a.click();
              a.remove();
              return;
            }
            void Linking.openURL(googleCalendarUrl(calendarVisit, name));
          }}
        />
      ) : null}

      {wentHomeDue ? (
        <Pane pad="inset">
          <Kicker>Still to pay</Kicker>
          <Row title={rupees(wentHomeDue)} detail={job?.visitId ? "For this service. Pay at the studio." : balanceOnline ? "Pay here, or at the studio." : "Pay at the studio. The team records your payment."} last />
          {balanceOnline ? <View style={{ marginTop: space.line }}>{payBalance}</View> : null}
        </Pane>
      ) : null}

      {booking.status==='COMPLETED'?<VisitFeedback key={routeScope} reply={reviewReply} stars={stars} note={note} rated={rated} busy={rateBusy} error={rateError} onStars={n=>{reviewEdits.current++;setStars(n);setRated(false)}} onNote={n=>{reviewEdits.current++;setNote(n)}} onSend={()=>void handleRate()}/>:null}

      {isMultiDay&&!ordered&&!stay&&!bookingClosed&&!unconfirmedPreArrival ? (
        <Notice title="Multi-day service" body={`Your car stays at the studio from ${displayDate} through ${displayEndDate}.`} />
      ) : null}

      {ordered || mustPay ? null : unconfirmedPreArrival ? <Notice title="Please wait before you drive over" body="We tell you as soon as this booking is confirmed." /> : job && showLiveVisit && jobStage(job.status) ? (
        <LiveJobCard onSee={(a) => router.push(`/(tabs)/approvals/${a}`)} progress={sharedProgress??undefined} visit={job.visitId&&!sharedProgress?<Pane pad="inset"><T role="heading">{sharedVisit?.error?"Visit unavailable":"Checking visit…"}</T></Pane>:undefined} status={sharedProgress?.status??job.status} slotStarted={vt?.phase === "due" || vt?.phase === "not_arrived"} approvals={approvals.filter((a) => a.status === "pending")} busyId={decidingId} error={decideError} onDecide={(approvalId, d) => void handleDecide(approvalId, d)} />
      ) : job && showLiveVisit && ["STANDBY","CANCELLED"].includes(job.status) ? (
        <Pane pad="inset">
          <View style={{ gap: space.breath }}>
            
            {job.status === "STANDBY" ? <><T role="heading">Arrived, waiting for a bay</T><T role="body" tone="tertiary">We cannot promise a start time. This page changes when your car goes in.</T></> : <T role="heading">Cancelled</T>}
          </View>
        </Pane>
      ) : null}

      {job && !["CANCELLED","EXPIRED"].includes(booking.status) ? <VisitPhotos job={job} /> : null}
      {given.length ? <Section name={given.length === 1 ? "Your warranty card" : "Your warranty cards"} testID="visit-warranty">{eWarrantyCards({ warranties: given.map((w) => ({ ...w, category: checkSvcs.find((x) => x.id === w.serviceId)?.category ?? "" })), declared: [] }).map((c) => <EWarrantyCard key={c.key} card={c} car={[car ? `${car.make} ${car.model}`.trim() : "", formatPlate(car?.registrationNumber ?? "")].filter(Boolean).join(", ")} />)}</Section> : null}
      {job?.status === "READY_FOR_DELIVERY" || booking.status === "COMPLETED" ? <AfterVisit services={checkSvcs} doneAt={readyAt ?? job?.sealedAt ?? null} now={minuteNow} /> : null}
      {liveStage || booking.status === "COMPLETED" ? <NeedAnything {...(words.main?.icon==="chat"?{}:{onWrite:()=>router.navigate("/(tabs)/messages")})} onHelp={()=>router.navigate("/(tabs)/help")} problemBy={booking.status==="COMPLETED"?tellUsBy(job?.sealedAt,minuteNow):null} onProblem={()=>router.push(problemHref(`${svc?.name ?? "Service visit"}, ${displayDate}, ${bookingCode(booking.id)}`))} /> : null}

      {job?.status==='READY_FOR_DELIVERY'&&!job.visitId&&!bookingClosed?<Button label="Confirm collection with studio" kind="quiet" onPress={()=>router.navigate('/(tabs)/studio')}/>:null}
      {/* The live card already walks the stages; the timestamped strip is the record once the visit is closed. */}
      {job && (!showLiveVisit||!!job.visitId) && !["CANCELLED","EXPIRED"].includes(booking.status) && jobStage(job.status) && job.status !== "PENDING_VEHICLE" ? job.visitId&&!sharedProgress?null:<JobTimeline status={sharedProgress?.status??job.status} history={sharedProgress?.history??job.statusHistory??[]} finalLabel={sharedProgress?.finalLabel} /> : null}
      {job && !job.visitId && ["IN_PROGRESS","QUALITY_CHECK","READY_FOR_DELIVERY"].includes(job.status) && !["CANCELLED","EXPIRED"].includes(booking.status) ? <FinalChecksPane services={checkSvcs} ticks={job.finalChecks} /> : null}

      {inspection?.status === "finalized" && job ? (
        <Pane pad="inset">
          <Row
            title="Inspection report"
            detail="Ready to view"
            onPress={() => router.push({ pathname: "/(tabs)/bookings/inspection", params: { jobId: job.id } })}
            last
          />
        </Pane>
      ) : null}

      {approvals
        .filter((a) => a.status === "pending" && !(job && jobStage(job.status)))
        .map((a) => (
          <Notice
            key={a.id}
            title="Approval needed"
            body={`${a.serviceName} (+${rupees(a.priceImpact)})`}
            action={<Button label="Review" onPress={() => router.push(`/(tabs)/approvals/${a.id}`)} />}
          />
        ))}

      <VisitCharges view={sharedVisit?.data} funding={visitFunding}/>
      <View style={{ gap: space.line }}>
        <SectionTitle>{job?.visitId?"This service price":"Price"}</SectionTitle>
        {booking.inspectionQuoteId && booking.status === "CANCELLED" ? (
          <Pane pad="gap"><Row title="Inspection done" detail={<T role="caption" tone="secondary">No charge for the inspection. Your quote stays in Quotes, where you can say yes and book a time.</T>} last /><Button kind="quiet" label="Open Quotes" onPress={() => router.navigate("/(tabs)/quotes")} /></Pane>
        ) : null}
        {booking.inspectionQuoteId && !["CANCELLED","COMPLETED","EXPIRED"].includes(booking.status) ? (
          <Pane pad="gap"><Row title="Free inspection" detail={<T role="caption" tone="secondary">We check your car and send the price to Quotes. Say yes there to book a time for the work.</T>} last /><Button kind="quiet" label="Open Quotes" onPress={() => router.navigate("/(tabs)/quotes")} /></Pane>
        ) : null}
        {!booking.inspectionQuoteId && (booking.priceOnRequest === true||(booking as Booking & {requiresPriceApproval?:boolean}).requiresPriceApproval===true) && booking.quoteStatus === "requested" && !["CANCELLED","COMPLETED","EXPIRED"].includes(booking.status) ? (
          <Pane pad="gap"><Row title="Quote requested" detail={<T role="caption" tone="secondary">The studio will set the price for your car. You approve it before any work starts.</T>} last /></Pane>
        ) : null}
        {booking.quoteStatus === "declined" ? <Pane pad="gap"><T role="body">No problem. We won't do this work. Collect your car any time the studio is open.</T><T role="caption" tone="secondary">Changed your mind? Ask the office for a new quote.</T><Button kind="quiet" label="Message the office" onPress={() => router.navigate("/(tabs)/messages")} /></Pane> : null}
        {(booking.priceOnRequest === true||(booking as Booking & {requiresPriceApproval?:boolean}).requiresPriceApproval===true) && (booking.quoteStatus === "requested" || quoteOpen) ? null : (
        <Pane pad="gap">
          <Row title={workName ?? "Service"} trailing={<T role="data">{rupees(booking.priceBreakdown.basePrice)}</T>} />
          {booking.priceBreakdown.scopeAdjustment > 0 ? (
            <Row title="Vehicle size adjustment" trailing={<T role="data">+{rupees(booking.priceBreakdown.scopeAdjustment)}</T>} />
          ) : null}
          {booking.priceBreakdown.addOns.map((addOn) => (
            <Row key={addOn.id} title={addOn.name} trailing={<T role="data">{rupees(addOn.price)}</T>} />
          ))}
          {booking.priceBreakdown.membershipDiscount !== null && booking.priceBreakdown.membershipDiscount > 0 ? (
            <Row title={booking.membershipWashUsed ? "Wash from your plan" : "Membership discount"} trailing={<T role="data" tone="premium">-{rupees(booking.priceBreakdown.membershipDiscount)}</T>} />
          ) : null}
          {(booking.priceBreakdown.pickupFee??0)>0?<Row title="Pickup" trailing={<T role="data">{rupees(booking.priceBreakdown.pickupFee??0)}</T>}/>:null}
          {(booking.priceBreakdown.dropFee??0)>0?<Row title="Drop-off" trailing={<T role="data">{rupees(booking.priceBreakdown.dropFee??0)}</T>}/>:null}
          {booking.priceBreakdown.roundOffPaise ? <Row title="Round off" trailing={<T role="data">{rupees(booking.priceBreakdown.roundOffPaise)}</T>} /> : null}
          {booking.priceBreakdown.tax > 0 ? <Row title={booking.priceBreakdown.taxDescription} trailing={<T role="data">{rupees(booking.priceBreakdown.tax)}</T>} /> : null}
          {priceChanges.map((c) => <Row key={c.id} title={c.name} trailing={<T role="data">{c.paise < 0 ? "-" : "+"}{rupees(Math.abs(c.paise))}</T>} />)}
          <Row title={<T role="heading">Total</T>} trailing={<T role="heading">{rupees(job && job.additionalWorkDelta !== 0 ? job.totalAmount : booking.priceBreakdown.total)}</T>} />
          <Row detailTone="secondary" title="Payment" detail={groupedPaymentLabel??(timePassed&&booking.paymentStatus==="unpaid"&&payment?.status!=="completed"&&!displayNoPaymentDue?"Pay at the studio when you come":null)??(wentHomeDue&&!payment?"Still to pay":null)??(job?.cashReconciliationId&&job.paymentStatus!=="paid"?"Cash receipt under review - do not pay again":membershipPaymentCopy ?? (noPaymentDue&&!displayNoPaymentDue?"Additional charges may be due - check with the studio":displayNoPaymentDue?freeCheck?"Free check, nothing to pay":giftCovered?"Included with your gift - no payment needed":"No payment needed":job?.offlineSettlement && job.paymentStatus==="partial" ? "Part payment recorded - balance due" : payment?.status==='completed'&&job?.paymentStatus!=='paid'&&!(payment as Payment & {invoiceReviewNeeded?:boolean}).invoiceReviewNeeded?'Payment records syncing - do not pay again':booking.serviceRemovals?.length&&booking.paymentStatus==="paid"&&payment?.status==="partially_refunded"?"Paid":booking.paymentStatus==="partial"&&!payment&&paymentIsCurrent?"Part paid":customerPaymentLabel(payment,paymentIsCurrent||isMock?'ready':paymentOwnerCurrent&&paymentScope===currentPaymentScope?paymentRead:'loading')))} last />
          {balanceOnline&&!wentHomeDue?<View style={{marginTop:space.line}}>{payBalance}</View>:null}
          {resumeAllowed&&!ordered&&!mustPay?<View style={{gap:space.line,marginTop:space.line}}><Button label="Continue online payment" busy={payingNow} disabled={payingNow} onPress={()=>void resumePayment()}/></View>:null}
          {job?.combinedSettlement&&(job.combinedSettlement.advanceCapturedPaise>0||job.combinedSettlement.balanceDuePaise>0)?<View><Row title={booking.order?"Paid":"Paid when booking"} detail={rupees(job.combinedSettlement.advanceCapturedPaise)}/>{job.offlineSettlement||booking.status==="CANCELLED"||job.combinedSettlement.balanceDuePaise<=0?null:<Row title={booking.order?"Before you take the car":"Still to pay"} detail={rupees(job.combinedSettlement.balanceDuePaise)}/>}{paidOnlineLater>0?<Row title="Paid in the app" detail={rupees(paidOnlineLater)}/>:null}</View>:null}
          {/* A joined visit has its own bill above, with what is paid and what is left. */}
          {job?.offlineSettlement&&!job.visitId ? <View><Row title="Paid at the studio" detail={rupees(job.offlineSettlement.appliedPaise)}/>{booking.status!=="CANCELLED"&&leftToPay>0?<Row title="Still to pay" detail={rupees(leftToPay)}/>:null}{job.offlineSettlement.officeReturnDuePaise>0?<Row title="To come back to you" detail={rupees(job.offlineSettlement.officeReturnDuePaise)}/>:null}</View>:null}
          {paymentIsCurrent && (payment?.invoiceId || job?.invoiceId || booking.invoiceId) && job ? (
            <View style={{ marginTop: space.line }}>
              <Button label="Bill" kind="quiet" onPress={() => router.push(invoiceHref((payment?.invoiceId || job.invoiceId || booking.invoiceId) as string))} />
            </View>
          ) : null}
          {canPay && !wentHomeDue && paymentIsCurrent && !payment && booking.paymentStatus !== "partial" ? booking.combinedPayment?<View>
            <Row title="Selected payment" detail={booking.combinedPayment.choice==="advance20"?booking.order?`${rulesOf(booking).orderPercent}% now, the rest before you take the car`:"20% now, balance later":"Full amount online"}/>
            <Row title="Pay now" detail={rupees(booking.combinedPayment.payNowPaise)}/>
          </View>:<View><Row title="How to pay" detail={giftCovered?"Your gift covers this wash.":"At the studio"} last/></View> : null}
        </Pane>
        )}
      </View>

      <TakenOff booking={booking} />
      {owedNotice ? <Pane pad="gap"><Kicker>{owedNotice.title}</Kicker><Row title="Your refund" detail={rupees((booking as Booking & {manualRefundDuePaise:number}).manualRefundDuePaise)}/><Row title="Not given back yet" detail="Collect it at the studio" last/></Pane> : null}

      {!noPaymentDue&&!timePassed && !awaitingLinkId && paymentIsCurrent && (!payment || payment.status === "failed" || payment.status === "cancelled") && booking.status === "PENDING" && (booking.payMode === "online" || Boolean(booking.holdExpiresAt)) && !walkIn ? (
        <Pane><Kicker>{booking.order ? "Pay half to order" : "Confirm your booking"}</Kicker>
          {booking.holdExpiresAt?<Row title={booking.order ? "Pay before" : "Slot held until"} detail={new Date(booking.holdExpiresAt).toLocaleTimeString("en-IN",{timeZone:"Asia/Kolkata",hour:"2-digit",minute:"2-digit",hour12:false})}/>:null}
          <Row title={booking.order ? "We order it" : "Booking confirmation"} detail="After verified payment." last/>
          <Button label="Pay now" busy={payingNow} disabled={payingNow} onPress={() => void handlePayNow()}/>
        </Pane>
      ) : null}
      {booking.status === "EXPIRED" ? <Pane><Kicker>{booking.order ? "Not ordered" : "Slot released"}</Kicker><Row title={booking.order ? "Order" : "Booking"} detail={booking.order ? "The payment was not completed, so nothing was ordered." : "Expired. This slot is no longer held."}/><Row title="Next step" detail={paymentRead!=="ready"||payment?.status==="pending"||awaitingLinkId?"Payment is not confirmed yet. Check payment status with the studio before booking or paying again.":"You can book again."} last/></Pane> : null}
      {combinedReturn?<Pane pad="gap"><Kicker>Your refund</Kicker><Row title="Refund" detail={rupees(combinedReturn.refundPaise)}/>{combinedReturn.feePaise>0?<Row title={combinedReturn.stopped?"For the work done and product used":"Cancellation charge"} detail={rupees(combinedReturn.feePaise)}/>:null}{combinedReturn.refundPaise>0?<><Row title="Status" detail={combinedReturn.status==="awaiting_admin"?"Waiting for studio approval":combinedReturn.status==="returned"?"Refund recorded":"Approved, being sent"}/><Row title="Method" detail={combinedReturn.entries.some(e=>e.method==="cash"&&e.returnPaise>0)?(combinedReturn.entries.some(e=>e.method!=="cash"&&e.returnPaise>0)?"Online part to the way you paid; cash part at the studio":"Cash, at the studio"):"Back to the way you paid"}/>{combinedReturn.status!=="returned"?<Row title="Timing" detail={`Started within ${REFUND_START_WORKING_DAYS} working days of approval`}/>:null}{combinedReturn.entries.some(e=>e.method==="cash"&&e.returnedPaise<e.returnPaise)?<Row title="Cash return" detail="Still owed. Collect it at the studio."/>:null}</>:null}<Row title="Questions" detail="Call or WhatsApp the studio" last/></Pane>:null}
      {!combinedReturn&&!(booking as Booking&{visitServiceReturnId?:string}).visitServiceReturnId&&(booking.refundStatus === "reserved" || booking.refundStatus === "requested") ? <Notice title="Refund requested" facts={[{"label": "Request", "text": "Your refund request is recorded."}, {"label": "Timing", "text": `Started within ${REFUND_START_WORKING_DAYS} working days of approval.`}, {"label": "Status", "text": "This page shows its status as it changes."}]} /> : null}
      {!combinedReturn&&!(booking as Booking&{visitServiceReturnId?:string}).visitServiceReturnId&&booking.refundStatus === "initiated" ? <Notice title="Refund recorded" facts={[{"label": "Record", "text": "The studio has recorded your refund."}, {"label": "Paid online?", "text": "When it reaches you depends on your bank or payment provider."}]} /> : null}
      {!combinedReturn&&!(booking as Booking&{visitServiceReturnId?:string}).visitServiceReturnId&&booking.refundStatus === "processed" ? <Notice title="Refund processed by Razorpay" facts={[{"label": "Provider status", "text": "Razorpay reports your refund as processed."}, {"label": "Arrival", "text": "When it reaches you depends on your bank or payment provider."}]} /> : null}
      {actionError === EXISTING_PAYMENT_PENDING && booking.status!=="EXPIRED" && (!paymentIsCurrent||!payment||payment.status==='pending'||payment.status==='processing') ? <Pane>
        <Kicker>Payment check</Kicker>
        <Row title="Status" detail="Payment is not confirmed yet." />
        <Row title="Do not pay again" detail="Check this booking first." />
      </Pane> : actionError === EXISTING_PAYMENT_OPEN_FAILED ? <Pane>
        <Kicker>Payment link</Kicker>
        <Row title="Could not open" detail="The existing payment link." />
        <Row title="Do not pay again" detail="Contact the studio for help." />
      </Pane> : actionError && actionError !== EXISTING_PAYMENT_PENDING ? <Notice title="We could not finish that" body={actionError} /> : null}
      {pickup === "failed" ? <Notice title="Pickup request not sent" facts={[{"label": "Booking", "text": "Your booking stands."}, {"label": "Transport", "text": "The pickup or drop-off request could not be sent - please call the studio to arrange it."}]} /> : null}

      {showRescheduleSection ? (
        (() => {
          const entry = rescheduleEntry(booking, svcLoaded ? svc?.category ?? null : undefined);
          if (entry.mode === "loading") {
            return null; // catalogue still loading - do not flash the wrong path
          }
          if (entry.mode === "new-time") return null; // it is the main button of the page
          if (entry.mode === "today") return timePassed ? null : <Button label="Later today" kind="quiet" onPress={openReschedule} />;
          if (entry.mode === "none") {
            return <T role="caption" tone="secondary">{booking.status === "PENDING" ? "You can change the time once this is confirmed." : entry.reason}</T>;
          }
          return (
          <View style={{ gap: space.breath }}>
            {hasPendingApproval ? (
              <T role="caption" tone="secondary">You have a pending approval on this job - rescheduling won't affect it.</T>
            ) : null}
            <Button
              label="Reschedule"
              kind="quiet"
              onPress={openReschedule}
            />
          </View>
        );
        })()
      ) : null}

      {!isMock && !walkIn && !ordered ? <PickupCard transportScope={authB.status==="ready"?JSON.stringify([authB.user.uid,authB.claims.role,authB.claims.tenantId,authB.claims.studioId]):null} bookingId={booking.id} combinedPayment={Boolean(booking.combinedPayment)} /> : null}

      {autoCancelled ? (
        <Notice title="This booking ended" facts={[{ label: "Why", text: "The car did not come by closing time that day." }, ...(visitPaid(booking) && !combinedReturn ? [{ label: "Payment", text: "The studio is working out your refund." }] : []), { label: "Next", text: "Book again any time." }]} />
      ) : null}

      {!isMock && !walkIn && !confirmingCancel && !booking.droppedOffAt ? (
        <TakeServiceOff booking={booking} job={job} onMove={rescheduleEligibility.eligible ? openReschedule : undefined} onAsk={() => router.navigate("/(tabs)/messages")} onBook={(serviceId) => router.push({ pathname: "/(tabs)/book/[serviceId]", params: { serviceId } })} onDone={() => setRetryTick((n) => n + 1)} />
      ) : null}
      {canCancel ? (
        confirmingCancel ? (
          <CancelBooking cancel={cancel} order={!!ordered} covered={membershipCoveredLabel(booking) ? "Your Club wash is not charged in money." : giftCovered ? "Your gift stays yours." : null} busy={cancelling}
            onCancel={() => void handleCancelConfirmed()} onKeep={() => setConfirmingCancel(false)}
            onMove={rescheduleEligibility.eligible && (!job || job.status === "PENDING_VEHICLE") ? openReschedule : undefined} />
        ) : (
          !isMock ? <Button label={ordered ? "Cancel order" : "Cancel booking"} kind="danger" onPress={() => setConfirmingCancel(true)} /> : null
        )
      ) : null}
      <ShowOff visible={showing} look={look} cut={cut} name={car ? `${car.make} ${car.model}` : vehicleSnapshotLabel(booking.vehicleSnapshot) || "My car"} onClose={() => setShowing(false)} />
    </Screen>
  );
}
