import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { QUOTE_HISTORY_LIMIT, carStay, customerServiceName, normalizeSegment, orderPayment, roundedCombinedBreakdown, rulesInForce, segmentLabel, serviceOnlineBookingIssue, stayDays } from "@autodeck/core";
import type { Booking, Customer, OrderItem, Payment, QuoteJourney, Service, ServiceJob, StudioConfig, Vehicle } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { acceptedQuoteBreakdown, acceptedServiceQuote } from "../../lib/accepted-service-quote.js";
import { addExtrasToBreakdown, extrasProblem, priceExtras, totalMinutes } from "../../lib/booking-lines.js";
import { freezeConsultQuoteApproval } from "../../lib/consult-approval-binding.js";
import { HOLD_MINUTES } from "../../lib/booking-hold.js";
import { requireCustomerDocId } from "../../lib/customer-identity.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { calculatePrice, taxFor } from "../../lib/pricing.js";
import { Shelf, mayUseProduct } from "../../lib/product-stock.js";
import { computeScheduleEnd, utcToLocalDate, utcToLocalTime } from "../../lib/schedule.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { assertRole, assertStudio, extractUser } from "../../middleware/auth.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { validate } from "../../middleware/validate.js";
import { orderProductSchema } from "../../schemas/order.js";

const stop = (message: string, details?: unknown): never => { throw new HttpsError("failed-precondition", message, details); };

/**
 * Orders a product for one car: a booking without a time (core/product-order.ts). The customer pays half online within the
 * usual 15 minutes, or at the counter, where the team records it here in the same step. No bay is held.
 */
