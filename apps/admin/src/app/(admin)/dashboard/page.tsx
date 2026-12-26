"use client";
import { addMissed, todayMissedNote } from "../../../lib/today-missed";
import { readableErrorMessage } from "@autodeck/ui/readable-error";
import { goesHomeOn, visitNotStarted, membershipDay } from "@autodeck/core";

import { owedFromBookings, refundsOwedShort } from "../../../lib/refund-owed-copy";
import { BOOKINGS_LIST_LIMIT } from "../../../lib/bookings-service";
import { useEffect, useMemo, useState } from "react";
import { useToCollect } from "../../../lib/to-collect";
import { alertsFor, useStaffAlerts } from "../../../components/StaffAlertsNotice";
import { useAdminAuth } from "../../../lib/auth-context";
import { listenToBookings } from "../../../lib/bookings-service";
import { BoundedJobsNotice } from "../../../components/BoundedJobsNotice";
import { listenToJobs } from "../../../lib/jobs-service";
import { listenToPayments } from "../../../lib/payments-service";
import { failedLately, needsConfirm } from "../../../lib/office-money";
import { listenToPendingApprovals, listenToExpiringMemberships, listenToTodayAttendance, listenToLowStock, listenToPendingPapers } from "../../../lib/dashboard-service";
import { visitCard } from "../../../lib/office-board";
import { formatPaise, studioToday } from "../../../lib/format";
import { DashboardView } from "../../../experience/DashboardView";
import { FIRST_STUDIO_ID } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { useRecords } from "../../../lib/use-labels";
import { listenToGaragePrices, getExpectedVisits } from "../../../lib/office-queues";
import { loadInbox } from "../../../lib/messages-service";
import { listenToOfficeRequests } from "../../../lib/office-request-service";
import { getOfficeQueue, QUEUE_NAMES, queueMissed, type OfficeQueue } from "../../../lib/office-queue-service";
import { getStudioConfig } from "../../../lib/studio-service";
import { arrivalsToday, carFromRecord, floorBays, isOnTodaysFloor, noCar, withCars, type StudioBay } from "../../../lib/office-today";
import { Note } from "../../../experience/office-kit";
import type { Booking, ServiceJob, Payment, ApprovalRequest, Membership, VisitRequestRead } from "@autodeck/core";


