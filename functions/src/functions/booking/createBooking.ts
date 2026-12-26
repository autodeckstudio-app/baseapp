import { findOpenQuoteBooking, quoteStatusWords } from "../../lib/quote-duplicate.js";
import { membershipDay } from "@autodeck/core";
import{serviceOnlineBookingIssue}from'@autodeck/core';
import{isDeepStrictEqual}from "node:util";
import{combinedCheckoutEnabled,combinedGiftCheckoutEnabled,combinedWashCheckoutEnabled,combinedPickupBenefitEnabled,combinedQuoteCheckoutEnabled,reviewCombinedBooking,combinedReviewIdentity}from'../../lib/combined-booking.js';
import { membershipForFreePickup } from "../../lib/pickup-benefit.js";
import { membershipCoversWashService } from "../../lib/membership-eligibility.js";
import{pickupRoadKmForDisplay}from'@autodeck/core';
import { freezeConsultQuoteApproval } from "../../lib/consult-approval-binding.js";
import {acceptedServiceQuote,acceptedQuoteBreakdown} from "../../lib/accepted-service-quote.js";
import { advanceAllowed } from "@autodeck/core";
import type {QuoteJourney} from "@autodeck/core";
import {QUOTE_HISTORY_LIMIT} from "@autodeck/core";
import {carStay, hasReleasedBay, rulesInForce, giftBookedByMessage, stayDays, isReservationBackedPending} from "@autodeck/core";
import { customerServiceName, normalizeSegment, segmentLabel } from "@autodeck/core";
import { bookingStartState } from "../../lib/booking-hold.js";
import { advancePaymentEnabled } from "../../lib/advance-payment.js";
import { assertNotPriorityHeld } from "../../lib/priority-access.js";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import type {
  Gift,
  Service,
  StudioConfig,
  ServiceJob,
  Booking,
  Vehicle,
  Membership,
  MembershipUsage,
} from "@autodeck/core";
import {
  MAX_ADVANCE_BOOKING_DAYS,
  MAX_SERVICE_SPAN_DAYS,
} from "@autodeck/core";
import { COLLECTIONS, SUBCOLLECTIONS } from "@autodeck/database";
import { extractUser, assertRole, assertTenant } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { createBookingSchema } from "../../schemas/booking.js";
import { calculatePrice, applyMembershipBenefit, taxFor } from "../../lib/pricing.js";
import {
  buildOccupiedInterval,
  generateDaySlots,
  type OccupiedInterval,
} from "../../lib/availability.js";
import { readBayTypeLocks, writeBayTypeLocks, physicallyHeldBayIds, runCapacityTransaction, addPhysicalHolds } from "../../lib/bay-type-lock.js";
import { activeReservationsForBays, createBayReservations } from "../../lib/bay-reservations.js";
import { inWorkOrder, planStages, reservationsFromPlan, visitStages, type BayReservation } from "@autodeck/core";
import { hashGiftCode } from "../../lib/gift-code.js";
import { findGiftByHash, giftBlockReason } from "../../lib/gift-store.js";
import { REFERRAL_FRIEND_SERVICE_CATEGORY, type ReferralCodeRecord, type ReferralRedemption } from "@autodeck/core";
import { REFERRAL_CODES, REFERRAL_REDEMPTIONS } from "../customer/referral.js";
import { addExtrasToBreakdown, extrasProblem, priceExtras, totalMinutes, type BookingLine } from "../../lib/booking-lines.js";
import { localToUTC, utcToLocalDate, utcToLocalTime, addDays, computeScheduleEnd } from "../../lib/schedule.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { requireCustomerDocId, resolveCustomerDocId } from "../../lib/customer-identity.js";

