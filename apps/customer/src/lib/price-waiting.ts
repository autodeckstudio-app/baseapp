// A price the studio sent that still waits for the customer: a yes or no, or the time or half payment after a yes.
import { priceEnded } from "@autodeck/core";
import type { CustomerQuote } from "./service-quote";

type PriceNotice = { id: string; type: string; entityType?: string | null; createdAt: string };
const NOTICE_DAYS = 30;

/** The newest "Your price is ready" alert. Home asks for the prices only when there is one, so most visits cost nothing. */
export function newestPriceNotice(notices: readonly PriceNotice[], now: number): string | null {
  const fresh = notices.filter((n) => n.type === "quote_ready" && n.entityType === "Quote" && now - Date.parse(n.createdAt) < NOTICE_DAYS * 86_400_000);
  return fresh.sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]?.id ?? null;
}

export function priceWaiting(quotes: readonly CustomerQuote[], now: number): CustomerQuote | null {
  const open = quotes.filter((q) => (q.phase === "offered" || q.phase === "accepted") && q.offer && !q.bookingId && !priceEnded(q, now));
  return open.find((q) => q.phase === "offered") ?? open[0] ?? null;
}
