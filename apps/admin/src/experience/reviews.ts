// Plain words for the Reviews page.
import type { ReviewRow } from "../lib/office-queues";

/** Low ratings with no reply first, then newest first. */
export function reviewOrder(rows: ReviewRow[]): ReviewRow[] {
  const waiting = (r: ReviewRow) => (r.rating <= 3 && !r.officeReply ? 0 : 1);
  return [...rows].sort((a, b) => waiting(a) - waiting(b) || b.createdAt.localeCompare(a.createdAt));
}

/** "4.7 average · 23 reviews", or null when there are none. */
export function reviewSummary(rows: ReviewRow[]): string | null {
  if (!rows.length) return null;
  const avg = rows.reduce((t, r) => t + r.rating, 0) / rows.length;
  return `${avg.toFixed(1)} average · ${rows.length} ${rows.length === 1 ? "review" : "reviews"}`;
}

export function firstName(name: string | undefined): string | null {
  const first = name?.trim().split(/\s+/)[0];
  return first ? first : null;
}
