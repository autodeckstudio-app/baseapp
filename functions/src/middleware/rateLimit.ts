import { HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import type { AuthorizedUser, UserRole } from "@autodeck/auth";
import { COLLECTIONS } from "@autodeck/database";

/**
 * Fixed-window, per-uid+action abuse counters. Server-side only â no paid
 * service, no scheduler. Windows are never physically deleted; a doc past
 * its window is simply overwritten on next use (see design note in Phase
 * 3D HANDOFF: "expired windows can be overwritten/reused safely").
 */
export type RateLimitAction =
  | "work.record"
  | "customer.claimIssue"
  | "customer.claim"
  | "read.jobs"
  | "quote.create" | "quote.update" | "quote.list"
  | "auth.setupProfile"
  | "auth.pinSignIn"
  | "employee.setPin"
  | "auth.resolveClaims"
  | "booking.create"
  | "booking.cancel"
  | "booking.adminCancel"
  | "booking.removeService"
  | "booking.settleFee"
  | "booking.purgeTest"
  | "office.records"
  | "office.removeRecords"
  | "booking.quote"
  | "quote.draft"
  | "customer.message"
  | "review.reply"
  | "office.alertDone"
  | "message.toOffice"
  | "message.read"
  | "booking.quoteRespond"
  | "booking.reschedule"
  | "booking.rescheduleRequest"
  | "booking.noshow"
  | "job.walkinCreate"
  | "job.walkinCancel"
  | "job.cancel"
  | "job.payLater"
  | "job.settleMembershipCovered"
  | "job.reportDelay"
  | "job.advanceStatus"
  | "job.assignBay"
  | "approval.create"
  | "approval.respond"
  | "approval.cancel"
  | "payment.initiate"
  | "payment.createOrder"
  | "payment.verify"
  | "payment.confirmMock"
  | "payment.confirmManual"
  | "payment.refund"
  | "payment.recordManual"
  | "membership.purchase"
  | "membership.upgrade"
  | "membership.confirmPayment"
  | "membership.walkin"
  | "membership.activate"
  | "membership.cancel"
  | "membership.planCreate"
  | "membership.planUpdate"
  | "membership.planSetActive"
  | "membership.refreshRecord"
  | "membership.refreshRestore"
  | "service.create"
  | "service.update"
  | "service.setActive"
  | "studio.updateSettings"
  | "studio.bookingRules"
  | "booking.askNewTime"
  | "booking.earlyDrop"
  | "studio.upsertBay"
  | "studio.addHoliday"
  | "vehicle.photoUpload"
  | "customer.licenseUpload"
  | "booking.review"
  | "studio.removeHoliday"
  | "employee.documentUpload"
  | "employee.documentRead"
  | "employee.documentReview"
  | "employee.add"
  | "employee.updateRole"
  | "employee.deactivate"
  | "attendance.checkIn"
  | "attendance.checkOut"
  | "attendance.break"
  | "attendance.mark"
  | "attendance.readStudio"
  | "attendance.readEmployee"
  | "staff.people"
  | "staff.pay"
  | "staff.ask"
  | "employee.update"
  | "job.assign"
  | "expense.create"
  | "expense.update"
  | "expense.delete"
  | "expense.read"
  | "inventory.create"
  | "inventory.update"
  | "inventory.txn"
  | "inventory.read"
  | "paper.submit"
  | "paper.review"
  | "file.read"
  | "paper.update"
  | "paper.read"
  | "dailyClose.perform"
  | "dailyClose.read"
  | "gallery.create"
  | "gallery.update"
  | "gallery.delete"
  | "gallery.read"
  | "office.dashboard"
  | "office.queue"
  | "office.report"
  | "office.accountantMoney"
  | "telemetry.webVital"
  | "carList.read"
  | "carList.decide"
  | "vehicle.create"
  | "customer.walkin"
  | "customer.update"
  | "account.deletion"
  | "account.deletion.cancel"
  | "pickup.request"
  | "pickup.quote"
  | "gift.create"
  | "gift.redeem"
  | "gift.read"
  | "gift.admin"
  | "store.read"
  | "store.order"
  | "store.admin"
  | "carReport.manage"
  | "referral.read"
  | "pickup.update"
  | "vehicle.update"
  | "vehicle.archive"
  | "vehicle.delete"
  | "vehicle.restore"
  | "protection.create"
  | "protection.update"
  | "invoice.void"
  | "inspection.start"
  | "inspection.update"
  | "inspection.finalize"
  | "inspection.photoUpload"
  | "warranty.certificateUpload"
  | "warranty.certificateRead"
  | "adminApproval.request"
  | "adminApproval.respond"
  | "read.availability"
  | "read.studioInfo"
  | "read.catalogue"
  | "read.calculatePrice"
  | "read.studioJobs"
  | "read.myMemberships"
  | "read.membershipPlans"
  | "read.membershipUsage"
  | "notification.markRead"
  | "read.customerNotifications"
  | "read.myInvoice";

interface RateLimitConfig {
  limit: number;
  windowMs: number;
}

// CRITICAL mutations: tight windows for customer-facing/public-risk actions;
// looser windows for studio/admin-only actions performed by trusted staff at
// realistic business throughput (a busy front desk can process many jobs per
// minute â see Phase 3D HANDOFF: raised after the emulator suite proved the
// initial studio/admin limits blocked legitimate rapid sequential usage).
// MODERATE reads: looser windows still. Deliberately NOT applied to every
// callable â see Phase 3D HANDOFF audit (LOW-tier: health, onAuditLogCreated
// trigger, and the two zero-caller expireStale* ops functions are left
// unlimited; unauthenticated requests are already rejected by extractUser
// before any rate-limit code runs). Phase 5B P1-13 hardening review (Batch
// 4) found health.ts's extractUser/assertRole check had gone missing
// entirely â it was fixed there specifically to make this LOW-tier
// assumption true again, not weakened.
const RATE_LIMITS: Record<RateLimitAction, RateLimitConfig> = {
  "work.record": {limit:60,windowMs:60_000},
  "customer.claimIssue": { limit: 30, windowMs: 3_600_000 },
  "customer.claim": { limit: 10, windowMs: 600_000 },
  "read.jobs": {limit:60,windowMs:60_000},
  "quote.create": {limit:10,windowMs:60_000},
  "quote.update": {limit:20,windowMs:60_000},
  "quote.list": {limit:30,windowMs:60_000},
  "auth.setupProfile": { limit: 10, windowMs: 60_000 },
  // Counted per mobile number and per network address, on top of the 5-try PIN lock.
  "auth.pinSignIn": { limit: 20, windowMs: 600_000 },
  "employee.setPin": { limit: 20, windowMs: 60_000 },
  "auth.resolveClaims": { limit: 20, windowMs: 60_000 },
  "booking.create": { limit: 10, windowMs: 60_000 },
  "booking.cancel": { limit: 10, windowMs: 60_000 },
  "booking.removeService": { limit: 20, windowMs: 60_000 },
  "booking.adminCancel": { limit: 20, windowMs: 60_000 },
  "booking.settleFee": { limit: 30, windowMs: 60_000 },
  "office.records": { limit: 20, windowMs: 60_000 },
  "office.removeRecords": { limit: 20, windowMs: 60_000 },
  "booking.purgeTest": { limit: 5, windowMs: 60_000 },
  "booking.quote": { limit: 60, windowMs: 60_000 },
  "quote.draft": { limit: 60, windowMs: 60_000 },
  "customer.message": { limit: 30, windowMs: 60_000 },
  "review.reply": { limit: 30, windowMs: 60_000 },
  "office.alertDone": { limit: 60, windowMs: 60_000 },
  "message.toOffice": { limit: 10, windowMs: 60_000 },
  "message.read": { limit: 60, windowMs: 60_000 },
  "booking.quoteRespond": { limit: 20, windowMs: 60_000 },
  "booking.reschedule": { limit: 10, windowMs: 60_000 },
  "booking.rescheduleRequest": { limit: 10, windowMs: 60_000 },
  "booking.noshow": { limit: 10, windowMs: 60_000 },
  "job.walkinCreate": { limit: 60, windowMs: 60_000 },
  "job.walkinCancel": { limit: 30, windowMs: 60_000 },
  "job.cancel": { limit: 30, windowMs: 60_000 },
  "job.payLater": { limit: 30, windowMs: 60_000 },
  "job.settleMembershipCovered": { limit: 60, windowMs: 60_000 },
  "job.reportDelay": { limit: 10, windowMs: 60_000 },
  "job.advanceStatus": { limit: 60, windowMs: 60_000 },
  "job.assignBay": { limit: 60, windowMs: 60_000 },
  "approval.create": { limit: 60, windowMs: 60_000 },
  "approval.respond": { limit: 30, windowMs: 60_000 },
  "approval.cancel": { limit: 60, windowMs: 60_000 },
  "payment.initiate": { limit: 10, windowMs: 60_000 },
  "payment.createOrder": { limit: 10, windowMs: 60_000 },
  "payment.verify": { limit: 20, windowMs: 60_000 },
  "payment.confirmMock": { limit: 60, windowMs: 60_000 },
  "payment.confirmManual": { limit: 60, windowMs: 60_000 },
  "payment.refund": { limit: 30, windowMs: 60_000 },
  "payment.recordManual": { limit: 60, windowMs: 60_000 },
  "membership.purchase": { limit: 5, windowMs: 60_000 },
  "membership.upgrade": { limit: 5, windowMs: 60_000 },
  "membership.confirmPayment": { limit: 30, windowMs: 60_000 },
  "membership.walkin": { limit: 30, windowMs: 60_000 },
  "membership.activate": { limit: 60, windowMs: 60_000 },
  "membership.cancel": { limit: 60, windowMs: 60_000 },
  "membership.planCreate": { limit: 30, windowMs: 60_000 },
  "membership.planUpdate": { limit: 60, windowMs: 60_000 },
  "membership.planSetActive": { limit: 60, windowMs: 60_000 },
  "membership.refreshRecord": { limit: 30, windowMs: 60_000 },
  "membership.refreshRestore": { limit: 30, windowMs: 60_000 },
  "vehicle.photoUpload": { limit: 20, windowMs: 60_000 },
  "customer.licenseUpload": { limit: 20, windowMs: 60_000 },
  "booking.review": { limit: 10, windowMs: 60_000 },
  "service.create": { limit: 60, windowMs: 60_000 },
  "service.update": { limit: 60, windowMs: 60_000 },
  "service.setActive": { limit: 60, windowMs: 60_000 },
  "studio.updateSettings": { limit: 30, windowMs: 60_000 },
  "booking.askNewTime": { limit: 20, windowMs: 60_000 },
  "booking.earlyDrop": { limit: 20, windowMs: 60_000 },
  "studio.bookingRules": { limit: 30, windowMs: 60_000 },
  "studio.upsertBay": { limit: 60, windowMs: 60_000 },
  "studio.addHoliday": { limit: 60, windowMs: 60_000 },
  "studio.removeHoliday": { limit: 60, windowMs: 60_000 },
  "employee.documentUpload": {limit:6,windowMs:60_000},
  "employee.documentRead": {limit:120,windowMs:60_000},
  "employee.documentReview": {limit:30,windowMs:60_000},
  "employee.add": { limit: 30, windowMs: 60_000 },
  "attendance.checkIn": { limit: 30, windowMs: 60_000 },
  "attendance.checkOut": { limit: 30, windowMs: 60_000 },
  "attendance.break": { limit: 60, windowMs: 60_000 },
  "attendance.mark": { limit: 60, windowMs: 60_000 },
  "attendance.readStudio": { limit: 120, windowMs: 60_000 },
  "attendance.readEmployee": { limit: 120, windowMs: 60_000 },
  "staff.people": { limit: 120, windowMs: 60_000 },
  "staff.pay": { limit: 60, windowMs: 60_000 },
  "staff.ask": { limit: 40, windowMs: 60_000 },
  "employee.update": { limit: 60, windowMs: 60_000 },
  "job.assign": { limit: 60, windowMs: 60_000 },
  "expense.create": { limit: 30, windowMs: 60_000 },
  "expense.update": { limit: 30, windowMs: 60_000 },
  "expense.delete": { limit: 30, windowMs: 60_000 },
  "expense.read": { limit: 120, windowMs: 60_000 },
  "inventory.create": { limit: 30, windowMs: 60_000 },
  "inventory.update": { limit: 30, windowMs: 60_000 },
  "inventory.txn": { limit: 60, windowMs: 60_000 },
  "inventory.read": { limit: 120, windowMs: 60_000 },
  "paper.submit": { limit: 30, windowMs: 60_000 },
  "paper.review": { limit: 30, windowMs: 60_000 },
  "file.read": { limit: 60, windowMs: 60_000 },
  "paper.update": { limit: 30, windowMs: 60_000 },
  "paper.read": { limit: 120, windowMs: 60_000 },
  "dailyClose.perform": { limit: 30, windowMs: 60_000 },
  "dailyClose.read": { limit: 120, windowMs: 60_000 },
  "gallery.create": { limit: 30, windowMs: 60_000 },
  "gallery.update": { limit: 30, windowMs: 60_000 },
  "gallery.delete": { limit: 30, windowMs: 60_000 },
  "gallery.read": { limit: 120, windowMs: 60_000 },
  "office.dashboard": { limit: 120, windowMs: 60_000 },
  "office.queue": { limit: 120, windowMs: 60_000 },
  "office.report": { limit: 60, windowMs: 60_000 },
  "office.accountantMoney": { limit: 60, windowMs: 60_000 },
  "telemetry.webVital": { limit: 120, windowMs: 60_000 }, // a handful of metrics per page view
  "employee.updateRole": { limit: 60, windowMs: 60_000 },
  "employee.deactivate": { limit: 30, windowMs: 60_000 },
  "carList.read": { limit: 60, windowMs: 60_000 },
  "carList.decide": { limit: 60, windowMs: 60_000 },
  "vehicle.create": { limit: 20, windowMs: 60_000 },
  "customer.walkin": { limit: 30, windowMs: 60_000 },
  "customer.update": { limit: 60, windowMs: 60_000 },
  "account.deletion": { limit: 5, windowMs: 60_000 },
  "account.deletion.cancel": { limit: 5, windowMs: 60_000 },
  "pickup.request": { limit: 10, windowMs: 60_000 },
  "pickup.quote": { limit: 20, windowMs: 60_000 },
  "gift.create": { limit: 5, windowMs: 60_000 },
  "gift.redeem": { limit: 10, windowMs: 60_000 },
  "gift.read": { limit: 60, windowMs: 60_000 },
  "gift.admin": { limit: 60, windowMs: 60_000 },
  "store.read": { limit: 60, windowMs: 60_000 },
  "store.order": { limit: 10, windowMs: 60_000 },
  "store.admin": { limit: 60, windowMs: 60_000 },
  "carReport.manage": { limit: 20, windowMs: 60_000 },
  "referral.read": { limit: 30, windowMs: 60_000 },
  "pickup.update": { limit: 60, windowMs: 60_000 },
  "vehicle.update": { limit: 30, windowMs: 60_000 },
  "vehicle.archive": { limit: 20, windowMs: 60_000 },
  "vehicle.delete": { limit: 10, windowMs: 60_000 },
  "vehicle.restore": { limit: 20, windowMs: 60_000 },
  "protection.create": { limit: 60, windowMs: 60_000 },
  "protection.update": { limit: 60, windowMs: 60_000 },
  "invoice.void": { limit: 30, windowMs: 60_000 },
  "inspection.start": { limit: 30, windowMs: 60_000 },
  "inspection.update": { limit: 120, windowMs: 60_000 }, // many small checklist edits per session
  "inspection.finalize": { limit: 30, windowMs: 60_000 },
  "inspection.photoUpload": { limit: 60, windowMs: 60_000 }, // several photos per intake
  "warranty.certificateUpload": { limit: 30, windowMs: 60_000 },
  "warranty.certificateRead": { limit: 60, windowMs: 60_000 },
  "adminApproval.request": { limit: 30, windowMs: 60_000 },
  "adminApproval.respond": { limit: 60, windowMs: 60_000 },
  "read.availability": { limit: 120, windowMs: 60_000 },
  "read.studioInfo": { limit: 60, windowMs: 60_000 },
  "read.catalogue": { limit: 120, windowMs: 60_000 },
  "read.customerNotifications": { limit: 60, windowMs: 60_000 },
  "read.myInvoice": { limit: 30, windowMs: 60_000 },
  "read.calculatePrice": { limit: 120, windowMs: 60_000 },
  "read.studioJobs": { limit: 120, windowMs: 60_000 },
  "read.myMemberships": { limit: 120, windowMs: 60_000 },
  "read.membershipPlans": { limit: 120, windowMs: 60_000 },
  "read.membershipUsage": { limit: 120, windowMs: 60_000 },
  "notification.markRead": { limit: 120, windowMs: 60_000 },
};

interface RateLimitSubject {
  uid: string;
  tenantId: string | null;
  role: UserRole | null;
}

/** Builds a rate-limit subject from an already-authorized user (the common case). */
export function subjectFrom(user: AuthorizedUser): RateLimitSubject {
  return { uid: user.uid, tenantId: user.claims.tenantId, role: user.claims.role };
}

function friendlyMessage(role: UserRole | null): string {
  if (role === "studio") return "Too many attempts. Please wait before trying again.";
  if (role === "admin") return "Too many requests. Please try again shortly.";
  return "Too many attempts. Please wait and try again.";
}

/**
 * Atomically checks and increments a per-uid+action fixed-window counter.
 * Throws HttpsError("resource-exhausted", ...) when the limit is exceeded â
 * fails closed (any Firestore error propagates as a thrown error, denying
 * the request rather than silently allowing it through).
 *
 * Deliberately its own short transaction, run BEFORE any business-logic
 * transaction, rather than nested inside one: the callable's business
 * transaction may retry for reasons unrelated to this caller (e.g. bay
 * contention from a different user), and nesting would risk re-incrementing
 * the counter once per internal retry instead of once per actual request.
 */
export async function enforceRateLimit(subject: RateLimitSubject, action: RateLimitAction, times = 1): Promise<void> {
  const { windowMs } = RATE_LIMITS[action];
  const limit = RATE_LIMITS[action].limit * times;
  const db = getFirestore();
  const key = `${subject.tenantId ?? "_"}__${subject.uid}__${action}`;
  const ref = db.collection(COLLECTIONS.rateLimits()).doc(key);
  const now = Date.now();

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const state = snap.exists ? (snap.data() as { windowStart: number; count: number }) : null;

    if (!state || now - state.windowStart >= windowMs) {
      tx.set(ref, { windowStart: now, count: 1 });
      return;
    }

    if (state.count >= limit) {
      throw new HttpsError("resource-exhausted", friendlyMessage(subject.role));
    }

    tx.update(ref, { count: state.count + 1 });
  });
}

