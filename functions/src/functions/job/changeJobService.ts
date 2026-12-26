// Studio/admin change the main service on one job before any work, payment or
// invoice exists (owner request, Dec 2026). Same people and same direct path as
// a price edit (owner decision, 5 Dec 2026: no manager role, no per-job admin
// approval). Every change is audit-logged, alerts the office, and notifies the
// customer of the new service and total. Only this job (and its booking)
// changes: the catalogue, the price sheet, invoices, payments and every other
// job are never touched. The office is the only route once a quote was agreed,
// money was taken, a gift or membership is attached, or the job is in a visit.
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import type { ServiceJob, ApprovalRequest, Service, StudioConfig } from "@autodeck/core";
import { carStay, hasReleasedBay, isReservationBackedPending, jobHoldsBay, stayDays } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { extractUser, assertRole, assertTenant } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { changeJobServiceSchema } from "../../schemas/job.js";
import { planServiceChange } from "../../lib/job-service-change.js";
import { buildOccupiedInterval, hasConflict, type OccupiedInterval } from "../../lib/availability.js";
import { computeScheduleEnd, utcToLocalDate, utcToLocalTime } from "../../lib/schedule.js";
import { activeReservationsForBays } from "../../lib/bay-reservations.js";
import { readBayTypeLocks, writeBayTypeLocks, runCapacityTransaction } from "../../lib/bay-type-lock.js";
import { Shelf, mayUseProduct } from "../../lib/product-stock.js";
import { TURNOVER_BUFFER_MINUTES } from "@autodeck/core";
import { shouldEnforceAppCheck } from "../../lib/environment.js";

const fail = (m: string): never => { throw new HttpsError("failed-precondition", m); };
const set = (o: Record<string, unknown> | undefined, ...keys: string[]) => keys.some((k) => o?.[k] !== undefined && o[k] !== null && o[k] !== false);

const OPEN_STATUSES = ["PENDING_VEHICLE", "STANDBY", "VEHICLE_RECEIVED"];
const BAY_STATUSES = ["PENDING_VEHICLE", "VEHICLE_RECEIVED", "IN_PROGRESS", "QUALITY_CHECK", "READY_FOR_DELIVERY"];
const WORK_STARTED = "Work has started on this job. Cancel it and create a new job instead.";
const QUOTE_AGREED = "This booking has a customer-approved quote. Ask the office to review before changing the service.";
const OFFICE_CHARGES = "This job has a gift, membership, advance or transport charge. Ask the office to review before changing the service.";
const MONEY_TAKEN = "A payment already exists for this job. The service can only change before payment.";
const INVOICED = "This job already has an invoice. The service can only change before that.";

