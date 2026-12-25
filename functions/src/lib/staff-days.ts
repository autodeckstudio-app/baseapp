// Staff days. Every record id is built from the person and the date, so a month is read by id: no index is needed and a
// day without a record costs one read. A day nobody closed is closed here at the studio's closing time and shown to the
// office, instead of counting hours for ever.
import type { Firestore } from "firebase-admin/firestore";
import { monthDates, weekdayOf, type AttendanceBreak, type AttendanceRecord, type Employee, type StudioConfig } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { utcToLocalDate } from "./schedule.js";

export const STUDIO_TZ = "Asia/Kolkata";
const DAY_MS = 86_400_000, HOUR_MS = 3_600_000;
export const studioDate = (at: Date = new Date()): string => utcToLocalDate(at, STUDIO_TZ);
export const attendanceId = (e: Pick<Employee, "tenantId" | "id">, date: string): string => `${e.tenantId}__${e.id}__${date}`;
/** A studio clock time on a studio day. */
export const atClock = (date: string, clock: string): number => Date.parse(`${date}T${clock}:00+05:30`);

export async function readDays(db: Firestore, e: Pick<Employee, "tenantId" | "id">, dates: readonly string[]): Promise<AttendanceRecord[]> {
  if (!dates.length) return [];
  const col = db.collection(COLLECTIONS.attendance());
  return (await db.getAll(...dates.map((d) => col.doc(attendanceId(e, d))))).flatMap((s) => (s.exists ? [s.data() as AttendanceRecord] : []));
}
/** One person's month, up to today. */
export const readMonth = (db: Firestore, e: Pick<Employee, "tenantId" | "id">, month: string, today = studioDate()): Promise<AttendanceRecord[]> =>
  readDays(db, e, monthDates(month).filter((d) => d <= today));

/** Breaks that belong inside these hours, all closed. A break nobody ended counts as one hour at most. */
export function breaksWithin(breaks: readonly AttendanceBreak[], fromMs: number, toMs: number): AttendanceBreak[] {
  return breaks.flatMap((b) => {
    const start = Date.parse(b.startedAt), end = Math.min(b.endedAt ? Date.parse(b.endedAt) : start + HOUR_MS, toMs);
    return start >= fromMs && start < toMs && end > start ? [{ startedAt: b.startedAt, endedAt: new Date(end).toISOString() }] : [];
  });
}
export const minutesBetween = (fromMs: number, toMs: number, breaks: readonly AttendanceBreak[]): number =>
  Math.max(0, Math.round((toMs - fromMs - breaks.reduce((n, b) => n + Date.parse(b.endedAt!) - Date.parse(b.startedAt), 0)) / 60_000));

/** When the studio closed that day, but never before the last thing this person did. */
export function closingTime(record: AttendanceRecord, hours: StudioConfig["operatingHours"] | undefined): number {
  const day = hours?.find((h) => h.dayOfWeek === weekdayOf(record.date));
  const last = Math.max(Date.parse(record.checkInAt!), ...record.breaks.map((b) => Date.parse(b.endedAt ?? b.startedAt)));
  return Math.max(atClock(record.date, day && !day.closed ? day.close : "21:00"), last);
}
/** The change that closes an open day at this moment. */
export function closedDay(record: AttendanceRecord, atMs: number) {
  const from = Date.parse(record.checkInAt!), breaks = breaksWithin(record.breaks, from, atMs);
  return { checkOutAt: new Date(atMs).toISOString(), breaks, workedMinutes: minutesBetween(from, atMs, breaks) };
}

/** Each morning: closes any day of the past week that someone forgot to close. Running it twice changes nothing. */
export async function closeForgottenDays(db: Firestore, now: Date = new Date()): Promise<{ closed: number }> {
  const past = Array.from({ length: 7 }, (_, i) => studioDate(new Date(now.getTime() - (i + 1) * DAY_MS)));
  const people = (await db.collection(COLLECTIONS.employees()).where("active", "==", true).get()).docs.map((d) => d.data() as Employee);
  const hours = new Map<string, StudioConfig["operatingHours"] | undefined>();
  let closed = 0;
  for (const e of people) {
    for (const day of await readDays(db, e, past)) {
      if (!day.checkInAt || day.checkOutAt) continue;
      if (!hours.has(day.studioId)) hours.set(day.studioId, ((await db.collection(COLLECTIONS.studioConfig()).doc(day.studioId).get()).data() as StudioConfig | undefined)?.operatingHours);
      const ref = db.collection(COLLECTIONS.attendance()).doc(day.id), audit = db.collection(COLLECTIONS.auditLog()).doc();
      const at = now.toISOString();
      if (await db.runTransaction(async (tx) => {
        const r = (await tx.get(ref)).data() as AttendanceRecord | undefined;
        if (!r?.checkInAt || r.checkOutAt) return false;
        const change = closedDay(r, closingTime(r, hours.get(r.studioId)));
        tx.update(ref, { ...change, autoClosed: true, markedBy: "system", updatedAt: at });
        tx.create(audit, {
          id: audit.id, tenantId: r.tenantId, studioId: r.studioId, action: "attendance.auto_closed", entityType: "attendance", entityId: r.id,
          performedBy: "system", performedByRole: "system", before: { checkOutAt: null }, after: { checkOutAt: change.checkOutAt, workedMinutes: change.workedMinutes },
          metadata: { name: e.name, date: r.date }, createdAt: at,
        });
        return true;
      })) closed++;
    }
  }
  return { closed };
}
