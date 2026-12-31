// The Bookings week grid: cars planned in each time window, both booked slots and planned visits.
import { VISIT_WINDOWS, VISIT_WINDOW_HOURS, visitWindowIssue, type Booking, type OperatingHours, type VisitRequestRead, type VisitWindow } from "@autodeck/core";

export const WINDOW_ROW_LABEL: Record<VisitWindow, string> = {
  morning: "Morning, 10 to 1",
  afternoon: "Afternoon, 1 to 5",
  evening: "Evening, 5 to 8",
};

export type WindowCell = { text: string; tone: "closed" | "busy" | "open" | "past" };

/** Cars that still hold the window: expected, or already arrived. Cancelled and no-shows free it. */
export function countByWindow(rows: Pick<VisitRequestRead, "window" | "status">[]): Record<VisitWindow, number> {
  const out: Record<VisitWindow, number> = { morning: 0, afternoon: 0, evening: 0 };
  for (const r of rows) if (r.status === "expected" || r.status === "arrived") out[r.window] += 1;
  return out;
}

/** Booked cars by day and window. Several services on one visit are one car. Cancelled, ended and unpaid holds are left out. */
export function bookedByWindow(rows: Pick<Booking, "id" | "visitId" | "status" | "scheduledDate" | "scheduledTime">[], day: string): Record<VisitWindow, number> {
  const seen: Record<VisitWindow, Set<string>> = { morning: new Set(), afternoon: new Set(), evening: new Set() };
  for (const b of rows) {
    if (b.scheduledDate !== day || !["CONFIRMED", "ACTIVE", "COMPLETED"].includes(b.status)) continue;
    const w = VISIT_WINDOWS.find((x) => b.scheduledTime < VISIT_WINDOW_HOURS[x].end) ?? "evening";
    seen[w].add(b.visitId ?? b.id);
  }
  return { morning: seen.morning.size, afternoon: seen.afternoon.size, evening: seen.evening.size };
}

/** What one cell says. Only opening hours and holidays close a window here; the office still sees past days. */
export function windowCell(input: {
  day: string;
  window: VisitWindow;
  today: string;
  count: number;
  operatingHours: OperatingHours[];
  holidays: string[];
}): WindowCell {
  const text = input.count === 0 ? "Free" : input.count === 1 ? "1 car" : `${input.count} cars`;
  const issue = visitWindowIssue({ day: input.day, window: input.window, today: input.day, nowTime: "00:00", operatingHours: input.operatingHours, holidays: input.holidays });
  if ((issue === "closed" || issue === "holiday") && input.count === 0) return { text: "Closed", tone: "closed" };
  if (input.day < input.today) return { text, tone: "past" };
  return { text, tone: input.count === 0 ? "open" : "busy" };
}

/** "21 to 27 December", or "29 December to 4 January" across months. */
export function weekLabel(first: string, last: string): string {
  const d = (s: string, opts: Intl.DateTimeFormatOptions) => new Date(`${s}T12:00:00Z`).toLocaleDateString("en-IN", { ...opts, timeZone: "UTC" });
  return first.slice(0, 7) === last.slice(0, 7)
    ? `${d(first, { day: "numeric" })} to ${d(last, { day: "numeric", month: "long" })}`
    : `${d(first, { day: "numeric", month: "short" })} to ${d(last, { day: "numeric", month: "short" })}`;
}

/** "19:00" → "7 pm", "10:30" → "10:30 am". */
export function clock(t: string): string {
  const [h = 0, m = 0] = t.split(":").map(Number);
  const hr = h % 12 === 0 ? 12 : h % 12;
  return `${hr}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`;
}

/** A sentence only when Sunday closes earlier than the other days. */
export function sundayNote(hours: OperatingHours[]): string {
  const sun = hours.find((h) => h.dayOfWeek === 0);
  const mon = hours.find((h) => h.dayOfWeek === 1);
  if (!sun || sun.closed) return hours.length ? " The studio is closed on Sunday." : "";
  return mon && !mon.closed && sun.close < mon.close ? ` Sunday the studio closes at ${clock(sun.close)}.` : "";
}
