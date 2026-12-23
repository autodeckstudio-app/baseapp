"use client";
import { addMissed, todayMissedNote } from "../../../lib/today-missed";
import { readableErrorMessage } from "@autodeck/ui/readable-error";
import { membershipDay } from "@autodeck/core";

import { owedFromBookings, refundsOwedTotalText } from "../../../lib/refund-owed-copy";
import { BOOKINGS_LIST_LIMIT } from "../../../lib/bookings-service";
import { useEffect, useMemo, useState } from "react";
import { useToCollect } from "../../../lib/to-collect";
import { useStaffAlerts } from "../../../components/StaffAlertsNotice";
import { useRouter } from "next/navigation";
import { useAdminAuth } from "../../../lib/auth-context";
import { listenToBookings } from "../../../lib/bookings-service";
import { BoundedJobsNotice } from "../../../components/BoundedJobsNotice";
import { listenToJobs } from "../../../lib/jobs-service";
import { listenToPayments } from "../../../lib/payments-service";
import { listenToPendingApprovals, listenToExpiringMemberships, listenToTodayAttendance, listenToLowStock, listenToPendingPapers } from "../../../lib/dashboard-service";
import { studioToday } from "../../../lib/format";
import { DashboardView } from "../../../experience/DashboardView";
import { FIRST_STUDIO_ID, jobStatusLabel, vehicleSnapshotLabel } from "@autodeck/core";
import { listenToGaragePrices, getExpectedVisits } from "../../../lib/office-queues";
import { loadInbox } from "../../../lib/messages-service";
import { listenToOfficeRequests } from "../../../lib/office-request-service";
import { getOfficeQueue, type OfficeQueue } from "../../../lib/office-queue-service";
import { getStudioConfig } from "../../../lib/studio-service";
import { bayLabel } from "../../../lib/bay-label";
import type { Booking, ServiceJob, Payment, ApprovalRequest, Membership } from "@autodeck/core";

const WINDOW_SHORT: Record<string, string> = { morning: "10 to 1", afternoon: "1 to 5", evening: "5 to 8" };
const ON_FLOOR = ["VEHICLE_RECEIVED", "IN_PROGRESS", "QUALITY_CHECK", "READY_FOR_DELIVERY"];

