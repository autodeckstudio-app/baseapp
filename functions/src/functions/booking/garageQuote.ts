import { assertNotOnQuoteRecord } from "../../lib/inspection-quote.js";
// Garage quotation (owner flow, 2 Dec 2026).
//   submitQuoteDraft  staff (or office) fill parts and labour lines and the findings on an inspection job.
//   decideQuoteDraft  the office sends the exact revision to the customer (price = sum of lines, tax added by
//                     the shared pricing engine via applyBookingQuote) or returns it to staff with a note.
// The customer then approves with the existing respondToBookingQuote, which unlocks Start work.
// Drafts live in quoteDrafts/{bookingId}: staff/office read only, so unapproved prices never reach the customer.
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { z } from "zod";
import { quoteDraftProblem, quoteDraftSubtotal, QUOTE_LINE_LIMIT, QUOTE_LABEL_MAX, QUOTE_FINDINGS_MAX, QUOTE_LINE_MAX_PAISE } from "@autodeck/core";
import type { Booking, QuoteDraft, SentQuote, ServiceJob } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { assertWritesPrices } from "../../lib/roster.js";
import { extractUser, assertRole, assertTenant, assertStudio } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { applyBookingQuote } from "./setBookingQuote.js";
import { answerBookingQuote } from "./respondToBookingQuote.js";

const options = { region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() } as const;
const id = z.string().min(1).max(128);
const line = z.object({
  kind: z.enum(["part", "labour"]),
  label: z.string().min(1).max(QUOTE_LABEL_MAX),
  amountPaise: z.number().int().min(1).max(QUOTE_LINE_MAX_PAISE),
}).strict();

const submitSchema = z.object({
  bookingId: id,
  /** 0 for the first submit, otherwise the revision staff last saw. */
  expectedRevision: z.number().int().min(0),
  lines: z.array(line).min(1).max(QUOTE_LINE_LIMIT),
  findings: z.string().min(1).max(QUOTE_FINDINGS_MAX),
}).strict();

const decideSchema = z.object({
  bookingId: id,
  revision: z.number().int().min(1),
  decision: z.enum(["send", "return"]),
  note: z.string().max(500).optional(),
}).strict();

const JOB_STATUSES_OPEN_FOR_QUOTE = new Set(["VEHICLE_RECEIVED", "STANDBY", "PENDING_VEHICLE"]);

export const submitQuoteDraft = onCall(options, async (request) => {
  const user = extractUser(request);
  assertRole(user, "studio", "admin");
  const data = validate(submitSchema, request.data);
  const lines = data.lines.map((l) => ({ kind: l.kind, label: l.label.trim(), amountPaise: l.amountPaise }));
  const findings = data.findings.trim();
  const problem = quoteDraftProblem(lines, findings);
  if (problem) throw new HttpsError("invalid-argument", problem);
  await enforceRateLimit(subjectFrom(user), "quote.draft");
  await assertWritesPrices(user);
  const db = getFirestore();
  const bookingRef = db.collection(COLLECTIONS.bookings()).doc(data.bookingId);
  const draftRef = db.collection(COLLECTIONS.quoteDrafts()).doc(data.bookingId);
  return db.runTransaction(async (tx) => {
    const [bSnap, dSnap, jobs] = await Promise.all([
      tx.get(bookingRef),
      tx.get(draftRef),
      tx.get(db.collection(COLLECTIONS.jobs()).where("bookingId", "==", data.bookingId).limit(2)),
    ]);
    if (!bSnap.exists) throw new HttpsError("not-found", "Booking not found.");
    const b = bSnap.data() as Booking;
    assertNotOnQuoteRecord(b);
    assertTenant(user, b.tenantId);
    assertStudio(user, b.studioId, "Booking");
    if (b.priceOnRequest !== true) throw new HttpsError("failed-precondition", "This job has a fixed price. No quotation is needed.");
    if (b.quoteStatus === "approved") throw new HttpsError("failed-precondition", "The customer already approved the quote.");
    if (b.status === "CANCELLED" || b.status === "COMPLETED" || b.status === "EXPIRED") throw new HttpsError("failed-precondition", "This booking is closed.");
    if (jobs.size !== 1) throw new HttpsError("failed-precondition", "The linked job needs office review.");
    const job = jobs.docs[0]!.data() as ServiceJob;
    if (job.bookingId !== b.id || job.tenantId !== b.tenantId || !JOB_STATUSES_OPEN_FOR_QUOTE.has(job.status))
      throw new HttpsError("failed-precondition", "Work has started on this job. Ask the office to change the price.");
    const current = dSnap.exists ? (dSnap.data() as QuoteDraft) : null;
    if ((current?.revision ?? 0) !== data.expectedRevision)
      throw new HttpsError("aborted", "Someone else updated this quotation. Reopen the job and check it.");
    if (current?.state === "sent" && b.quoteStatus === "quoted")
      throw new HttpsError("failed-precondition", "The customer is reviewing this quote. Ask the office to change it.");
    const nowIso = new Date().toISOString();
    const draft: QuoteDraft = {
      id: b.id, tenantId: b.tenantId, studioId: b.studioId, bookingId: b.id, jobId: job.id, customerId: b.customerId,
      revision: data.expectedRevision + 1, state: "with_office", lines, findings,
      submittedBy: user.uid, submittedAt: nowIso, returnNote: null, decidedBy: null, decidedAt: null, updatedAt: nowIso,
    };
    tx.set(draftRef, draft);
    writeAuditLog(tx, {
      action: "quote.draft_submitted", entityType: "Booking", entityId: b.id, user, studioId: b.studioId,
      before: current ? { revision: current.revision, state: current.state, subtotal: quoteDraftSubtotal(current.lines) } : null,
      after: { revision: draft.revision, state: draft.state, subtotal: quoteDraftSubtotal(lines), lines: lines.length },
    });
    return { bookingId: b.id, revision: draft.revision, state: draft.state };
  });
});

