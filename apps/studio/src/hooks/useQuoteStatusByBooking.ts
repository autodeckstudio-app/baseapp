// QA-10: Today needs each job's booking quote state, so a car waiting on a quote is not counted as late.
// Reads today's bookings the staff member can already read (listenToBookingsByDate); no new collection or rule.
import { useEffect, useState } from "react";
import type { Booking } from "@autodeck/core";
import { listenToBookingsByDate } from "../lib/studio-service";

export type QuoteStatusByBooking = Record<string, Booking["quoteStatus"]>;

export function quoteStatusByBooking(bookings: readonly Pick<Booking, "id" | "quoteStatus">[]): QuoteStatusByBooking {
  const out: QuoteStatusByBooking = {};
  for (const b of bookings) if (b.quoteStatus) out[b.id] = b.quoteStatus;
  return out;
}

export function useQuoteStatusByBooking(tenantId: string | null, studioId: string | null, dayKey: string): QuoteStatusByBooking {
  const [map, setMap] = useState<QuoteStatusByBooking>({});
  useEffect(() => {
    setMap({});
    if (!tenantId || !studioId) return undefined;
    // On a read error the map stays empty: timing then falls back to the job alone, as before this change.
    return listenToBookingsByDate(tenantId, studioId, dayKey, (rows) => setMap(quoteStatusByBooking(rows)), () => setMap({}));
  }, [tenantId, studioId, dayKey]);
  return map;
}
