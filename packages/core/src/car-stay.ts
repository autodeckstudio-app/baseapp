// Hours in the bay, days at our place (owner, 24 Dec 2026: the bay is blocked only for the work; the car then dries
// outside while the next one goes in, and the customer is told how many days the car stays).
import { hasReleasedBay } from "./constants.js";
import { serviceKind, type MapService, type ServiceKind } from "./service-map.js";
import type { OperatingHours } from "./types/studio.js";

/** `days` is what the customer is told. `until` is the day the car goes home, "YYYY-MM-DD" in studio time. */
export interface CarStay { days: number; until: string }

export interface StudioDays { operatingHours: readonly OperatingHours[]; holidays: readonly string[] }
export const isStudioOpenDay = (day: string, studio: StudioDays): boolean =>
  !studio.holidays.includes(day) && studio.operatingHours.some((h) => h.dayOfWeek === new Date(`${day}T12:00:00Z`).getUTCDay() && !h.closed);

/** Paint film, ceramic and PPC stay 2 days. Everything else goes home when the work is done. */
const STAY_DAYS: Partial<Record<ServiceKind, number>> = { film: 2, "sprayed-film": 2, "colour-film": 2, ceramic: 2, ppc: 2 };
export const stayDays = (services: readonly MapService[]): number => Math.max(0, ...services.map((s) => STAY_DAYS[serviceKind(s)] ?? 0));

const shift = (day: string, n: number): string => new Date(Date.parse(`${day}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

/** The day the car goes home: the promised days after it came in, never the day the work ends, and never on a closed
 *  day. Null when the car does not stay. */
export function carStay(days: number, cameIn: string, workEnds: string, studio: StudioDays): CarStay | null {
  if (!(days > 0)) return null;
  const promised = shift(cameIn, days), dry = shift(workEnds, 1);
  const first = promised > dry ? promised : dry;
  for (let n = 0; n < 60; n++) if (isStudioOpenDay(shift(first, n), studio)) return { days, until: shift(first, n) };
  return { days, until: first };
}

/** The day to tell the customer. Bookings made before stays were kept have only the end of the work. */
export const goesHomeOn = (v: { stay?: CarStay | null; estimatedEndDate: string }): string => v.stay?.until ?? v.estimatedEndDate;

/** Work is done in the bay and the car stands outside, not ready yet. The bay is free for the next car. */
export const isOutside = (j: { status: string; bayReleasedAt?: string; bayReleasedBy?: string }): boolean =>
  (j.status === "IN_PROGRESS" || j.status === "QUALITY_CHECK") && hasReleasedBay(j);
