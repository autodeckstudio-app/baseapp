// Which section of the Visits screen a booking belongs in. A car that is already
// in the studio is not "coming up", even when its booking date has passed.
import { needsNewTime, type WaitingVisit } from "@autodeck/core";
export interface SectionBooking extends WaitingVisit { id?: string; scheduledAt: string }

export function bookingSections<B extends SectionBooking>(all: B[]): { inStudio: B[]; upcoming: B[]; past: B[] } {
  const byTime = (a: B, b: B) => a.scheduledAt.localeCompare(b.scheduledAt);
  const inStudio = all.filter((b) => b.status === "ACTIVE").sort(byTime);
  const upcoming = all.filter((b) => b.status === "PENDING" || b.status === "CONFIRMED")
    // A booking that waits for a new time comes after the ones with a time.
    .sort((a, b) => Number(needsNewTime(a)) - Number(needsNewTime(b)) || byTime(a, b));
  const past = all.filter((b) => !inStudio.includes(b) && !upcoming.includes(b));
  return { inStudio, upcoming, past };
}

