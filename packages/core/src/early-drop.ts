import { isBiggerVisit } from "./bigger-work.js";
import { isStudioOpenDay, type StudioDays } from "./car-stay.js";

/**
 * Bring it the evening before (owner, 26 Dec 2026): protection, modifications and garage cars can come on the last open
 * day before theirs. The bay is still kept for the booked time only; the car stands outside until then.
 */
const DAY = 86_400_000, INDIA = 5.5 * 3_600_000;
const dayBefore = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) - n * DAY).toISOString().slice(0, 10);

/** What a customer reads when they try to change a visit whose car is already here. */
export const CAR_IS_WITH_US = "Your car is with us. Message us to change this visit.";

type Dropped = { status: string; scheduledDate: string; visitId?: string | null; waitingSince?: string | null; droppedOffAt?: string | null };

/** The last open day before the booked one, and when that day closes. Null when the studio is shut all week before it. */
export function dropDayBefore(bookedDay: string, studio: StudioDays): { day: string; close: string; closesAtMs: number } | null {
  for (let n = 1; n <= 7; n++) {
    const day = dayBefore(bookedDay, n);
    if (!isStudioOpenDay(day, studio)) continue;
    const close = studio.operatingHours.find((h) => h.dayOfWeek === new Date(`${day}T12:00:00Z`).getUTCDay())?.close;
    if (!close) continue;
    return { day, close, closesAtMs: Date.parse(`${day}T${close}:00Z`) - INDIA };
  }
  return null;
}

/** The day this visit can be brought in early, or null when it cannot: small work, no time yet, or that evening has passed. */
export function earlyDropFor(b: Dropped, kinds: readonly string[], studio: StudioDays, nowMs: number = Date.now()): { day: string; close: string } | null {
  if (b.status !== "CONFIRMED" || b.visitId || b.waitingSince || b.droppedOffAt || !isBiggerVisit(kinds)) return null;
  const drop = dropDayBefore(b.scheduledDate, studio);
  return drop && nowMs < drop.closesAtMs ? { day: drop.day, close: drop.close } : null;
}

/** A booked car that comes on a day before its own: it can stay with us until then instead of taking a bay now. */
export const cameBeforeItsDay = (j: { status: string; scheduledDate: string; bookingId?: string | null; visitId?: string | null; waitingSince?: string | null; droppedOffAt?: string | null }, today: string): boolean =>
  j.status === "PENDING_VEHICLE" && Boolean(j.bookingId) && !j.visitId && !j.waitingSince && !j.droppedOffAt && j.scheduledDate > today;

/** Here before its time and standing outside. Its bay is still free for others until then. */
export const isKeptOutside = (j: { status: string; droppedOffAt?: string | null }): boolean => j.status === "PENDING_VEHICLE" && Boolean(j.droppedOffAt);

/** "Starts Monday, 10:00": what the floor reads about a car that is here before its day. On the day itself, the time alone. */
export function startsWord(j: { scheduledAt: string }, nowMs: number): string {
  const at = new Date(j.scheduledAt), inIndia = { timeZone: "Asia/Kolkata" } as const;
  const time = at.toLocaleTimeString("en-IN", { ...inIndia, hour: "numeric", minute: "2-digit" }).replace(/\s?(am|pm)$/i, "");
  const day = (d: Date) => new Date(d.getTime() + INDIA).toISOString().slice(0, 10);
  return day(at) === day(new Date(nowMs)) ? `Starts ${time}` : `Starts ${at.toLocaleDateString("en-IN", { ...inIndia, weekday: "long" })}, ${time}`;
}

/** What the floor adds to today: cars promised for this evening, and cars already here for a later day. */
export const earlyToday = (j: { status: string; scheduledDate: string; dropOffDay?: string | null; droppedOffAt?: string | null; waitingSince?: string | null }, today: string): boolean =>
  j.status === "PENDING_VEHICLE" && !j.waitingSince && j.scheduledDate > today && (Boolean(j.droppedOffAt) || j.dropOffDay === today);
