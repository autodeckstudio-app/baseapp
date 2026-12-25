// Staff page "Today" block: who is in, on a break, off, or not in yet, from today's attendance records.
import type { AttendanceRecord, StaffDay } from "@autodeck/core";

export type ShiftNow = "working" | "break" | "left" | "off" | "not_in";
export const SHIFT_NOW_LABEL: Record<ShiftNow, string> = {
  working: "Working",
  break: "On a break",
  left: "Gone home",
  off: "Off today",
  not_in: "Not in yet",
};

export function shiftNow(r: Pick<AttendanceRecord, "status" | "checkInAt" | "checkOutAt" | "breaks"> | undefined): ShiftNow {
  if (!r) return "not_in";
  if (r.status === "ABSENT" || r.status === "ON_LEAVE") return "off";
  if (!r.checkInAt) return "not_in";
  if (r.checkOutAt) return "left";
  return r.breaks.some((b) => !b.endedAt) ? "break" : "working";
}

/** Minutes worked so far: check-in to check-out (or now), less breaks. */
export function minutesWorked(r: Pick<AttendanceRecord, "checkInAt" | "checkOutAt" | "breaks">, now: Date = new Date()): number {
  if (!r.checkInAt) return 0;
  const end = r.checkOutAt ? Date.parse(r.checkOutAt) : now.getTime();
  const breaks = r.breaks.reduce((s, b) => s + ((b.endedAt ? Date.parse(b.endedAt) : end) - Date.parse(b.startedAt)), 0);
  return Math.max(0, Math.round((end - Date.parse(r.checkInAt) - breaks) / 60000));
}

/** "4 h 10 m", "45 m". */
export function hoursText(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h} h ${String(m).padStart(2, "0")} m` : `${m} m`;
}

/** "09:30" on the studio's clock, for a time field. */
export const clockOf = (iso: string | null | undefined): string => (iso ? new Date(Date.parse(iso) + 330 * 60_000).toISOString().slice(11, 16) : "");
export const shiftMonth = (month: string, by: number): string => { const d = new Date(`${month}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + by); return d.toISOString().slice(0, 7); };
export const monthName = (month: string): string => new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", timeZone: "UTC" });
/** Why the office should look at a day. */
export function checkWords(d: Pick<StaffDay, "check">): string {
  return d.check === "not_closed" ? "Nobody checked out" : d.check === "no_record" ? "Leave, away, or forgot to check in?" : d.check === "short" ? "Short for a full day" : "";
}