/** How much more than one visitor a whole network address may send. */
const NETWORK_TIMES = 10;

interface PublicRequest { headers?: Record<string, unknown>; ip?: string | undefined }

/** The address a signed-out caller claims, and the one the nearest server saw. Only the second is not the caller's word. */
export function callerAddresses(req: PublicRequest | undefined): { claimed: string; seen: string } {
  const chain = String(req?.headers?.["x-forwarded-for"] ?? req?.ip ?? "").split(",").map((x) => x.trim()).filter(Boolean);
  return { claimed: chain[0] ?? "anon", seen: chain[chain.length - 1] ?? "anon" };
}

/**
 * Rate limit for callers who are not signed in. The first address in x-forwarded-for can be
 * made up by the caller, so on its own a new made-up address would start a new count each time.
 * The address our side recorded (the last one) therefore has its own, larger ceiling. It is
 * larger because many visitors can share one address (mobile networks, a proxy).
 */
export async function enforcePublicRateLimit(req: PublicRequest | undefined, action: RateLimitAction): Promise<void> {
  const { claimed, seen } = callerAddresses(req);
  if (seen !== claimed) await enforceRateLimit({ uid: `network:${seen}`, tenantId: "public", role: null }, action, NETWORK_TIMES);
  await enforceRateLimit({ uid: `ip:${claimed}`, tenantId: "public", role: null }, action);
}