export default function DashboardPage() {
  const { claims } = useAdminAuth();
  const router = useRouter();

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
  const [queues, setQueues] = useState({ garagePrices: 0, staffRequests: 0, comingIn: 0 });
  const [unreadMessages, setUnreadMessages] = useState(0);
  // Customer and staff requests waiting on the office. Refreshed every minute and when the tab comes back.
  const [officeQueue, setOfficeQueue] = useState<Partial<OfficeQueue>>({});
  useEffect(() => {
    if (!claims) return undefined;
    const load = () => void getOfficeQueue().then((q) => { setOfficeQueue(q); setMissed((m) => m.filter((x) => x !== "Customer requests")); }, miss("Customer requests"));
    load();
    const timer = window.setInterval(load, 60_000);
    const onShow = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", onShow);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", onShow); };
  }, [claims]);
  useEffect(() => { if (!claims) return; void loadInbox().then((i) => setUnreadMessages(i.filter((m) => !m.officeReadAt).length)).catch(() => { setUnreadMessages(0); miss("Messages")(); }); }, [claims]);
  const [bays, setBays] = useState<{ id: string; name: string; bayType?: string; active?: boolean }[]>([]);
  const [comingInRows, setComingInRows] = useState<{ car: string; work: string; window: string }[]>([]);

  useEffect(() => {
    if (!claims) return undefined;
    const unsubs = [
      listenToBookings(claims.tenantId, data => {setBookings(data);setLoaded(l => ({...l, bookings: true}));}, err => setLoadError(err.message)),
      listenToJobs(claims.tenantId, data => {setJobs(data);setLoaded(l => ({...l, jobs: true}));}, err => setLoadError(err.message), setBoundedNote),
      listenToPayments(claims.tenantId, data => {setPayments(data);setLoaded(l => ({...l, payments: true}));}, err => setLoadError(err.message)),
      listenToPendingApprovals(claims.tenantId, data => {setPendingApprovals(data);setLoaded(l => ({...l, approvals: true}));}, err => setLoadError(err.message)),
      listenToExpiringMemberships(claims.tenantId, setExpiringMemberships, miss("Memberships")),
      listenToGaragePrices(claims.tenantId, (r) => setQueues((q) => ({ ...q, garagePrices: r.length })), miss("Garage prices")),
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
      const expected = r.requests.filter((x) => x.status === "expected");
      setQueues((q) => ({ ...q, comingIn: expected.length }));
      setComingInRows(expected.map((x) => ({ car: x.vehicleLabel, work: x.lines.map((l) => l.name).join(", ") || "Check-up", window: WINDOW_SHORT[x.window] ?? x.window })));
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
    const pendingPayments = payments.filter((p) => p.status === "pending" || p.status === "processing");
    const failedPayments = payments.filter((p) => p.status === "failed");
    const staleCutoff = Date.now() - 48 * 3600_000;
    const staleJobs = jobs.filter((j) => {
      if (!["VEHICLE_RECEIVED", "IN_PROGRESS", "QUALITY_CHECK"].includes(j.status)) return false;
      if (new Date(j.updatedAt).getTime() >= staleCutoff) return false;
      // A multi-day job (e.g. a PPF service) is expected to sit unchanged
      // for days while genuinely in progress - only flag it once it's run
      // past its own estimated completion date, not merely because 48h
      // passed without a status change.
      if (j.scheduledDate !== j.estimatedEndDate) return j.estimatedEndDate < today;
      return true;
    });
    const owed = owedFromBookings(bookings, bookings.length >= BOOKINGS_LIST_LIMIT);
    const soonExpiring = expiringMemberships.filter((m) => m.endDate && m.endDate <= membershipDay(Date.now() + 7 * 86400000));

    const floor = {
      arriving: jobs.filter((j) => j.status === "PENDING_VEHICLE" && j.scheduledDate === today).length,
      working: jobs.filter((j) => ["VEHICLE_RECEIVED", "IN_PROGRESS", "QUALITY_CHECK"].includes(j.status)).length,
      ready: jobs.filter((j) => j.status === "READY_FOR_DELIVERY").length,
      delivered: completedToday.length,
    };

    const answerCutoff = Date.now() - 2 * 3600_000;
    const open = (b: Booking) => !["CANCELLED", "COMPLETED", "EXPIRED"].includes(b.status);
    const awaitingAnswer = bookings.filter((b) => open(b) && b.quoteStatus === "quoted" && Date.parse(b.updatedAt) < answerCutoff).length;
    const toCollect = bookings.filter((b) => open(b) && b.quoteStatus === "declined").length;
    const floorNow = jobs.filter((j) => j.bayId && ["VEHICLE_RECEIVED", "IN_PROGRESS", "QUALITY_CHECK", "READY_FOR_DELIVERY"].includes(j.status))
      .map((j) => ({ bay: bayLabel(j.bayId, bays) ?? "Bay", car: vehicleSnapshotLabel(j.vehicleSnapshot) || (j.lines?.[0]?.name ?? "Car"), status: jobStatusLabel(j.status) ?? "" }))
      .sort((a, b) => a.bay.localeCompare(b.bay));

    const takenToday = payments.filter((p) => p.status === "completed" && studioToday(new Date(p.createdAt)) === today);
    const takenSplit = {
      upi: takenToday.filter((p) => p.method === "upi_manual" || p.method === "razorpay_payment_link").reduce((s, p) => s + p.amount, 0),
      cash: takenToday.filter((p) => p.method === "cash").reduce((s, p) => s + p.amount, 0),
      other: takenToday.filter((p) => p.method === "bank_transfer").reduce((s, p) => s + p.amount, 0),
    };
    const garageBay = new Set(bays.filter((b) => b.bayType === "general").map((b) => b.id));
    const working = jobs.filter((j) => ["VEHICLE_RECEIVED", "IN_PROGRESS", "QUALITY_CHECK"].includes(j.status));
    const carsIn = { garage: working.filter((j) => j.bayId && garageBay.has(j.bayId)).length, studio: working.filter((j) => !(j.bayId && garageBay.has(j.bayId))).length };
    const readyJob = jobs.filter((j) => j.status === "READY_FOR_DELIVERY").sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))[0];
    const readyNext = readyJob ? (vehicleSnapshotLabel(readyJob.vehicleSnapshot) || null) : null;
    const byBay = new Map(jobs.filter((j) => j.bayId && ON_FLOOR.includes(j.status)).map((j) => [j.bayId as string, j]));
    const bayGrid = bays.filter((b) => b.active !== false).map((b) => {
      const j = byBay.get(b.id);
      return { bay: b.name, car: j ? (vehicleSnapshotLabel(j.vehicleSnapshot) || (j.lines?.[0]?.name ?? "Car")) : null, status: j ? (jobStatusLabel(j.status) ?? "") : "", garage: b.bayType === "general" };
    });

    return {
      takenSplit, carsIn, readyNext, bayGrid,
      awaitingAnswer, toCollect, floorNow,
      floor,
      todaysBookingsCount: todaysBookings.length,
      completedTodayCount: completedToday.length,
      walkinsTodayCount: walkinsToday.length,
      revenueToday,
      owed,
      pendingPayments,
      failedPayments,
      staleJobs,
      soonExpiring,
    };
  }, [bookings, jobs, payments, expiringMemberships, today, bays]);

  if (loadError) return <div className="ax-panel" role="alert">Could not load today. {readableErrorMessage(loadError)} Refresh to try again.</div>;
  if (!Object.values(loaded).every(Boolean)) return <div className="ax-panel" role="status">Loading today's studio and payments...</div>;

  return (
    <>
    <BoundedJobsNotice note={boundedNote} />
    {todayMissedNote(missed) ? <div className="ax-panel" role="status" data-testid="today-missed" style={{ marginBottom: 12, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}><span>{todayMissedNote(missed)}</span><button type="button" className="ax-button" onClick={() => window.location.reload()}>Refresh</button></div> : null}
    <DashboardView
      today={today}
      now={new Date()}
      revenueToday={stats.revenueToday}
      refundsOwedText={refundsOwedTotalText(stats.owed.paise, stats.owed.count, stats.owed.truncated)}
      tiles={{ bookings: stats.todaysBookingsCount, delivered: stats.completedTodayCount, walkins: stats.walkinsTodayCount, staffPresent }}
      floor={stats.floor}
      floorNow={stats.floorNow}
      bayGrid={stats.bayGrid.length ? stats.bayGrid : undefined}
      takenSplit={stats.takenSplit}
      carsIn={stats.carsIn}
      readyNext={stats.readyNext}
      comingInRows={comingInRows}
      counts={{
        ...queues,
        awaitingAnswer: stats.awaitingAnswer,
        toCollect: stats.toCollect,
        failedPayments: stats.failedPayments.length,
        paymentsToReview: staffAlerts.length,
        unpaidDelivered: unpaidCars.list?.count ?? 0,
        toCollectPaise: unpaidCars.list?.totalPaise ?? 0,
        pendingApprovals: pendingApprovals.length,
        staleJobs: stats.staleJobs.length,
        pendingPayments: stats.pendingPayments.length,
        expiringMemberships: stats.soonExpiring.length,
        lowStock,
        pendingPapers,
        unreadMessages,
        queue: officeQueue,
      }}
      onOpen={(href) => router.push(href)}
    />
    </>
  );
}
