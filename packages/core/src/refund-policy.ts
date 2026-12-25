/**
 * Refund rules the owner approved on 13 Dec 2026 (refund design doc, rules A to E).
 * One place for the numbers; Terms, screens and functions read from here.
 *
 * A. No-show on a paid booking (owner, 25 Dec 2026): what was paid is not refunded, unless the admin decides otherwise.
 *    Bookings paid before the customer was told this (no noShowRule on the booking) keep the earlier promise:
 *    the studio keeps 20% of the service price, the rest and unused pickup and drop are refunded.
 * B. Every refund is approved by an admin. Nothing refunds on its own.
 * C. A refund above Rs 5,000 waits in Refunds until the admin confirms it again with a typed note
 *    (owner, 23 Dec 2026: only the admin approves refunds, so the second step is the same role, not a second person).
 * D. A refund is started within 2 working days of approval (Monday to Friday, IST).
 * E. Customers ask for a refund by calling or messaging the studio on WhatsApp, not in the app.
 * Money is held in paise as integers. Nothing here moves money.
 */
export const NO_SHOW_RETAIN_PERCENT = 20;
export const SECOND_APPROVAL_ABOVE_PAISE = 500_000;
export const REFUND_START_WORKING_DAYS = 2;
export const REFUND_REQUEST_CHANNEL = "call_or_whatsapp" as const;
/** Who created a refund request when no person did (a capture returned automatically for a booking that was already cancelled). */
export const SYSTEM_REFUND_ACTOR = "system";

/** Share of the service price kept on a no-show (rule A). Rounded to the nearest paisa; never more than the service price. */
export function noShowRetainedPaise(servicePaise: number): number {
  if (!Number.isInteger(servicePaise) || servicePaise <= 0) return 0;
  return Math.min(servicePaise, Math.round((servicePaise * NO_SHOW_RETAIN_PERCENT) / 100));
}

/** Rule C: a person-made refund above the threshold waits for a second confirmation. Automatic system returns do not. */
export function needsSecondApproval(amountPaise: number, createdBy: string): boolean {
  return createdBy !== SYSTEM_REFUND_ACTOR && amountPaise > SECOND_APPROVAL_ABOVE_PAISE;
}

/**
 * Rule C on a visit paid in parts (20% now, balance later): each payment gets its own refund
 * request, but the limit is checked against the booking's total return. Never below the request itself.
 */
export function secondApprovalBasisPaise(requestPaise: number, bookingReturnPaise: number | null | undefined): number {
  return Number.isSafeInteger(bookingReturnPaise) && (bookingReturnPaise as number) > requestPaise ? (bookingReturnPaise as number) : requestPaise;
}

/** Rule C: the confirmation always comes from a signed-in person, never from the system itself. */
export function canConfirmLargeRefund(approverUid: string): boolean {
  return !!approverUid && approverUid !== SYSTEM_REFUND_ACTOR;
}

const IST_OFFSET_MS = 330 * 60_000;
function istDay(ms: number): number { return new Date(ms + IST_OFFSET_MS).getUTCDay(); }

/** Rule D: the latest time a refund approved at `fromIso` should be started. Counts Monday to Friday in IST; the deadline is the end of that working day. */
export function refundStartDeadline(fromIso: string, workingDays: number = REFUND_START_WORKING_DAYS): string {
  const from = Date.parse(fromIso);
  if (!Number.isFinite(from)) throw new Error("refundStartDeadline needs an ISO time");
  // Start of the IST day of `from`, expressed in UTC ms.
  const istMidnight = Math.floor((from + IST_OFFSET_MS) / 86_400_000) * 86_400_000 - IST_OFFSET_MS;
  let day = istMidnight;
  let left = workingDays;
  while (left > 0) {
    day += 86_400_000;
    const d = istDay(day);
    if (d !== 0 && d !== 6) left--;
  }
  return new Date(day + 86_400_000 - 1).toISOString();
}

/** Rule D: true when a refund approved at `fromIso` has not been started by its deadline. */
export function refundStartOverdue(fromIso: string, nowIso: string): boolean {
  return Date.parse(nowIso) > Date.parse(refundStartDeadline(fromIso));
}