export const changeJobService = onCall({ region: "asia-south1", invoker: "public", enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "studio", "admin");
  const data = validate(changeJobServiceSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "job.assignBay");

  const db = getFirestore();
  const jobRef = db.collection(COLLECTIONS.jobs()).doc(data.jobId);
  const serviceRef = db.collection(COLLECTIONS.services()).doc(data.serviceId);
  return runCapacityTransaction(db, async (tx) => {
    // Authoritative re-read: every guard below runs on what is stored now, inside the transaction.
    const [snap, serviceSnap] = await Promise.all([tx.get(jobRef), tx.get(serviceRef)]);
    if (!snap.exists) throw new HttpsError("not-found", "Job not found.");
    const job = { ...(snap.data() as ServiceJob), id: snap.id };
    const j = job as unknown as Record<string, unknown>;
    assertTenant(user, job.tenantId);
    if (user.claims.role === "studio" && user.claims.studioId !== job.studioId) throw new HttpsError("permission-denied", "Job belongs to a different studio.");

    const bookingRef = job.bookingId ? db.collection(COLLECTIONS.bookings()).doc(job.bookingId) : null;
    const [oldServiceSnap, bookingSnap, approvalsSnap, paysJob, paysBooking, receipts, invoices, workSnap, configSnap] = await Promise.all([
      tx.get(db.collection(COLLECTIONS.services()).doc(job.serviceId)),
      bookingRef ? tx.get(bookingRef) : Promise.resolve(null),
      tx.get(db.collection(COLLECTIONS.approvals()).where("jobId", "==", job.id).limit(101)),
      tx.get(db.collection(COLLECTIONS.payments()).where("jobId", "==", job.id).limit(21)),
      job.bookingId ? tx.get(db.collection(COLLECTIONS.payments()).where("bookingId", "==", job.bookingId).limit(21)) : Promise.resolve(null),
      tx.get(db.collection(COLLECTIONS.offlineReceipts()).where("jobId", "==", job.id).limit(1)),
      tx.get(db.collection(COLLECTIONS.invoices()).where("jobId", "==", job.id).limit(1)),
      tx.get(db.collection(COLLECTIONS.jobPerformedWork()).doc(job.id)),
      tx.get(db.collection(COLLECTIONS.studioConfig()).doc(job.studioId)),
    ]);
    const alongside = await Promise.all((job.lines ?? []).slice(1).map((l) => tx.get(db.collection(COLLECTIONS.services()).doc(l.serviceId))));
    const booking = bookingSnap?.data() as Record<string, unknown> | undefined;

    // Guards, in this order, with these words.
    if (job.updatedAt !== data.expectedUpdatedAt) fail("Job changed. Reload it before changing the service.");
    if (data.serviceId === job.serviceId) fail("That is already this job's service.");
    if (!OPEN_STATUSES.includes(job.status)) fail(WORK_STARTED);
    if (workSnap.exists || [job.finalChecks, job.workSteps, job.fitted].some((x) => x && Object.keys(x).length > 0)) fail(WORK_STARTED);

    const service = serviceSnap.exists ? ({ ...(serviceSnap.data() as Service), id: serviceSnap.id }) : null;
    if (!service || service.tenantId !== job.tenantId || !service.active || service.catalogueEntryKind === "enquiry" || service.priceOnRequest === true || service.customerMenu?.bookingMode) fail("That service cannot be put on a job. Choose a current catalogue service with a fixed price.");

    if (bookingRef) {
      if (!booking || booking["tenantId"] !== job.tenantId || booking["customerId"] !== job.customerId) fail("Booking could not be verified.");
      if (["CANCELLED", "EXPIRED", "COMPLETED"].includes(String(booking!["status"]))) fail("This booking is closed. Ask the office to review before changing the service.");
    }
    const quoteStatus = booking?.["quoteStatus"];
    const staffPriced = booking?.["staffPricedQuote"] !== undefined && booking?.["staffPricedQuote"] !== null;
    if (quoteStatus === "quoted" || (quoteStatus === "approved" && !staffPriced)) fail(QUOTE_AGREED);
    if (set(booking, "requiresPriceApproval", "consultQuoteApproval")) fail(QUOTE_AGREED);
    // A quote-priced booking (garage inspection, consult quote) carries its own quote record; swapping its
    // service here would leave that record pointing at the old work. v1 leaves those to the office.
    if (set(booking, "priceOnRequest", "inspectionQuoteId", "quoteJourneyId")) fail("This job is priced by quote. Ask the office to review before changing the service.");

    if (set(j, "giftId", "membershipWashUsed", "transportSnapshot", "combinedPayment", "combinedSettlement", "settlementKind", "visitCancellationChargeId", "advancePaymentId")) fail(OFFICE_CHARGES);
    if (set(booking, "giftId", "membershipId", "membershipDiscountApplied", "membershipWashUsed", "transportSnapshot", "advancePaymentId", "combinedPayment", "settlementKind", "visitCancellationChargeId")) fail(OFFICE_CHARGES);

    const pb = job.priceBreakdown;
    if ((pb.membershipDiscount ?? 0) !== 0 || pb.membershipDiscountPercent !== null) fail("Membership discounts are not editable here.");

    if (job.paymentStatus !== "unpaid") fail(MONEY_TAKEN);
    if (booking && booking["paymentStatus"] !== undefined && booking["paymentStatus"] !== "unpaid") fail(MONEY_TAKEN);
    if ([...paysJob.docs, ...(paysBooking?.docs ?? [])].some((d) => !["failed", "cancelled"].includes(String(d.data()["status"])))) fail(MONEY_TAKEN);
    if (!receipts.empty || set(j, "offlineSettlement", "cashReconciliationId")) fail(MONEY_TAKEN);

    if (set(j, "invoiceId", "visitInvoiceId") || set(booking, "invoiceId") || !invoices.empty) fail(INVOICED);

    const approvals = approvalsSnap.docs.map((d) => ({ ...(d.data() as ApprovalRequest), id: d.id }));
    if (approvals.some((a) => a.status === "pending")) fail("Resolve pending additional work first.");
    if (approvals.filter((a) => a.status === "approved").reduce((s, a) => s + a.priceImpact, 0) !== job.additionalWorkDelta) fail("Approved additions do not reconcile. Office review needed.");

    if (set(j, "visitId") || set(booking, "visitId")) fail("This job is part of a visit. The office changes it from the visit, not from the job.");
    if ((job.bayReservationIds?.length ?? 0) > 0 || (Array.isArray(booking?.["bayReservationIds"]) && (booking!["bayReservationIds"] as unknown[]).length > 0)) fail("This booking holds a bay for each stage. Ask the office to rebook it instead.");

    if (booking) {
      const bpb = booking["priceBreakdown"] as { total?: number } | undefined;
      if (bpb?.total !== job.priceBreakdown.total || booking["totalAmount"] !== job.priceBreakdown.total) fail("Booking and job price differ. Office review needed.");
    }

    let plan;
    try { plan = planServiceChange(job, service!, data.pricePaise !== undefined ? { pricePaise: data.pricePaise } : {}); }
    catch (e) { throw new HttpsError("failed-precondition", e instanceof Error ? e.message : "Service change not allowed."); }

    // Schedule: same multi-day-aware end as at creation, from the job's own start.
    const config = configSnap.data() as StudioConfig | undefined;
    if (!config || config.tenantId !== job.tenantId) fail("Studio could not be verified.");
    const start = new Date(job.scheduledAt);
    const newEnd = computeScheduleEnd(start, plan.estimatedDurationMinutes, config!.operatingHours, config!.holidays, config!.timezone);
    const newEndIso = newEnd.toISOString();

    // Bay: the car must stay in a bay that fits the new work, and the longer window must not run into anyone booked after it.
    let bayLockRef: FirebaseFirestore.DocumentReference | null = null;
    let typeLocks: FirebaseFirestore.DocumentReference[] | null = null;
    if (job.bayId) {
      const bay = config!.bays.find((b) => b.id === job.bayId);
      if (!bay) fail("This job's bay is no longer in the studio. Move the car to a bay first.");
      if (bay!.bayType !== service!.requiredBayType) fail(`Bay type '${bay!.bayType}' is not compatible with service requiring '${service!.requiredBayType}'. Move the car to a matching bay first.`);
      typeLocks = await readBayTypeLocks(tx, db, job.tenantId, job.studioId, [bay!.bayType]);
      bayLockRef = db.collection(COLLECTIONS.bayLocks()).doc(`${job.tenantId}__${job.studioId}__${job.bayId}`);
      await tx.get(bayLockRef);
      const oldEnd = new Date(job.estimatedEndAt);
      if (newEnd.getTime() > oldEnd.getTime()) {
        const now = Date.now();
        const others = await tx.get(db.collection(COLLECTIONS.jobs()).where("studioId", "==", job.studioId).where("bayId", "==", job.bayId).where("status", "in", BAY_STATUSES));
        const occupied: Array<OccupiedInterval & { label: string }> = [];
        for (const d of others.docs) {
          if (d.id === job.id) continue;
          const o = { ...(d.data() as ServiceJob), id: d.id };
          if (hasReleasedBay(o)) continue;
          if (o.status === "PENDING_VEHICLE" && (!jobHoldsBay(o, now) || isReservationBackedPending(o))) continue;
          occupied.push({ ...buildOccupiedInterval(o.scheduledAt, o.estimatedEndAt), label: `job ${o.id.slice(0, 8)}` });
        }
        for (const i of (await activeReservationsForBays((q) => tx.get(q), db, job.studioId, [job.bayId], job.bookingId ?? undefined)).get(job.bayId) ?? []) occupied.push({ ...i, label: "a booked stage" });
        // Only the added time can create a new clash: from the old blocked end to the new one.
        const addedFrom = new Date(oldEnd.getTime() + TURNOVER_BUFFER_MINUTES * 60000);
        const clash = occupied.find((o) => hasConflict(addedFrom, newEnd, [o]));
        if (clash) {
          const tz = config!.timezone;
          const at = (d: Date) => `${utcToLocalDate(d, tz)} ${utcToLocalTime(d, tz)}`;
          fail(`The new service runs to ${at(newEnd)}, into ${clash.label} on this bay (${at(clash.startAt)} to ${at(clash.endAt)}). Move the car or that booking first.`);
        }
      }
    }

    // The old product goes back on the shelf and one of the new is kept.
    const shelf = await Shelf.read(tx, db, job.tenantId, [job.serviceId, ...(mayUseProduct(service!) ? [service!.id] : [])]);
    const kept = (job.shelf ?? []).filter((id) => id !== job.serviceId);
    if (job.shelf?.includes(job.serviceId)) shelf.release(job.serviceId);
    if (mayUseProduct(service!) && shelf.counted(service!.id)) { shelf.hold(service!.id); kept.push(service!.id); }
    const keeps = kept.length || job.shelf?.length ? { shelf: kept } : {};

    const nowIso = new Date().toISOString();
    shelf.write(tx, nowIso);
    const endDate = utcToLocalDate(newEnd, config!.timezone);
    // The new work decides how long the car stays; what was booked alongside still counts.
    const stay = carStay(stayDays([service!, ...alongside.flatMap((s) => (s.exists ? [s.data() as Service] : []))]), job.scheduledDate, endDate, config!);
    tx.update(jobRef, {
      ...keeps,
      serviceId: plan.serviceId,
      lines: plan.lines,
      estimatedDurationMinutes: plan.estimatedDurationMinutes,
      estimatedEndAt: newEndIso,
      estimatedEndDate: endDate,
      stay,
      priceBreakdown: plan.priceBreakdown,
      totalAmount: plan.totalAmount,
      updatedAt: nowIso,
    });
    if (bookingRef && booking) {
      tx.update(bookingRef, {
        ...keeps,
        serviceId: plan.serviceId,
        lines: plan.lines,
        priceBreakdown: plan.priceBreakdown,
        totalAmount: plan.priceBreakdown.total,
        durationMinutes: plan.estimatedDurationMinutes,
        estimatedEndAt: newEndIso,
        estimatedEndDate: endDate,
        stay,
        estimatedEndTime: utcToLocalTime(newEnd, config!.timezone),
        updatedAt: nowIso,
      });
    }
    if (bayLockRef) tx.set(bayLockRef, { lastAssignedAt: nowIso });
    if (typeLocks) writeBayTypeLocks(tx, typeLocks, nowIso);
    const oldName = job.lines?.[0]?.name ?? (oldServiceSnap.data() as Service | undefined)?.name ?? "Previous service";
    plan.changes[0]!.from = oldName;
    writeAuditLog(tx, {
      action: "job.service_changed",
      entityType: "ServiceJob",
      entityId: job.id,
      user,
      studioId: job.studioId,
      before: { serviceId: job.serviceId, serviceName: oldName, totalAmount: job.totalAmount },
      after: { serviceId: plan.serviceId, serviceName: plan.mainLine.name, totalAmount: plan.totalAmount },
      metadata: { reason: data.reason, changes: plan.changes, priceSource: data.pricePaise !== undefined ? "typed" : "catalogue" },
    });
    return { jobId: job.id, serviceId: plan.serviceId, totalAmount: plan.totalAmount };
  }, { maxAttempts: 5 });
});