export const decideQuoteDraft = onCall(options, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin");
  const data = validate(decideSchema, request.data);
  if (data.decision === "return" && !data.note?.trim()) throw new HttpsError("invalid-argument", "Say what staff should change.");
  await enforceRateLimit(subjectFrom(user), "quote.draft");
  const db = getFirestore();
  const draftRef = db.collection(COLLECTIONS.quoteDrafts()).doc(data.bookingId);
  return db.runTransaction(async (tx) => {
    const dSnap = await tx.get(draftRef);
    if (!dSnap.exists) throw new HttpsError("not-found", "No quotation from staff for this booking.");
    const draft = dSnap.data() as QuoteDraft;
    assertTenant(user, draft.tenantId);
    if (draft.revision !== data.revision) throw new HttpsError("aborted", "Staff changed this quotation. Review the new version.");
    if (draft.state !== "with_office") throw new HttpsError("failed-precondition", "This quotation was already decided.");
    const nowIso = new Date().toISOString();
    if (data.decision === "return") {
      const bSnap = await tx.get(db.collection(COLLECTIONS.bookings()).doc(data.bookingId));
      const b = bSnap.data() as Booking | undefined;
      if (!b || b.tenantId !== draft.tenantId) throw new HttpsError("not-found", "Booking not found.");
      assertNotOnQuoteRecord(b);
      tx.update(draftRef, { state: "returned", returnNote: data.note!.trim(), decidedBy: user.uid, decidedAt: nowIso, updatedAt: nowIso });
      writeAuditLog(tx, { action: "quote.draft_returned", entityType: "Booking", entityId: data.bookingId, user, studioId: draft.studioId, before: { state: draft.state, revision: draft.revision }, after: { state: "returned", revision: draft.revision } });
      return { bookingId: data.bookingId, state: "returned" as const };
    }
    const sentQuote: SentQuote = { revision: draft.revision, lines: draft.lines, findings: draft.findings, sentAt: nowIso };
    await applyBookingQuote(tx, user, { bookingId: data.bookingId, basePricePaise: quoteDraftSubtotal(draft.lines) }, {
      extra: { sentQuote },
      afterWrite: () => {
        tx.update(draftRef, { state: "sent", returnNote: null, decidedBy: user.uid, decidedAt: nowIso, updatedAt: nowIso });
        writeAuditLog(tx, { action: "quote.draft_sent", entityType: "Booking", entityId: data.bookingId, user, studioId: draft.studioId, before: { state: draft.state, revision: draft.revision }, after: { state: "sent", revision: draft.revision, subtotal: quoteDraftSubtotal(draft.lines) } });
      },
    });
    return { bookingId: data.bookingId, state: "sent" as const };
  });
});

const officeAnswerSchema = z.object({
  bookingId: id,
  expectedTotalPaise: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  expectedUpdatedAt: z.string().min(1),
  decision: z.enum(["approved", "declined"]),
  channel: z.enum(["phone", "whatsapp", "in_person"]),
  note: z.string().trim().min(3).max(300),
}).strict();

/** Office records the customer's yes or no for a customer who is not on the app (phone, WhatsApp, at the counter). */
export const officeAnswerQuote = onCall(options, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin");
  const data = validate(officeAnswerSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "booking.quoteRespond");
  const db = getFirestore();
  const ref = db.collection(COLLECTIONS.bookings()).doc(data.bookingId);
  await db.runTransaction(async (tx) => {
    const b = (await tx.get(ref)).data() as Booking | undefined;
    if (!b) throw new HttpsError("not-found", "Booking not found.");
    assertNotOnQuoteRecord(b);
    assertTenant(user, b.tenantId);
    if (!b.priceOnRequest || ["CANCELLED", "COMPLETED", "EXPIRED"].includes(b.status)) throw new HttpsError("failed-precondition", "This booking is not open for a price answer.");
    await answerBookingQuote(db, tx, ref, b, b.customerId, data, user, { channel: data.channel, note: data.note });
  });
  return { bookingId: data.bookingId, decision: data.decision };
});
