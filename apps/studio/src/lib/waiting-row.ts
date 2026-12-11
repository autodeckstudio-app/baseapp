// Waiting-for-a-bay rows (11 Dec 2026): two cars with the same car and service looked identical.
// Each row now says when that car joined the queue and which booking it is, so staff can tell them apart.
type WaitingJob = { bookingId?: string | null; standbyArrivedAt?: string | null; createdAt?: string | null; lines?: { name?: string }[] };

/** Short booking reference staff can read out: the last 6 characters, upper case. */
export function bookingRef(bookingId?: string | null): string | null {
  const id = (bookingId ?? "").replace(/[^A-Za-z0-9]/g, "");
  return id.length ? id.slice(-6).toUpperCase() : null;
}

function arrivedText(iso: string, now: Date): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  const opts = { timeZone: "Asia/Kolkata" } as const;
  const day = (d: Date) => d.toLocaleDateString("en-CA", opts);
  const time = at.toLocaleTimeString("en-IN", { ...opts, hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s?(am|pm)$/i, (m) => m.trim().toUpperCase().padStart(3, " "));
  if (day(at) === day(now)) return `Waiting since ${time}`;
  const date = at.toLocaleDateString("en-IN", { ...opts, day: "numeric", month: "short" });
  return `Waiting since ${date}, ${time}`;
}

/** One line under the car: service, when it joined the queue, and the booking reference. */
export function waitingDetail(job: WaitingJob, now: Date = new Date()): string {
  const parts: string[] = [];
  const service = job.lines?.map((l) => l.name).filter(Boolean).join(", ");
  if (service) parts.push(service);
  const since = job.standbyArrivedAt ?? job.createdAt;
  if (since) { const t = arrivedText(since, now); if (t) parts.push(t); }
  const ref = bookingRef(job.bookingId);
  if (ref) parts.push(`Booking ${ref}`);
  return parts.join(" · ");
}
