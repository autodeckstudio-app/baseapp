// Reminds the customer before a CONFIRMED booking: 24 hours and 2 hours, and 2 days for protection, garage and modification
// work, while they can still change it. Runs every 15 minutes (see bookingRemindersScheduled). One notification per booking,
// slot time and distance (deterministic id), so a retry, a second run or an overlap never repeats it, and a reschedule (new
// slot time) gets fresh reminders. A booking made inside the window gets none: each only fires in the 15 minutes around its mark.
// A booking that waits for a time is reminded three times inside its days (60), once a day at eleven.
import { withWords } from "./customer-words.js";
import type { Firestore } from "firebase-admin/firestore";
import { bookingReminderText, isBiggerVisit, orderIsHere, orderOnItsWay, pickTimeReminderText, rulesOf, visitPaid, waitEndsAt, type Booking, type Notification } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { utcToLocalTime } from "./schedule.js";

const MIN = 60_000, DAY = 1440 * MIN, ZONE = "Asia/Kolkata";
export const REMINDER_WINDOW_MIN = 15;

/** Hours ahead when `gapMs` falls in the reminder window just under that mark, else null. */
export function reminderMark(gapMs: number, bigger = false): 48 | 24 | 2 | null {
  for (const h of [...(bigger ? [48 as const] : []), 24, 2] as const) {
    const mark = h * 60 * MIN;
    if (gapMs <= mark && gapMs > mark - REMINDER_WINDOW_MIN * MIN) return h;
  }
  return null;
}

/** The day of waiting a reminder goes out on: after a week, after a month, and a week before the end. */
export function waitingMark(sinceMs: number, waitDays: number, nowMs: number): number | null {
  const day = Math.floor((nowMs - sinceMs) / DAY);
  return day < waitDays && [7, 30, waitDays - 7].includes(day) && day > 0 ? day : null;
}

const whenLabel = (iso: string): string => new Date(iso).toLocaleString("en-IN", { timeZone: ZONE, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });
const dayLabel = (ms: number): string => new Date(ms).toLocaleDateString("en-IN", { timeZone: ZONE, day: "numeric", month: "short" });

export async function sendBookingReminders(db: Firestore, nowMs: number = Date.now()): Promise<{ sent: number }> {
  const createdAt = new Date(nowMs).toISOString();
  let sent = 0;
  const send = async (b: Booking, id: string, text: { title: string; body: string }) => {
    const n: Notification = { id, tenantId: b.tenantId, userId: b.customerId, auditLogId: id, type: "booking_reminder", title: text.title, body: text.body, entityType: "Booking", entityId: b.id, createdAt, readAt: null };
    try { await db.collection(COLLECTIONS.notifications()).doc(id).create(await withWords(db, n)); sent++; } catch (e) { if ((e as { code?: number }).code !== 6) throw e; }
  };

  // Only the bookings around the three marks are read, never every booking of the next two days.
  for (const h of [48, 24, 2] as const) {
    const to = nowMs + h * 60 * MIN, snap = await db.collection(COLLECTIONS.bookings()).where("scheduledAt", ">", new Date(to - REMINDER_WINDOW_MIN * MIN).toISOString()).where("scheduledAt", "<=", new Date(to).toISOString()).limit(500).get();
    for (const d of snap.docs) {
      const b = d.data() as Booking;
      if (b.status !== "CONFIRMED" || !b.customerId || b.waitingSince || b.droppedOffAt || reminderMark(Date.parse(b.scheduledAt) - nowMs, isBiggerVisit(b.cancelCategories ?? [])) !== h) continue;
      await send(b, `bkrem-${b.id}-${Date.parse(b.scheduledAt)}-${h}`, bookingReminderText(h, whenLabel(b.scheduledAt)));
    }
  }

  const clock = utcToLocalTime(new Date(nowMs), ZONE);
  if (clock < "11:00" || clock >= "11:15") return { sent };
  const waiting = await db.collection(COLLECTIONS.bookings()).where("waitingSince", ">", "").limit(2000).get();
  for (const d of waiting.docs) {
    const b = d.data() as Booking, since = Date.parse(b.waitingSince ?? "");
    if (b.status !== "CONFIRMED" || !b.customerId || orderOnItsWay(b) || !Number.isFinite(since)) continue;
    const rules = rulesOf(b), day = waitingMark(since, rules.waitDays, nowMs);
    if (day !== null) await send(b, `bkwait-${b.id}-${since}-${day}`, pickTimeReminderText(b.checkOf ? "check" : orderIsHere(b) ? "product" : visitPaid(b) && !b.movedByUs ? "paid" : "unpaid", dayLabel(waitEndsAt(since, rules))));
  }
  return { sent };
}