export const orderProduct = onCall({ region: "asia-south1", invoker: "public", enforceAppCheck: shouldEnforceAppCheck() }, async (request): Promise<{ booking: Booking }> => {
  const user = extractUser(request);
  const data = validate(orderProductSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "booking.create");
  const db = getFirestore(), tenantId = user.claims.tenantId, counter = data.counter;
  if (counter) {
    assertRole(user, "studio", "admin");
    assertStudio(user, data.studioId, "Order");
    if (counter.method !== "cash" && user.claims.role !== "admin") throw new HttpsError("permission-denied", "Only the Office can record UPI. Staff can record cash.");
  }
  const customerId = counter?.customerId ?? await requireCustomerDocId(db, COLLECTIONS.customers(), tenantId, user.uid);
  const at = (name: string, id: string) => db.collection(name).doc(id);
  const ids = [data.serviceId, ...(data.extraServiceIds ?? [])];
  if (new Set(ids).size !== ids.length) throw new HttpsError("invalid-argument", "Each service can be added once.");
  if (data.quote && ids.length > 1) stop("The accepted price covers its exact work only.");
  const bookingRef = db.collection(COLLECTIONS.bookings()).doc(), jobRef = db.collection(COLLECTIONS.jobs()).doc();
  const intentRef = at(COLLECTIONS.bookingIntents(), data.idempotencyKey), identity = JSON.stringify(["order", ids, data.vehicleId, data.studioId, data.expectedTotalPaise, counter?.method ?? null, data.quote ?? null]);

  return db.runTransaction(async (tx) => {
    const intent = (await tx.get(intentRef)).data();
    if (intent) {
      if (intent["tenantId"] !== tenantId || intent["customerId"] !== customerId) throw new HttpsError("permission-denied", "Order unavailable.");
      if (intent["combinedIdentity"] !== identity) throw new HttpsError("already-exists", "This request already made a different booking.");
      return { booking: (await tx.get(at(COLLECTIONS.bookings(), String(intent["bookingId"])))).data() as Booking };
    }
    const [customerDoc, vehicleDoc, configDoc, ...serviceDocs] = await tx.getAll(at(COLLECTIONS.customers(), customerId), at(COLLECTIONS.vehicles(), data.vehicleId), at(COLLECTIONS.studioConfig(), data.studioId), ...ids.map((id) => at(COLLECTIONS.services(), id)));
    const customer = customerDoc?.data() as (Customer & { deletedAt?: string | null }) | undefined, vehicle = vehicleDoc?.data() as Vehicle | undefined, config = configDoc?.data() as StudioConfig | undefined;
    if (!customer || customer.tenantId !== tenantId || customer.deletedAt) throw new HttpsError("not-found", "Customer not found.");
    if (!vehicle || vehicle.tenantId !== tenantId || vehicle.ownerId !== customerId) throw new HttpsError("permission-denied", "This car does not belong to this customer.");
    if (vehicle.deletedAt) stop("Restore this car before ordering.");
    if (!config || config.tenantId !== tenantId) throw new HttpsError("not-found", "Studio not found.");
    const services = serviceDocs.map((d) => ({ ...(d.data() as Service), id: d.id })), [main, ...extras] = services;
    if (!main || serviceDocs.some((d) => !d.exists) || services.some((s) => s.tenantId !== tenantId)) throw new HttpsError("not-found", "Service not found.");
    const size = normalizeSegment(vehicle.category);
    if (size && size !== normalizeSegment(data.vehicleCategory)) stop(`This car is saved as ${segmentLabel(size)}. Go back to see the right price.`);
    if (services.some((s) => !s.active || s.catalogueEntryKind === "enquiry" || serviceOnlineBookingIssue(s))) stop("Service is not currently available.");
    const problem = extrasProblem(main, extras, { gift: false });
    if (problem) stop(problem);

    const quoteRef = data.quote ? at(COLLECTIONS.serviceQuoteJourneys(), data.quote.id) : null;
    const quote = quoteRef ? (await tx.get(quoteRef)).data() as QuoteJourney | undefined : undefined;
    const offer = data.quote ? acceptedServiceQuote(quote, { tenantId, customerId, studioId: data.studioId, serviceId: main.id, vehicleId: data.vehicleId, revision: data.quote.revision, termsVersion: data.quote.termsVersion }) : null;
    if (!offer && services.some((s) => s.priceOnRequest === true || s.customerMenu?.priceMode === "inspection")) stop("This work needs a price first.");

    // What we have is kept on the shelf for this car. The rest is ordered.
    const shelf = await Shelf.read(tx, db, tenantId, services.filter(mayUseProduct).map((s) => s.id));
    const toOrder = services.filter((s) => shelf.mustOrder(s.id) || (offer?.mustOrder === true && !shelf.counted(s.id)));
    if (!toOrder.length) stop("We have this in stock. Pick a time.", { code: "in_stock" });
    const kept = services.filter((s) => shelf.counted(s.id) && !shelf.mustOrder(s.id)).map((s) => s.id);

    const rules = rulesInForce(config);
    if (data.rulesVersion !== rules.version) throw new HttpsError("aborted", "The booking terms were just updated. Look at them again before confirming.", { code: "booking_rules_changed" });
    const now = new Date(), nowIso = now.toISOString();
    const extraLines = priceExtras(extras, { vehicleCategory: data.vehicleCategory, tax: taxFor(config), currency: config.currency });
    const base = offer ? acceptedQuoteBreakdown(offer.totalPaise, data.vehicleCategory, config) : calculatePrice({ basePrice: main.basePrice, serviceCategory: main.category, vehicleCategory: data.vehicleCategory, vehicleCategoryPricing: main.vehicleCategoryPricing, ...taxFor(config), currency: config.currency });
    const priceBreakdown = roundedCombinedBreakdown(addExtrasToBreakdown(base, extraLines));
    const payment = orderPayment(priceBreakdown.total, rules);
    if (payment.totalPaise !== data.expectedTotalPaise || payment.payNowPaise !== data.expectedPayNowPaise) throw new HttpsError("aborted", "The price changed. Look at it again before paying.", { code: "price_changed" });

    const mainMinutes = offer?.workingMinutes ?? main.estimatedDurationMinutes, durationMinutes = totalMinutes(mainMinutes, extraLines);
    const lines = [{ serviceId: main.id, name: customerServiceName(main.name), price: base.subtotal, durationMinutes: mainMinutes }, ...extraLines].map((l) => ({ ...l, category: String(services.find((s) => s.id === l.serviceId)?.category ?? "other") }));
    // Only a place holder: it has no time until the customer picks one.
    const end = computeScheduleEnd(now, durationMinutes, config.operatingHours, config.holidays, config.timezone), today = utcToLocalDate(now, config.timezone), endDate = utcToLocalDate(end, config.timezone);
    const stay = carStay(stayDays(services), today, endDate, config);
    // The Office buys the parts on the price, so the order is named after them.
    const parts = (offer?.lines ?? []).filter((l) => l.kind === "part").map((l) => l.label.trim()).filter(Boolean).join(", ").slice(0, 200);
    const items: OrderItem[] = toOrder.map((s) => ({ serviceId: s.id, name: s.id === main.id && parts ? parts : customerServiceName(s.name), state: "to_order", expectedDate: null, orderedAt: null, hereAt: null }));
    const shared = {
      tenantId, studioId: data.studioId, customerId, vehicleId: data.vehicleId, serviceId: main.id, lines, priceBreakdown, totalAmount: priceBreakdown.total, combinedPayment: payment,
      scheduledAt: nowIso, scheduledDate: today, estimatedEndAt: end.toISOString(), estimatedEndDate: endDate, ...(stay ? { stay } : {}),
      bayId: "", waitingSince: nowIso, ...(kept.length ? { shelf: kept } : {}), assignedEmployeeId: null, createdAt: nowIso, updatedAt: nowIso,
    };
    const advanceId = `advance-${bookingRef.id}`, paid = counter ? { advancePaymentId: advanceId, advancePaidAt: nowIso, paymentStatus: "partial" as const } : { paymentStatus: "unpaid" as const };
    const booking: Booking = {
      ...shared, ...paid, id: bookingRef.id, order: { step: "to_order", items },
      vehicleSnapshot: { registrationNumber: vehicle.registrationNumber ?? null, make: vehicle.make ?? null, model: vehicle.model ?? null, year: vehicle.year ?? null, color: vehicle.color ?? null, photoUrl: vehicle.photoUrl ?? null },
      vehicleCategory: data.vehicleCategory, scheduledTime: utcToLocalTime(now, config.timezone), estimatedEndTime: utcToLocalTime(end, config.timezone), durationMinutes,
      status: counter ? "CONFIRMED" : "PENDING", payMode: "studio", holdExpiresAt: counter ? null : new Date(now.getTime() + HOLD_MINUTES * 60_000).toISOString(),
      ...(offer && data.quote ? { priceOnRequest: true, quoteStatus: "approved" as const, quoteJourneyId: data.quote.id, quoteRevision: offer.revision, quoteScope: quote?.scope, quoteTermsVersion: offer.termsVersion } : {}),
      membershipId: null, membershipDiscountApplied: false, membershipWashUsed: false, cancelCategories: lines.map((l) => l.category), bookingRules: rules,
      notes: data.notes ?? null, idempotencyKey: data.idempotencyKey, rescheduleCount: 0, confirmedAt: counter ? nowIso : null, cancelledAt: null, cancellationReason: null,
    };
    const job: ServiceJob = {
      ...shared, onOrder: true, paymentStatus: paid.paymentStatus, id: jobRef.id, bookingId: bookingRef.id, status: "PENDING_VEHICLE", statusHistory: [{ status: "PENDING_VEHICLE", changedAt: nowIso, changedBy: user.uid, notes: null }],
      ...(offer?.lines?.length ? { workLines: offer.lines.map((l) => ({ kind: l.kind, label: l.label, amountPaise: l.amountPaise })) } : {}),
      ...(counter ? { combinedSettlement: { advancePaymentId: advanceId, advanceCapturedPaise: payment.payNowPaise, balanceDuePaise: payment.balancePaise, settlementPaymentId: null, settledAt: null } } : {}),
      estimatedDurationMinutes: durationMinutes, studioNotes: data.notes ?? null, additionalWorkDelta: 0, isWalkIn: false, sealedAt: null,
    };

    for (const id of kept) shelf.hold(id);
    shelf.write(tx, nowIso);
    if (offer && quote && quoteRef) {
      const receipt = freezeConsultQuoteApproval({ version: 1, bookingId: booking.id, jobId: job.id, tenantId, customerId, quotedTotalPaise: booking.totalAmount, pickupFeePaise: 0, dropFeePaise: 0, quotedAt: nowIso }, customerId, nowIso);
      tx.create(at(COLLECTIONS.consultQuoteApprovals(), receipt.quoteHash), receipt);
      Object.assign(booking, { consultQuoteApproval: { quoteHash: receipt.quoteHash } });
      const history = [...(quote.history ?? []), { at: now.getTime(), by: counter ? "office" as const : "customer" as const, event: "record_booking" as const }].slice(-QUOTE_HISTORY_LIMIT);
      tx.update(quoteRef, { phase: "visit_booked", bookingId: booking.id, version: quote.version + 1, history });
      writeAuditLog(tx, { action: "serviceQuote.record_booking", entityType: "ServiceQuote", entityId: quoteRef.id, user, studioId: quote.studioId, before: { phase: quote.phase, version: quote.version }, after: { phase: "visit_booked", version: quote.version + 1, bookingId: booking.id, customerId } });
    }
    if (counter) {
      const half: Payment = {
        id: advanceId, tenantId, studioId: data.studioId, targetType: "booking", jobId: null, bookingId: booking.id, membershipId: null, customerId, amount: payment.payNowPaise, currency: priceBreakdown.currency,
        method: counter.method, status: "completed", paymentUrl: null, razorpayPaymentLinkId: null, razorpayPaymentId: null, razorpayOrderId: null, razorpayRefundId: null, refundAmount: null, manualReference: null,
        recordedBy: user.uid, invoiceId: null, providerEventId: null, completedAt: nowIso, failedAt: null, cancelledAt: null, refundedAt: null, createdAt: nowIso, updatedAt: nowIso,
      };
      tx.create(at(COLLECTIONS.payments(), advanceId), half);
      writeAuditLog(tx, { action: "payment.completed", entityType: "Payment", entityId: advanceId, user, studioId: data.studioId, after: { method: half.method, amount: half.amount, status: "completed", targetType: "booking", bookingId: booking.id } });
    }
    tx.set(bookingRef, booking);
    tx.set(jobRef, job);
    tx.set(intentRef, { bookingId: booking.id, customerId, tenantId, combinedIdentity: identity, createdAt: nowIso });
    writeAuditLog(tx, { action: "booking.created", entityType: "Booking", entityId: booking.id, user, studioId: data.studioId, after: { id: booking.id, serviceId: main.id, order: true, totalAmount: booking.totalAmount, status: booking.status }, ...(counter ? { metadata: { onBehalfOf: customerId } } : {}) });
    return { booking };
  });
});