export default function DashboardPage() {
  const { claims } = useAdminAuth();

  const [loaded, setLoaded] = useState({bookings: false, jobs: false, payments: false, approvals: false});
  const staffAlerts = useStaffAlerts();
  const unpaidCars = useToCollect();
  const [loadError, setLoadError] = useState<string | null>(null);
  // Counts that could not load: named on screen instead of silently showing 0.
  const [missed, setMissed] = useState<string[]>([]);
  const miss = (name: string) => () => setMissed((m) => addMissed(m, name));
  useEffect(() => { if (unpaidCars.failed) miss("Money to collect")(); }, [unpaidCars.failed]);
  const [boundedNote, setBoundedNote] = useState<string | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [jobs, setJobs] = useState<ServiceJob[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [pendingApprovals, setPendingApprovals] = useState<ApprovalRequest[]>([]);
  const [expiringMemberships, setExpiringMemberships] = useState<Membership[]>([]);
  const [staffPresent, setStaffPresent] = useState(0);
  const [lowStock, setLowStock] = useState(0);
  const [pendingPapers, setPendingPapers] = useState(0);
  const [queues, setQueues] = useState({ garagePrices: 0, staffRequests: 0 });
  const [garageQuote, setGarageQuote] = useState<string | undefined>();
  const [unreadMessages, setUnreadMessages] = useState(0);
  // Customer and staff requests waiting on the office. Refreshed every minute and when the tab comes back.
  const [officeQueue, setOfficeQueue] = useState<Partial<OfficeQueue>>({});
  const loadQueue = () => void getOfficeQueue().then((q) => { setOfficeQueue(q); setMissed((m) => queueMissed(q).reduce(addMissed, m.filter((x) => !QUEUE_NAMES.includes(x)))); }, miss("Customer requests"));
  useEffect(() => {
    if (!claims) return undefined;
    loadQueue();
    const timer = window.setInterval(loadQueue, 60_000);
    const onShow = () => { if (document.visibilityState === "visible") loadQueue(); };
    document.addEventListener("visibilitychange", onShow);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", onShow); };
  }, [claims]);
  useEffect(() => { if (!claims) return; void loadInbox().then((i) => setUnreadMessages(i.filter((m) => !m.officeReadAt).length)).catch(() => { setUnreadMessages(0); miss("Messages")(); }); }, [claims]);
  const [bays, setBays] = useState<StudioBay[]>([]);
  const [visits, setVisits] = useState<VisitRequestRead[]>([]);
  const [notStarted, setNotStarted] = useState(0);
  // The time left on each car moves on by itself.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 60_000); return () => window.clearInterval(t); }, []);

  useEffect(() => {
    if (!claims) return undefined;
    const unsubs = [
      listenToBookings(claims.tenantId, data => {setBookings(data);setLoaded(l => ({...l, bookings: true}));}, err => setLoadError(err.message)),
      listenToJobs(claims.tenantId, data => {setJobs(data);setLoaded(l => ({...l, jobs: true}));}, err => setLoadError(err.message), setBoundedNote),
      listenToPayments(claims.tenantId, data => {setPayments(data);setLoaded(l => ({...l, payments: true}));}, err => setLoadError(err.message)),
      listenToPendingApprovals(claims.tenantId, data => {setPendingApprovals(data);setLoaded(l => ({...l, approvals: true}));}, err => setLoadError(err.message)),
      listenToExpiringMemberships(claims.tenantId, setExpiringMemberships, miss("Memberships")),
      listenToGaragePrices(claims.tenantId, (r) => { setQueues((q) => ({ ...q, garagePrices: r.length })); setGarageQuote(r[0] ? `${r[0].car}, ${formatPaise(r[0].subtotalPaise)}` : undefined); }, miss("Garage prices")),
      listenToOfficeRequests(claims.tenantId, (r) => setQueues((q) => ({ ...q, staffRequests: r.filter((x) => x.status === "pending").length })), miss("Staff requests")),
    ];
    const studioId = claims.studioId ?? FIRST_STUDIO_ID;
    // Documents, stock and attendance feed "Needs you". They were imported but never subscribed, so waiting
    // documents (an RC a customer added) and low stock never reached the office.
    unsubs.push(
      listenToPendingPapers(claims.tenantId, studioId, setPendingPapers, miss("Documents")),
      listenToLowStock(claims.tenantId, studioId, setLowStock, miss("Low stock")),
      listenToTodayAttendance(claims.tenantId, studioId, studioToday(), setStaffPresent, miss("Staff present")),
    );
    void getExpectedVisits(studioId).then((r) => {
      setVisits(r.requests.filter((x) => x.status === "expected"));
      setNotStarted(r.requests.filter(visitNotStarted).length);
    }, miss("Coming in"));
    void getStudioConfig(studioId).then((c) => setBays(c?.bays ?? []), miss("Bays"));
    return () => unsubs.forEach((u) => u());
  }, [claims]);

  const today = studioToday();

  const stats = useMemo(() => {
    const todaysBookings = bookings.filter((b) => b.scheduledDate === today);
    const todaysJobs = jobs.filter((j) => j.scheduledDate === today);
    const completedToday = todaysJobs.filter((j) => j.status === "DELIVERED");
    const walkinsToday = todaysJobs.filter((j) => j.isWalkIn);
    const revenueToday = payments
      // Studio-day, not UTC-day: a payment at 1 am IST belongs to today.
      .filter((p) => p.status === "completed" && studioToday(new Date(p.createdAt)) === today)
      .reduce((sum, p) => sum + p.amount, 0);
    const staleCutoff = Date.now() - 48 * 3600_000;
    const staleJobs = jobs.filter((j) => {
      if (!["VEHICLE_RECEIVED", "IN_PROGRESS", "QUALITY_CHECK"].includes(j.status)) return false;
      if (new Date(j.updatedAt).getTime() >= staleCutoff) return false;
      // A multi-day job (e.g. a PPF service) is expected to sit unchanged
      // for days while genuinely in progress - only flag it once it's run
      // past its own estimated completion date, not merely because 48h
      // passed without a status change.
      if (j.scheduledDate !== goesHomeOn(j)) return goesHomeOn(j) < today;
      return true;
    });
    const owed = owedFromBookings(bookings, bookings.length >= BOOKINGS_LIST_LIMIT);
    const soonExpiring = expiringMemberships.filter((m) => m.endDate && m.endDate <= membershipDay(Date.now() + 7 * 86400000));

    const answerCutoff = Date.now() - 2 * 3600_000;
    const open = (b: Booking) => !["CANCELLED", "COMPLETED", "EXPIRED"].includes(b.status);
    const awaitingAnswer = bookings.filter((b) => open(b) && b.quoteStatus === "quoted" && Date.parse(b.updatedAt) < answerCutoff).length;
    const toCollect = bookings.filter((b) => open(b) && b.quoteStatus === "declined").length;
    const takenToday = payments.filter((p) => p.status === "completed" && studioToday(new Date(p.createdAt)) === today);
    const takenSplit = {
      upi: takenToday.filter((p) => p.method === "upi_manual" || p.method === "razorpay_payment_link").reduce((s, p) => s + p.amount, 0),
      cash: takenToday.filter((p) => p.method === "cash").reduce((s, p) => s + p.amount, 0),
      other: takenToday.filter((p) => p.method === "bank_transfer").reduce((s, p) => s + p.amount, 0),
    };
    return {
      takenSplit, awaitingAnswer, toCollect,
      ready: jobs.filter((j) => j.status === "READY_FOR_DELIVERY").length,
      todaysBookingsCount: todaysBookings.length,
      completedTodayCount: completedToday.length,
      walkinsTodayCount: walkinsToday.length,
      revenueToday,
      owed,
      paymentsToConfirm: payments.filter(needsConfirm).length,
      failedPayments: failedLately(payments, Date.now()),
      staleJobs,
      soonExpiring,
    };
  }, [bookings, jobs, payments, expiringMemberships, today]);
  const floorJobs = useMemo(() => jobs.filter((j) => isOnTodaysFloor(j, today)), [jobs, today]);
  const carIds = useMemo(() => [...floorJobs, ...visits].map((x) => x.vehicleId), [floorJobs, visits]);
  const cars = useRecords(COLLECTIONS.vehicles(), carIds, carFromRecord, noCar);
  const seen = useMemo(() => withCars(floorJobs, cars), [floorJobs, cars]);
  const floor = useMemo(() => floorBays(seen, bays, Object.fromEntries(bookings.map((b) => [b.id, b.quoteStatus])), now), [seen, bays, bookings, now]);
  const arrivals = useMemo(() => [...arrivalsToday(seen, today, now), ...visits.map((v) => visitCard(v, cars[v.vehicleId])).map((c) => ({ key: c.key, car: c.car, look: c.look, work: c.work, when: c.note, href: "/jobs", late: false }))], [seen, visits, cars, today, now]);

  if (loadError) return <div role="alert"><Note title="Could not load today">{readableErrorMessage(loadError)} Refresh to try again.</Note></div>;
  if (!Object.values(loaded).every(Boolean)) return <div className="of-today" role="status" aria-label="Loading today"><section className="of-band of-band--wait"><header><h1>Today</h1></header></section></div>;

  return (
    <DashboardView
      onChanged={loadQueue}
      notice={<><BoundedJobsNotice note={boundedNote} />{todayMissedNote(missed) ? <div className="of-missed" role="status" data-testid="today-missed"><Note title="Some of this could not load">{todayMissedNote(missed)}</Note><button type="button" className="of-text" onClick={() => window.location.reload()}>Refresh</button></div> : null}</>}
      today={today}
      revenueToday={stats.revenueToday}
      takenSplit={stats.takenSplit}
      refundsOwedText={refundsOwedShort(stats.owed.paise, stats.owed.count, stats.owed.truncated)}
      tiles={{ bookings: stats.todaysBookingsCount, delivered: stats.completedTodayCount, walkins: stats.walkinsTodayCount, staffPresent }}
      ready={stats.ready}
      floor={floor}
      arrivals={arrivals}
      garageQuote={garageQuote}
      counts={{
        ...queues,
        notStarted,
        awaitingAnswer: stats.awaitingAnswer,
        toCollect: stats.toCollect,
        failedPayments: stats.failedPayments,
        paymentsToReview: alertsFor(staffAlerts, "money").length,
        profilesToCheck: alertsFor(staffAlerts, "people").filter((a) => a.kind !== "customer_no_gmail").length,
        unpaidDelivered: unpaidCars.list?.count ?? 0,
        toCollectPaise: unpaidCars.list?.totalPaise ?? 0,
        pendingApprovals: pendingApprovals.length,
        staleJobs: stats.staleJobs.length,
        paymentsToConfirm: stats.paymentsToConfirm,
        expiringMemberships: stats.soonExpiring.length,
        lowStock,
        pendingPapers,
        unreadMessages,
        queue: officeQueue,
      }}
    />
  );
}
