import { useCallback, useEffect, useState } from "react";
import { BOOKING_RULES, FIRST_STUDIO_ID, type BookingRuleSet } from "@autodeck/core";
import { getStudioInfo } from "../lib/booking-service";

/** The studio's booking rules now. `rulesVersion` is what the customer saw: sent with a booking, so a change in between is
 *  never agreed to unseen. Undefined until the studio answers; the server then promises no more than the starting rules. */
export function useBookingRules(): { rules: BookingRuleSet; rulesVersion: number | undefined; reload: () => void } {
  const [live, setLive] = useState<BookingRuleSet | null>(null), [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    void getStudioInfo(FIRST_STUDIO_ID).then((info) => { if (alive) setLive(info?.bookingRules ?? null); }).catch(() => undefined);
    return () => { alive = false; };
  }, [tick]);
  const reload = useCallback(() => setTick((n) => n + 1), []);
  return { rules: live ?? BOOKING_RULES, rulesVersion: live?.version, reload };
}

/** The server refused because Office saved new rules while this screen was open. */
export const rulesChanged = (error: unknown): boolean => (error as { details?: { code?: string } } | null)?.details?.code === "booking_rules_changed";
export const RULES_CHANGED_COPY = "Our booking terms changed just now. Look at them once more, then book.";