export const createBooking = onCall({ region: "asia-south1" , enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  const data = validate(createBookingSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "booking.create");
  if(data.combinedReview&&!combinedCheckoutEnabled())throw new HttpsError('failed-precondition','Combined checkout is not active. No booking or payment was started.');
  // Benefit/cancel/decline allocation acceptance remains a release gate, never guessed from the UI.
  if(data.combinedReview&&(data.giftCode&&!combinedGiftCheckoutEnabled()||data.membershipId&&!combinedWashCheckoutEnabled(!!data.extraServiceIds?.length)||data.quoteJourneyId&&!combinedQuoteCheckoutEnabled()))throw new HttpsError('failed-precondition','This benefit or custom quote still needs combined-checkout qualification. No booking or payment was started.');

  const db = getFirestore();
  // Self-service booking is role-agnostic: studio/admin book their OWN cars here too.
  // Customers must have a profile; other roles fall back to legacy uid-keyed ownership when they have none.
  // On behalf: only admin/superadmin, for an existing customer in this tenant, paid at the studio.
  // Quote journeys and combined checkout stay customer-only. Every other check below runs unchanged
  // against the customer, so price, free bay, membership and gift rules are the same as for a self booking.
  let onBehalfCustomerId: string | null = null;
  if (data.onBehalfOfCustomerId) {
    assertRole(user, "admin");
    if (data.combinedReview || data.quoteJourneyId || data.payMode === "online") {
      throw new HttpsError("failed-precondition", "An admin booking for a customer is paid at the studio and cannot use a quote journey or online checkout.");
    }
    const customerSnap = await db.collection(COLLECTIONS.customers()).doc(data.onBehalfOfCustomerId).get();
    if (!customerSnap.exists) throw new HttpsError("not-found", "Customer not found.");
    assertTenant(user, (customerSnap.data() as { tenantId: string }).tenantId);
    onBehalfCustomerId = data.onBehalfOfCustomerId;
  }
  const resolvedDocId = onBehalfCustomerId
    ? onBehalfCustomerId
    : user.claims.role === "customer"
      ? await requireCustomerDocId(db, COLLECTIONS.customers(), user.claims.tenantId, user.uid)
      : await resolveCustomerDocId(db, COLLECTIONS.customers(), user.claims.tenantId, user.uid);
  const customerDocId = resolvedDocId ?? user.uid;
  const now = new Date();

  // Validate booking is not too far in advance
  const requestedStart = localToUTC(data.scheduledDate, data.scheduledTime, "Asia/Kolkata");
  const maxDate = new Date(now.getTime() + MAX_ADVANCE_BOOKING_DAYS * 24 * 60 * 60 * 1000);
  if (requestedStart <= now) {
    throw new HttpsError("invalid-argument", "Booking time must be in the future.");
  }
  if (requestedStart > maxDate) {
    throw new HttpsError(
      "invalid-argument",
      `Cannot book more than ${MAX_ADVANCE_BOOKING_DAYS} days in advance.`,
    );
  }

  // Pre-fetch all inputs outside the transaction (read-heavy; re-validated inside)
  const [serviceSnap, configSnap, vehicleSnap] = await Promise.all([
    db.collection(COLLECTIONS.services()).doc(data.serviceId).get(),
    db.collection(COLLECTIONS.studioConfig()).doc(data.studioId).get(),
    db.collection(COLLECTIONS.vehicles()).doc(data.vehicleId).get(),
  ]);

  if (!serviceSnap.exists) throw new HttpsError("not-found", "Service not found.");
  if (!configSnap.exists) throw new HttpsError("not-found", "Studio not found.");
  if (!vehicleSnap.exists) throw new HttpsError("not-found", "Vehicle not found.");

  const service = serviceSnap.data() as Service;
  const config = configSnap.data() as StudioConfig;
  const vehicle = vehicleSnap.data() as Vehicle;

  if (service.tenantId !== user.claims.tenantId) {
    throw new HttpsError("permission-denied", "Cross-tenant access denied.");
  }
  if (config.tenantId !== user.claims.tenantId) {
    throw new HttpsError("permission-denied", "Cross-tenant access denied.");
  }
  if (vehicle.ownerId !== customerDocId) {
    throw new HttpsError("permission-denied", "Vehicle does not belong to this customer.");
  }
  // Size-priced work follows the car's saved size, as it does for a counter job. Otherwise a
  // booking could name a smaller size than the car has and get the smaller price.
  const savedSize = normalizeSegment(vehicle.category);
  if (savedSize && savedSize !== normalizeSegment(data.vehicleCategory)) {
    throw new HttpsError("failed-precondition", `This car is saved as ${segmentLabel(savedSize)}. Go back and choose the time again to see the right price.`);
  }
  if(serviceOnlineBookingIssue(service))throw new HttpsError('failed-precondition',service.customerMenu?.bookingMode==='walk_in'?'This check is walk-in only. No online slot is created.':'The studio must coordinate this service. Confirm timing before work.');
  if (service.customerMenu?.priceMode==='inspection'&&!data.quoteJourneyId) throw new HttpsError('failed-precondition','Bring your car to the studio for inspection. Agree work and price before service.');
  if (!service.active || service.catalogueEntryKind==='enquiry') {
    throw new HttpsError("failed-precondition", "Service is not currently available.");
  }

  const compatibleBays = config.bays.filter(
    (b) => b.active && b.bayType === service.requiredBayType,
  );
  if (compatibleBays.length === 0) {
    throw new HttpsError("failed-precondition", "No bays available for this service type.");
  }

  // More services in the same visit. All checks are server side; the app only mirrors them.
  let extraLines: BookingLine[] = [];
  // The cart in the customer's order (approved: execution order = cart order; 0 transfer minutes between stages).
  const cartExtras: Service[] = [];
  // Categories of the whole visit, saved on the booking so the cancel band cannot change if a service is edited later.
  const cancelCategories: string[] = [String((service as { category?: string }).category ?? "")];
  let selectedExtraPreimages:Array<{ref:FirebaseFirestore.DocumentReference;value:unknown}>=[];
  if (data.extraServiceIds?.length) {
    const extraSnaps = await Promise.all(data.extraServiceIds.map((id) => db.collection(COLLECTIONS.services()).doc(id).get()));
    if (extraSnaps.some((x) => !x.exists)) throw new HttpsError("not-found", "Service not found.");
    selectedExtraPreimages=extraSnaps.map(s=>({ref:s.ref,value:s.data()}));
    const extras = extraSnaps.map((x) => ({ ...(x.data() as Service), id: x.id }));
    if (extras.some((e) => e.tenantId !== user.claims.tenantId)) throw new HttpsError("permission-denied", "Cross-tenant access denied.");
    const problem = extrasProblem({ ...service, id: serviceSnap.id }, extras, { gift: data.giftCode !== undefined });
    if (problem) throw new HttpsError("failed-precondition", problem);
    cartExtras.push(...extras);
    for (const e of extras) cancelCategories.push(String((e as { category?: string }).category ?? ""));
    extraLines = priceExtras(extras, { vehicleCategory: data.vehicleCategory, tax: taxFor(config), currency: config.currency });
  }
  // Washes, detailing and garage work are paid in full; only inspection, quote and other services may reserve with 20%.
  const reservesWithAdvance = data.combinedReview ? data.combinedReview.paymentChoice === "advance20" : data.payMode === "studio" && data.giftCode === undefined && data.membershipId === undefined;
  // A referral wash is free, so there is nothing to pay in full or in part.
  // Staff booking on behalf of a customer use "studio" for pay at the counter; the rule is for customers.
  if (user.claims.role === "customer" && reservesWithAdvance && data.referralCode === undefined && !advanceAllowed([service, ...cartExtras], { quoteBooking: !!data.quoteJourneyId })) {
    throw new HttpsError("failed-precondition", "Washes, detailing and garage work are paid in full. Choose Pay in full.");
  }
  // Mixed-bay visit: services needing different bay types in one booking, held through one reservation per stage.
  const cartTypes = [...new Set([service.requiredBayType, ...cartExtras.map((e) => e.requiredBayType)])].sort();
  const mixedVisit = cartTypes.length > 1;
  const candidateBays = mixedVisit ? config.bays.filter((b) => b.active && cartTypes.includes(b.bayType)) : compatibleBays;
  if (mixedVisit && cartTypes.some((t) => !candidateBays.some((b) => b.bayType === t))) throw new HttpsError("failed-precondition", "No bays available for this service type.");
  const quoteRef=data.quoteJourneyId?db.collection(COLLECTIONS.serviceQuoteJourneys()).doc(data.quoteJourneyId):null;
  const quoteBefore=quoteRef?(await quoteRef.get()).data() as QuoteJourney|undefined:undefined;
  const quoteInput={tenantId:user.claims.tenantId,customerId:customerDocId,studioId:data.studioId,serviceId:data.serviceId,vehicleId:data.vehicleId,revision:data.quoteRevision??0,termsVersion:data.quoteTermsVersion??""};
  if(quoteRef&&quoteBefore?.phase==="visit_booked"){
    const replay=await db.collection(COLLECTIONS.bookingIntents()).doc(data.idempotencyKey).get();const r=replay.data();
    if(quoteBefore.tenantId!==user.claims.tenantId||quoteBefore.customerId!==customerDocId||r?.["customerId"]!==customerDocId||r?.["tenantId"]!==user.claims.tenantId||r?.["bookingId"]!==quoteBefore.bookingId)throw new HttpsError("failed-precondition","This quote already has a booking.");
    const expectedIdentity=data.combinedReview?JSON.stringify([combinedReviewIdentity(data.combinedReview),null,null]):null;
    if((r?.['combinedIdentity']??null)!==expectedIdentity)throw new HttpsError("already-exists","This quote was already booked with a different payment review.");
    const b=(await db.collection(COLLECTIONS.bookings()).doc(quoteBefore.bookingId!).get()).data() as Booking|undefined;
    if(!b||b.serviceId!==data.serviceId||b.vehicleId!==data.vehicleId||b.studioId!==data.studioId||b.scheduledDate!==data.scheduledDate||b.scheduledTime!==data.scheduledTime||quoteBefore.offer?.revision!==data.quoteRevision||quoteBefore.offer?.termsVersion!==data.quoteTermsVersion)throw new HttpsError("already-exists","This request already confirmed different booking details.");return{booking:b};
  }
  const acceptedOffer=quoteRef?acceptedServiceQuote(quoteBefore,quoteInput):null;
  if(quoteRef&&(data.extraServiceIds?.length||data.membershipId||data.giftCode))throw new HttpsError("failed-precondition","The accepted quote covers its exact work only. Extras, credits and gifts cannot change it.");
  if(!quoteRef&&(data.quoteRevision||data.quoteTermsVersion))throw new HttpsError("invalid-argument","Quote reference required.");
  const visitMinutes = acceptedOffer?acceptedOffer.workingMinutes:totalMinutes(service.estimatedDurationMinutes, extraLines);

  // A gift covers the gifted wash only: no stacking with a membership, and the code must be well formed.
  let giftHash: string | null = null;
  if (data.giftCode !== undefined) {
    if (data.membershipId !== undefined) throw new HttpsError("failed-precondition", "A gift cannot be combined with a membership.");
    giftHash = hashGiftCode(data.giftCode);
    if (!giftHash) throw new HttpsError("not-found", "That gift code did not work.");
  }

  // Referral: a friend's code makes the main service of their FIRST wash booking free. It never stacks with another benefit.
  if (data.referralCode !== undefined) {
    if (data.giftCode !== undefined || data.membershipId !== undefined || data.quoteJourneyId || data.combinedReview || onBehalfCustomerId)
      throw new HttpsError("failed-precondition", "A friend's code cannot be used with a gift, a membership or a quote.");
    if (service.category !== REFERRAL_FRIEND_SERVICE_CATEGORY) throw new HttpsError("failed-precondition", "A friend's code works on a wash only.");
  }

  // Membership pre-validation (cheap, non-transactional fail-fast). The
  // authoritative check happens again inside the transaction against a fresh
  // read, since washesUsed is mutable and racy across concurrent bookings.
  const todayStr = membershipDay(now);
  if (data.membershipId !== undefined) {
    const membershipSnap = await db.collection(COLLECTIONS.memberships()).doc(data.membershipId).get();
    if (!membershipSnap.exists) {
      throw new HttpsError("not-found", "Membership not found.");
    }
    const membership = membershipSnap.data() as Membership;
    if (membership.tenantId !== user.claims.tenantId) {
      throw new HttpsError("permission-denied", "Cross-tenant access denied.");
    }
    if (membership.customerId !== customerDocId) {
      throw new HttpsError("permission-denied", "Cannot use another customer's membership.");
    }
    if (membership.status !== "active") {
      throw new HttpsError(
        "failed-precondition",
        `Membership is not active (status: ${membership.status}).`,
      );
    }
    if (!membership.endDate || membership.endDate < todayStr) {
      throw new HttpsError("failed-precondition", "Membership has expired.");
    }
  }

  // Compute server-authoritative price
  const breakdown = acceptedOffer?acceptedQuoteBreakdown(acceptedOffer.totalPaise,data.vehicleCategory,config):calculatePrice({
    basePrice: service.basePrice,
    serviceCategory: service.category,
    vehicleCategory: data.vehicleCategory,
    vehicleCategoryPricing: service.vehicleCategoryPricing,
    ...taxFor(config),
    currency: config.currency,
  });

  // Authoritative, multi-day-aware completion instant — walks forward
  // consuming operating-hours-only minutes, skipping closed/holiday days.
  // Reduces to requestedStart + duration for any service that fits within
  // its start day (Phase 5 — multi-day booking; single source of truth used
  // by both booking and job records below, and re-derived identically by
  // rescheduleBooking).
  await assertNotPriorityHeld(db, { isCustomer: user.claims.role === "customer", customerId: customerDocId, date: data.scheduledDate, time: data.scheduledTime, serviceDurationMinutes: visitMinutes, config, now });
  const estimatedEndAt = computeScheduleEnd(
    requestedStart,
    visitMinutes,
    config.operatingHours,
    config.holidays,
    config.timezone,
  );
  const nowIso = now.toISOString();

  const bookingRef = db.collection(COLLECTIONS.bookings()).doc();
  const jobRef = db.collection(COLLECTIONS.jobs()).doc();
  const intentRef = db.collection(COLLECTIONS.bookingIntents()).doc(data.idempotencyKey);

  const transportRef=data.combinedReview?.transport?db.collection(COLLECTIONS.pickupQuotes()).doc(data.combinedReview.transport.quoteId):null;
  const combinedIdentity=data.combinedReview?JSON.stringify([combinedReviewIdentity(data.combinedReview),giftHash,data.membershipId??null]):null;
  // Capacity transaction: a closed-before-commit transaction under lock contention is retried fresh (bay-type-lock.ts).
  const result = await runCapacityTransaction(db, async (tx) => {
    // Idempotency check
    const intentSnap = await tx.get(intentRef);
    if (intentSnap.exists) {
      const prior=intentSnap.data()!;if(prior["tenantId"]!==user.claims.tenantId||prior["customerId"]!==customerDocId)throw new HttpsError("permission-denied","Booking request unavailable.");
      if((prior['combinedIdentity']??null)!==combinedIdentity)throw new HttpsError('already-exists','This request already confirmed a different checkout selection.');
      const existingBookingId = (intentSnap.data() as { bookingId: string }).bookingId;
      const existingSnap = await tx.get(
        db.collection(COLLECTIONS.bookings()).doc(existingBookingId),
      );
      const existing=existingSnap.data() as Booking|undefined;if(!existing||existing.serviceId!==data.serviceId||existing.vehicleId!==data.vehicleId||existing.studioId!==data.studioId||existing.scheduledDate!==data.scheduledDate||existing.scheduledTime!==data.scheduledTime)throw new HttpsError("already-exists","This request already confirmed different booking details.");
      const bookedExtras=(existing.lines?.filter(line=>line.serviceId!==existing.serviceId).map(line=>line.serviceId)??existing.priceBreakdown?.addOns?.map(line=>line.id)??[]).sort();
      if(!isDeepStrictEqual(bookedExtras,[...(data.extraServiceIds??[])].sort()))throw new HttpsError("already-exists","This request already confirmed different services.");
      return { booking: existing };
    }

    // Duplicate quote guard: a price-on-request service already asked for, for this car, is not requested twice.
    if(!quoteRef&&service.priceOnRequest===true){
      const open=await findOpenQuoteBooking((q)=>tx.get(q),db,{tenantId:user.claims.tenantId,customerId:customerDocId,vehicleId:data.vehicleId,serviceId:data.serviceId},Date.now());
      if(open)throw new HttpsError("already-exists",`You already asked for a quote for this car and service: ${quoteStatusWords(open.quoteStatus)}.`,{code:"quote_already_requested",bookingId:open.id,quoteStatus:open.quoteStatus});
    }
    if(data.combinedReview&&data.combinedReview.version!==3)throw new HttpsError('failed-precondition','Refresh the combined payment review before booking.');
    if(quoteRef){const identity=(await tx.get(db.collection(COLLECTIONS.customers()).doc(customerDocId))).data();if(!identity||identity["authUid"]!==user.uid||identity["tenantId"]!==user.claims.tenantId||identity["deletedAt"])throw new HttpsError("failed-precondition","Customer identity needs review.");}
    if(quoteRef){const liveService=await tx.get(db.collection(COLLECTIONS.services()).doc(data.serviceId));const live=liveService.data();if(!liveService.exists||live?.['active']!==true||live['tenantId']!==user.claims.tenantId||(live['productKey']??null)!==quoteBefore!.scope.productKey||(!!quoteBefore!.requestedReference&&live?.['name']!==quoteBefore!.scope.coverage))throw new HttpsError("failed-precondition","The selected offering changed. Ask the studio to review the quote.");const fresh=(await tx.get(quoteRef)).data() as QuoteJourney|undefined;const currentOffer=acceptedServiceQuote(fresh,quoteInput);if(fresh!.version!==quoteBefore!.version||JSON.stringify(currentOffer)!==JSON.stringify(acceptedOffer))throw new HttpsError("aborted","Quote changed. Review it again.");}

    // Coordinate creation with permanent deletion: a changed/deleted vehicle
    // invalidates this transaction rather than creating a visit for a gone car.
    const currentVehicleSnap=await tx.get(db.collection(COLLECTIONS.vehicles()).doc(data.vehicleId));
    if(!currentVehicleSnap.exists)throw new HttpsError("not-found","Vehicle not found.");
    const currentVehicle=currentVehicleSnap.data() as Vehicle;
    if(currentVehicle.tenantId!==user.claims.tenantId || currentVehicle.ownerId!==customerDocId)throw new HttpsError("permission-denied","Vehicle does not belong to this customer.");
    if(currentVehicle.deletedAt)throw new HttpsError("failed-precondition","Restore this car before booking.");

    // Every combined quote and pricing scope is read before ANY membership/gift/audit writes.
    let transportQuote:unknown=null;
    let reservedPickup:{ref:FirebaseFirestore.DocumentReference;membership:Membership}|null=null;
    const [freshService,freshConfig]=await Promise.all([tx.get(serviceSnap.ref),tx.get(configSnap.ref)]);
    const freshExtras=await Promise.all(selectedExtraPreimages.map(p=>tx.get(p.ref)));
    if(freshExtras.some((s,index)=>!isDeepStrictEqual(s.data(),selectedExtraPreimages[index]!.value)))throw new HttpsError('aborted','A selected extra service changed. Review again.');
    if(!isDeepStrictEqual(freshService.data(),service)||!isDeepStrictEqual(freshConfig.data(),config))throw new HttpsError('aborted','Service pricing or studio settings changed. Review again.');
    // The booking keeps the rules the customer read. An app that does not send them yet stays on the earlier fees.
    const rulesNow = rulesInForce(config), byCustomer = user.claims.role === "customer";
    if (byCustomer && data.rulesVersion !== undefined && data.rulesVersion !== rulesNow.version) throw new HttpsError("aborted", "The booking terms were just updated. Look at them again before confirming.", { code: "booking_rules_changed" });
    const agreedRules = !byCustomer || data.rulesVersion !== undefined ? rulesNow : null;
    if(data.combinedReview){
      if(transportRef){
        transportQuote=(await tx.get(transportRef)).data();
        // Until reservation/restoration is qualified, never charge a member for
        // transport that the existing entitlement can cover. This guard survives
        // an accidental capability toggle; it consumes nothing and changes no price.
        if(Number((transportQuote as {feePaise?:number}|undefined)?.feePaise)>0){
          const rows=await tx.get(db.collection(COLLECTIONS.memberships()).where("customerId","==",customerDocId).where("status","==","active").limit(101));
          const plans=rows.docs.map(d=>d.data()as Membership).filter(m=>m.tenantId===user.claims.tenantId);
          const pick=membershipForFreePickup(plans,nowIso)??membershipForFreePickup(plans,data.scheduledDate);
          if(rows.size>100||pick&&!combinedPickupBenefitEnabled())throw new HttpsError("failed-precondition","Member transport benefits still need combined-checkout qualification. No booking or payment was started.");
          if(pick){
            if(!Number.isSafeInteger(pick.pickupsTotal)||!Number.isSafeInteger(pick.pickupsUsed??0)||(pick.pickupsUsed??0)<0||(pick.startDate&&pick.startDate.slice(0,10)>data.scheduledDate)||(pick.endDate&&pick.endDate.slice(0,10)<data.scheduledDate))throw new HttpsError("failed-precondition","The transport entitlement is not valid for this visit. Review the plan and price.");
            reservedPickup={ref:db.collection(COLLECTIONS.memberships()).doc(pick.id),membership:pick};
          }
        }
      }
    }
    // Consistent mappings: the studio bays and the service's Admin bay type are re-read inside this transaction.
    // A concurrent Admin change aborts the booking instead of allocating against a stale mapping.
    const txService = (await tx.get(db.collection(COLLECTIONS.services()).doc(data.serviceId))).data() as Service | undefined;
    const txConfig = (await tx.get(db.collection(COLLECTIONS.studioConfig()).doc(data.studioId))).data() as StudioConfig | undefined;
    for (const e of cartExtras) {
      const txExtra = (await tx.get(db.collection(COLLECTIONS.services()).doc(e.id))).data() as Service | undefined;
      if (txExtra?.requiredBayType !== e.requiredBayType) throw new HttpsError("aborted", "Studio bays or the service's bay type changed. Please choose a time again.");
    }
    const txBayIds = (txConfig?.bays ?? []).filter((b) => b.active && cartTypes.includes(b.bayType)).map((b) => b.id).sort();
    if (txService?.requiredBayType !== service.requiredBayType || txBayIds.join("|") !== candidateBays.map((b) => b.id).sort().join("|")) {
      throw new HttpsError("aborted", "Studio bays or the service's bay type changed. Please choose a time again.");
    }
    // Type lock first (before any occupancy read), then physical holds: a vehicle still in a bay keeps it whatever
    // its estimate says, so that bay is not a candidate.
    const typeLocks = await readBayTypeLocks(tx, db, user.claims.tenantId, data.studioId, cartTypes);
    const heldBays = await physicallyHeldBayIds((q) => tx.get(q), db, data.studioId, candidateBays.map((b) => b.id));
    // Re-validate availability inside the transaction to prevent race conditions.
    // Query all active jobs for compatible bays across a MAX_SERVICE_SPAN_DAYS-
    // wide window around the requested date — a same-day-only query would miss
    // a multi-day job that started earlier but is still occupying the bay
    // (Phase 5 — multi-day booking).
    const rangeStartDate = addDays(data.scheduledDate, -MAX_SERVICE_SPAN_DAYS);
    const rangeEndDate = addDays(data.scheduledDate, MAX_SERVICE_SPAN_DAYS);
    const bayOccupancy = new Map<string, OccupiedInterval[]>();
    for (const bay of candidateBays) {
      const jobsSnap = await tx.get(
        db
          .collection(COLLECTIONS.jobs())
          .where("studioId", "==", data.studioId)
          .where("bayId", "==", bay.id)
          .where("scheduledDate", ">=", rangeStartDate)
          .where("scheduledDate", "<=", rangeEndDate),
      );
      const intervals: OccupiedInterval[] = [];
      for (const doc of jobsSnap.docs) {
        const job = doc.data() as ServiceJob;
        if (hasReleasedBay(job)||job.status === "CANCELLED" || job.status === "DELIVERED" || isReservationBackedPending(job)) continue;
        intervals.push(buildOccupiedInterval(job.scheduledAt, job.estimatedEndAt));
      }
      bayOccupancy.set(bay.id, intervals);
    }

    // Bays held by other bookings' stage reservations (bayReservations) are planned occupancy too.
    const reservedByBay = await activeReservationsForBays((q) => tx.get(q), db, data.studioId, candidateBays.map((b) => b.id));
    for (const [reservedBayId, list] of reservedByBay) bayOccupancy.set(reservedBayId, [...(bayOccupancy.get(reservedBayId) ?? []), ...list]);
    // A car physically in a bay blocks it for the rest of today; later days stay bookable.
    addPhysicalHolds(bayOccupancy, heldBays, new Date(), config.timezone);

    // Find the least-loaded available bay
    let assignedBayId: string | null = null;
    let minJobs = Infinity;

    let stageReservations: BayReservation[] = [];
    if (mixedVisit) {
      const ordered = inWorkOrder([{ ...service, id: serviceSnap.id }, ...cartExtras]);
      const stages = visitStages(ordered).flat();
      const allocations = planStages({
        startAt: requestedStart, stages, occupied: bayOccupancy, transferMinutes: 0,
        bays: candidateBays.map((b) => ({ id: b.id, bayType: b.bayType, active: b.active })),
        workEnd: (start, minutes) => computeScheduleEnd(start, minutes, config.operatingHours, config.holidays, config.timezone),
      });
      if (!allocations) throw new HttpsError("resource-exhausted", "No bays available for the requested time slot. Please choose another time.");
      if (allocations.at(-1)!.endAt !== estimatedEndAt.toISOString()) throw new HttpsError("failed-precondition", "This visit could not be scheduled exactly. Please choose another time.");
      assignedBayId = allocations[0]!.bayId;
      const lines = ordered.map((s, i) => ({ serviceId: s.id, name: s.name, stages: [allocations[i]!], estimatedCompletionAt: allocations[i]!.endAt }));
      stageReservations = reservationsFromPlan({ arrivalAt: requestedStart.toISOString(), lines, collectionEstimateAt: allocations.at(-1)!.endAt }, { tenantId: user.claims.tenantId, studioId: data.studioId, bookingId: bookingRef.id, jobId: jobRef.id, createdAt: nowIso });
    }
    for (const bay of mixedVisit ? [] : compatibleBays) {
      const occupied = bayOccupancy.get(bay.id) ?? [];
      const localDay=new Date(`${data.scheduledDate}T12:00:00Z`).getUTCDay();const hours=config.operatingHours.find(h=>h.dayOfWeek===localDay);
      const offered=hours&&!hours.closed&&!config.holidays.includes(data.scheduledDate)?generateDaySlots({date:data.scheduledDate,openTime:hours.open,closeTime:hours.close,serviceDurationMinutes:visitMinutes,occupiedIntervals:occupied,timezone:config.timezone,operatingHours:config.operatingHours,holidays:config.holidays}):[];
      if (offered.some(slot=>slot.startAt===requestedStart.toISOString())) {
        if (occupied.length < minJobs) {
          minJobs = occupied.length;
          assignedBayId = bay.id;
        }
      }
    }

    if (!assignedBayId) {
      throw new HttpsError(
        "resource-exhausted",
        "No bays available for the requested time slot. Please choose another time.",
      );
    }

    // Read (not yet write) the deterministic bay-lock doc for the bay we're
    // about to assign — see COLLECTIONS.bayLocks' doc comment for why this
    // exists and its HONEST, tested limitation (measurably reduces but does
    // NOT fully eliminate the bay-assignment race — see that comment and
    // "8. concurrent booking race"'s test comment before assuming this is
    // airtight). This read must happen before any writes (Firestore
    // transaction rule: all reads before any writes) so it's placed here,
    // with the corresponding write alongside the other writes below.
    const bayLockRef = db.collection(COLLECTIONS.bayLocks()).doc(`${user.claims.tenantId}__${data.studioId}__${assignedBayId}`);
    await tx.get(bayLockRef);
    // Mixed visit: the per-bay locks of the other stage bays too, in sorted order (type locks were taken first).
    const stageBayLocks = [...new Set(stageReservations.map((r) => r.bayId))].filter((id) => id !== assignedBayId).sort().map((id) => db.collection(COLLECTIONS.bayLocks()).doc(`${user.claims.tenantId}__${data.studioId}__${id}`));
    for (const l of stageBayLocks) await tx.get(l);

    // Gift: one transaction checks it is unused, unexpired, not void, bound to this account and for this service, and
    // marks it used together with the booking below. A second booking with the same code fails here.
    let giftToUse: { ref: FirebaseFirestore.DocumentReference; gift: Gift } | null = null;
    if (giftHash) {
      const gd = await findGiftByHash(tx, db, giftHash);
      if (!gd) throw new HttpsError("not-found", "That gift code did not work.");
      const gift = gd.data() as Gift;
      if (gift.tenantId !== user.claims.tenantId) throw new HttpsError("not-found", "That gift code did not work.");
      const reason = giftBlockReason(gift, customerDocId, now.getTime());
      if (reason) throw new HttpsError("failed-precondition", reason);
      if (gift.claimedBy !== customerDocId) throw new HttpsError("failed-precondition", "Enter the gift code first.");
      if (gift.serviceId !== data.serviceId) throw new HttpsError("failed-precondition", "This gift is for a different wash.");
      if (user.claims.role === "customer" && giftBookedByMessage(gift)) throw new HttpsError("failed-precondition", "Your gift is safe. Message us and we book it for you.", { code: "gift_by_message" });
      giftToUse = { ref: gd.ref, gift };
    }

    // Referral reads (before any write): the code is real, not the friend's own, and this is the friend's first booking.
    // One redemption per friend, ever; a redemption whose booking was cancelled or expired can be used again.
    let referralToUse: { ref: FirebaseFirestore.DocumentReference; code: ReferralCodeRecord } | null = null;
    if (data.referralCode !== undefined) {
      const tenantId = user.claims.tenantId;
      const codeSnap = await tx.get(db.collection(REFERRAL_CODES).doc(data.referralCode));
      const code = codeSnap.exists ? (codeSnap.data() as ReferralCodeRecord) : null;
      if (!code || code.tenantId !== tenantId) throw new HttpsError("not-found", "That friend's code did not work.");
      if (code.customerId === customerDocId || code.uid === user.uid) throw new HttpsError("failed-precondition", "You cannot use your own code.");
      const redemptionRef = db.collection(REFERRAL_REDEMPTIONS).doc(`${tenantId}__${customerDocId}`);
      const prior = await tx.get(redemptionRef);
      if (prior.exists) {
        const used = prior.data() as ReferralRedemption;
        const usedBooking = await tx.get(db.collection(COLLECTIONS.bookings()).doc(used.bookingId));
        const usedStatus = usedBooking.exists ? String((usedBooking.data() as Booking).status) : "CANCELLED";
        if (used.status !== "redeemed" || !["CANCELLED", "EXPIRED"].includes(usedStatus)) throw new HttpsError("failed-precondition", "You have already used a friend's code.");
      }
      const earlier = await tx.get(db.collection(COLLECTIONS.bookings()).where("tenantId", "==", tenantId).where("customerId", "==", customerDocId).limit(10));
      if (earlier.docs.some((d) => !["CANCELLED", "EXPIRED"].includes(String((d.data() as Booking).status))))
        throw new HttpsError("failed-precondition", "A friend's code works on your first booking only.");
      referralToUse = { ref: redemptionRef, code };
    }

    // Membership benefit — re-validated against a FRESH read inside the
    // transaction (the race-safety guarantee: two concurrent bookings both
    // reading washesUsed and racing to consume the last credit will have one
    // transaction retried/serialized by Firestore, exactly like bay
    // assignment above — doc07 §7.5).
    let finalBreakdown = breakdown;
    let membershipWashUsed = false;
    let membershipDiscountApplied = false;
    const membershipRef = data.membershipId
      ? db.collection(COLLECTIONS.memberships()).doc(data.membershipId)
      : null;

    if (membershipRef) {
      const membershipSnap = await tx.get(membershipRef);
      if (!membershipSnap.exists) {
        throw new HttpsError("not-found", "Membership not found.");
      }
      const membership = membershipSnap.data() as Membership;
      if (membership.tenantId !== user.claims.tenantId || membership.customerId !== customerDocId) {
        throw new HttpsError("permission-denied", "Cannot use another customer's membership.");
      }
      if (membership.status !== "active" || !membership.endDate || membership.endDate < membershipDay() || membership.endDate < data.scheduledDate) {
        throw new HttpsError("failed-precondition", "Membership is not active or has expired.");
      }

      if(data.combinedReview){
        if(membership.startDate&&membership.startDate.slice(0,10)>data.scheduledDate)throw new HttpsError("failed-precondition","Membership has not started for this visit.");
        if(!membershipCoversWashService(service,membership)||!Number.isSafeInteger(membership.washesTotal)||!Number.isSafeInteger(membership.washesUsed)||membership.washesUsed<0||membership.washesUsed>=membership.washesTotal)throw new HttpsError("failed-precondition","This included wash is no longer available. Review the price again.");
      }
      const consumeWash = membershipCoversWashService(service,membership) && membership.washesUsed < membership.washesTotal;
      finalBreakdown = applyMembershipBenefit(breakdown, {
        discountPercent: membership.discountPercent,
        consumeWash,
      });
      membershipWashUsed = consumeWash;
      membershipDiscountApplied = consumeWash || finalBreakdown.membershipDiscount !== null && finalBreakdown.membershipDiscount > 0;

      if (consumeWash) {
        tx.update(membershipRef, { washesUsed: membership.washesUsed + 1, updatedAt: nowIso });
      }

      if (membershipDiscountApplied) {
        const usageRef = db.collection(SUBCOLLECTIONS.membershipUsage(data.membershipId as string)).doc();
        const usage: MembershipUsage = {
          id: usageRef.id,
          tenantId: user.claims.tenantId,
          membershipId: data.membershipId as string,
          customerId: customerDocId,
          usageType: consumeWash ? "wash" : "discount",
          jobId: jobRef.id,
          bookingId: bookingRef.id,
          valueRedeemed: consumeWash ? breakdown.subtotal : (finalBreakdown.membershipDiscount ?? 0),
          usedAt: nowIso,
        };
        tx.set(usageRef, usage);
        writeAuditLog(tx, {
          action: consumeWash ? "membership.wash_used" : "membership.discount_applied",
          entityType: "Membership",
          entityId: data.membershipId as string,
          user,
          studioId: data.studioId,
          after: {
            jobId: jobRef.id,
            bookingId: bookingRef.id,
            valueRedeemed: usage.valueRedeemed,
            // Entitlement-remaining (floored at 0): an over-total counter from a
            // refund restore is true-net use, but remaining entitlement is 0.
            washesRemaining: Math.max(
              0,
              consumeWash
                ? membership.washesTotal - (membership.washesUsed + 1)
                : membership.washesTotal - membership.washesUsed,
            ),
          },
        });
      }
    }

    if (giftToUse) {
      // The buyer already paid the full price, so this visit costs the recipient nothing.
      finalBreakdown = { ...breakdown, ...(data.combinedReview?{basePrice:0,scopeAdjustment:0}:{}), tax: 0, total: 0, subtotal: 0 };
      tx.update(giftToUse.ref, { status: "REDEEMED", redeemedBy: customerDocId, redeemedAt: nowIso, bookingId: bookingRef.id });
      writeAuditLog(tx, { action: "gift.redeemed", entityType: "Gift", entityId: giftToUse.gift.id, user, studioId: data.studioId, after: { bookingId: bookingRef.id } });
    }

    if (referralToUse) {
      // The friend's first wash: the main service is free, like a gift. Extras added below are still charged.
      finalBreakdown = { ...breakdown, tax: 0, total: 0, subtotal: 0 };
      const redemption: ReferralRedemption = { id: referralToUse.ref.id, tenantId: user.claims.tenantId, code: referralToUse.code.code, referrerId: referralToUse.code.customerId, friendId: customerDocId, bookingId: bookingRef.id, status: "redeemed", createdAt: nowIso, updatedAt: nowIso };
      tx.set(referralToUse.ref, redemption);
      writeAuditLog(tx, { action: "referral.redeemed", entityType: "Booking", entityId: bookingRef.id, user, studioId: data.studioId, after: { code: redemption.code, referrerId: redemption.referrerId, freePaise: breakdown.total } });
    }

    // Extra services ride on the same booking. Any membership benefit stays on the main service only.
    finalBreakdown = addExtrasToBreakdown(finalBreakdown, extraLines);
    const combined=data.combinedReview?(()=>{try{return reviewCombinedBooking(finalBreakdown,data.combinedReview,transportQuote,{tenantId:user.claims.tenantId,customerId:customerDocId,nowMs:Date.now()},reservedPickup!==null)}catch(e){throw new HttpsError('failed-precondition',e instanceof Error?e.message:'Review checkout again.')}})():null;
    if(combined)finalBreakdown=combined.breakdown;
    if(reservedPickup)tx.update(reservedPickup.ref,{pickupsUsed:(reservedPickup.membership.pickupsUsed??0)+1,updatedAt:nowIso});
    const lines = [{ serviceId: data.serviceId, name: customerServiceName(service.name), price: breakdown.subtotal, durationMinutes: acceptedOffer?.workingMinutes??service.estimatedDurationMinutes }, ...extraLines].map((l) => { const category = [service, ...cartExtras].find((s) => s.id === l.serviceId)?.category; return category ? { ...l, category } : l; });

    // Accepted quotes keep the existing pay path (no advance hold) until the quote advance flow ships.
    // R3: with the advance flag ON, pay-at-studio goes through the existing
    // verified PENDING hold (15 min, same sweep) - confirmed ONLY by the
    // verified advance webhook. Flag OFF: unchanged (confirmed at once).
    // A previously open customer tab cannot complete the advance path. Fail
    // before writing its booking rather than strand it in an unpayable hold.
    if (!combined && advancePaymentEnabled() && user.claims.role === "customer" &&
        (data.payMode ?? "studio") === "studio" && finalBreakdown.total > 0 &&
        acceptedOffer===null && service.priceOnRequest !== true && data.advanceFlowVersion !== 1) {
      throw new HttpsError("failed-precondition", "Online advance payments are now available. Refresh or update AutoDeck before booking so you can pay the 20% advance.");
    }
    const start = bookingStartState({ payMode: combined?"online":data.payMode, totalPaise: finalBreakdown.total, priceOnRequest: acceptedOffer===null&&service.priceOnRequest === true, nowMs: now.getTime(), advanceEnabled: advancePaymentEnabled() && user.claims.role === "customer" && acceptedOffer === null });
    // The bay is held for the work; the car itself stays until it has dried.
    const workEnds = utcToLocalDate(estimatedEndAt, config.timezone);
    const stay = carStay(stayDays([service, ...cartExtras]), data.scheduledDate, workEnds, config);
    const booking: Booking = {
      id: bookingRef.id,
      tenantId: user.claims.tenantId,
      studioId: data.studioId,
      customerId: customerDocId,
      vehicleId: data.vehicleId,
      vehicleSnapshot: {
        // Firestore rejects undefined: a field the car record lacks is stored
        // as an explicit null, same as snapshotVehicle() in lib/job-invoice.ts.
        registrationNumber: vehicle.registrationNumber ?? null,
        make: vehicle.make ?? null,
        model: vehicle.model ?? null,
        year: vehicle.year ?? null,
        color: vehicle.color ?? null,
        photoUrl: vehicle.photoUrl ?? null,
      },
      serviceId: data.serviceId,
      vehicleCategory: data.vehicleCategory,
      scheduledAt: requestedStart.toISOString(),
      scheduledDate: data.scheduledDate,
      scheduledTime: data.scheduledTime,
      estimatedEndAt: estimatedEndAt.toISOString(),
      estimatedEndDate: workEnds,
      ...(stay ? { stay } : {}),
      estimatedEndTime: utcToLocalTime(estimatedEndAt, config.timezone),
      durationMinutes: visitMinutes,
      bayId: assignedBayId,
      ...(stageReservations.length ? { bayReservationIds: stageReservations.map((r) => r.id) } : {}),
      assignedEmployeeId: null,
      status: start.status,
      payMode: combined?(combined.payment.choice==='advance20'?'studio':'online'):data.payMode ?? "studio",
      ...(combined?{combinedPayment:combined.payment,transportSnapshot:combined.transport}:{}),
      holdExpiresAt: start.holdExpiresAt,
      ...(acceptedOffer?{priceOnRequest:true,quoteStatus:"approved" as const,quoteJourneyId:data.quoteJourneyId,quoteRevision:acceptedOffer.revision,quoteScope:quoteBefore!.scope,quoteTermsVersion:acceptedOffer.termsVersion}:service.priceOnRequest === true ? { priceOnRequest: true, quoteStatus: "requested" as const } : {}),
      priceBreakdown: finalBreakdown,
      ...(lines ? { lines } : {}),
      totalAmount: finalBreakdown.total,
      membershipId: data.membershipId ?? null,
      ...(giftToUse ? { giftId: giftToUse.gift.id } : {}),
      ...(referralToUse ? { referral: { redemptionId: referralToUse.ref.id, referrerId: referralToUse.code.customerId } } : {}),
      cancelCategories: cancelCategories.filter(Boolean),
      membershipDiscountApplied,
      membershipWashUsed,
      paymentStatus: "unpaid",
      notes: data.notes ?? null,
      idempotencyKey: data.idempotencyKey,
      rescheduleCount: 0,
      ...(agreedRules ? { bookingRules: agreedRules } : {}),
      confirmedAt: start.status === "CONFIRMED" ? nowIso : null,
      cancelledAt: null,
      cancellationReason: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const job: ServiceJob = {
      ...(membershipWashUsed ? {membershipWashUsed:true} : {}),
      id: jobRef.id,
      tenantId: user.claims.tenantId,
      studioId: data.studioId,
      bookingId: bookingRef.id,
      customerId: customerDocId,
      vehicleId: data.vehicleId,
      serviceId: data.serviceId,
      bayId: assignedBayId,
      ...(stageReservations.length ? { bayReservationIds: stageReservations.map((r) => r.id), bayPlan: stageReservations.map((r) => ({ serviceId: r.serviceId, bayId: r.bayId, startAt: r.startAt, endAt: r.endAt })) } : {}),
      // The lines the customer approved become the garage's list on the job card.
      ...(acceptedOffer?.lines?.length ? { workLines: acceptedOffer.lines.map((l) => ({ kind: l.kind, label: l.label, amountPaise: l.amountPaise })) } : {}),
      assignedEmployeeId: null,
      status: "PENDING_VEHICLE",
      statusHistory: [
        {
          status: "PENDING_VEHICLE",
          changedAt: nowIso,
          changedBy: user.uid,
          notes: null,
        },
      ],
      scheduledAt: requestedStart.toISOString(),
      scheduledDate: data.scheduledDate,
      // Buffer-free — same instant as booking.estimatedEndAt above (single
      // source of truth). The turnover buffer is applied only when building
      // occupancy intervals (buildOccupiedInterval), never stored here.
      estimatedEndAt: estimatedEndAt.toISOString(),
      estimatedEndDate: workEnds,
      ...(stay ? { stay } : {}),
      estimatedDurationMinutes: visitMinutes,
      studioNotes: data.notes ?? null,
      additionalWorkDelta: 0,
      ...(combined?{combinedPayment:combined.payment,transportSnapshot:combined.transport}:{}),
      priceBreakdown: finalBreakdown, // same snapshot already computed for the booking — not recomputed
      ...(lines ? { lines } : {}),
      totalAmount: finalBreakdown.total,
      paymentStatus: "unpaid",
      isWalkIn: false,
      createdAt: nowIso,
      updatedAt: nowIso,
      sealedAt: null,
    };

    if(acceptedOffer){
      const receipt=freezeConsultQuoteApproval({version:1,bookingId:bookingRef.id,jobId:jobRef.id,tenantId:booking.tenantId,customerId:customerDocId,quotedTotalPaise:booking.totalAmount,pickupFeePaise:finalBreakdown.pickupFee??0,dropFeePaise:finalBreakdown.dropFee??0,quotedAt:nowIso},customerDocId,nowIso);
      tx.create(db.collection(COLLECTIONS.consultQuoteApprovals()).doc(receipt.quoteHash),receipt);
      Object.assign(booking,{consultQuoteApproval:{quoteHash:receipt.quoteHash}});
    }
    if(quoteRef){
      // The customer booked the slot for the price they said yes to: this closes the quote on its timeline.
      const history=[...(quoteBefore!.history??[]),{at:Date.now(),by:"customer" as const,event:"record_booking" as const}].slice(-QUOTE_HISTORY_LIMIT);
      tx.update(quoteRef,{phase:"visit_booked",bookingId:bookingRef.id,version:quoteBefore!.version+1,history});
      writeAuditLog(tx,{action:"serviceQuote.record_booking",entityType:"ServiceQuote",entityId:quoteRef.id,user,studioId:quoteBefore!.studioId,before:{phase:quoteBefore!.phase,version:quoteBefore!.version},after:{phase:"visit_booked",version:quoteBefore!.version+1,bookingId:bookingRef.id,customerId:quoteBefore!.customerId}});
    }
    if(combined?.transport&&data.combinedReview?.transport&&transportRef){
      const t=combined.transport,input=data.combinedReview.transport;
      tx.update(transportRef,{consumedAt:nowIso,bookingId:bookingRef.id});
      tx.create(db.collection(COLLECTIONS.pickupRequests()).doc(bookingRef.id),{
        id:bookingRef.id,tenantId:booking.tenantId,studioId:booking.studioId,bookingId:bookingRef.id,customerId:customerDocId,
        kind:t.kind,address:input.address,preferredTime:'',requestedPickupTime:input.requestedPickupTime??'',requestedDropTime:'',note:'',
        quoteId:t.quoteId,roadMeters:t.legs.reduce((n,l)=>n+l.roadMeters,0),distanceKm:pickupRoadKmForDisplay(t.legs.reduce((n,l)=>n+l.roadMeters,0)),
        feePaise:t.feePaise,legs:t.legs,pickupFeePaise:t.pickupFeePaise,dropFeePaise:t.dropFeePaise,feeBilled:true,billingVersion:2,
        ...(reservedPickup?{memberMembershipId:reservedPickup.ref.id,memberBenefitState:'reserved',memberBenefitReservedAt:nowIso}:{}),
        status:'REQUESTED',staffNote:'',agreedPickupAt:null,agreedDropAt:null,createdAt:nowIso,updatedAt:nowIso,
      });
    }
    tx.set(bookingRef, booking);
    tx.set(jobRef, job);
    tx.set(intentRef, {
      bookingId: bookingRef.id,
      customerId: customerDocId,
      tenantId: user.claims.tenantId,
      combinedIdentity,
      createdAt: nowIso,
    });
    // Write the bay lock read above — this is what actually forces Firestore
    // to detect a conflict and retry a genuinely concurrent second caller
    // that also read this same (pre-assignment) lock version for the same
    // bay, so its retry re-evaluates occupancy against this job's now-
    // committed data instead of stale empty data.
    tx.set(bayLockRef, { lastAssignedAt: nowIso });
    writeBayTypeLocks(tx, typeLocks, nowIso);
    for (const l of stageBayLocks) tx.set(l, { lastAssignedAt: nowIso });
    // Every stage reservation is created in this same commit: all of them with the booking and job, or none.
    createBayReservations(tx, db, stageReservations);
    writeAuditLog(tx, {
      action: "booking.created",
      entityType: "Booking",
      entityId: bookingRef.id,
      user,
      studioId: data.studioId,
      after: {
        id: bookingRef.id,
        serviceId: data.serviceId,
        scheduledAt: requestedStart.toISOString(),
        bayId: assignedBayId,
        totalAmount: finalBreakdown.total,
        status: start.status,
      },
      ...(onBehalfCustomerId ? { metadata: { onBehalfOf: onBehalfCustomerId } } : {}),
    });

    return { booking };
  }, { maxAttempts: 10 });

  return result;
});
