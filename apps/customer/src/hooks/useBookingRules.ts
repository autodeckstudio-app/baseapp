import { useCallback, useEffect, useState } from "react";
import { BOOKING_RULES, FIRST_STUDIO_ID, type BookingRuleSet } from "@autodeck/core";
import { getStudioInfo } from "../lib/booking-service";

/** The studio's booking rules now. `rulesVersion` is the set on this screen: sent with a booking, so other terms are never
 *  agreed to unseen. Until the studio answers these are the starting rules; if Office has saved newer ones since, the
 *  server says so and the screen loads them. Leaving the version out would save the booking under the terms of old apps. */
export function useBookingRules(): { rules: BookingRuleSet; rulesVersion: number; ready: boolean; reload: () => void } {
  const [live, setLive] = useState<BookingRuleSet | null>(null), [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    void getStudioInfo(FIRST_STUDIO_ID).then((info) => { if (alive) setLive(info?.bookingRules ?? null); }).catch(() => undefined);
    return () => { alive = false; };
  }, [tick]);
  const reload = useCallback(() => setTick((n) => n + 1), []);
  const rules = live ?? BOOKING_RULES;
  return { rules, rulesVersion: rules.version, ready: live !== null, reload };
}

/** The server refused because Office saved new rules while this screen was open. */
export const rulesChanged = (error: unknown): boolean => (error as { details?: { code?: string } } | null)?.details?.code === "booking_rules_changed";
export const RULES_CHANGED_COPY = "Our booking terms changed just now. Look at them once more, then book.";
