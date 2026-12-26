import { useRef, useState } from "react";
import { useRouter } from "expo-router";
import { FIRST_STUDIO_ID, orderPayment, type BookingRuleSet, type VehicleCategory } from "@autodeck/core";
import { generateIdempotencyKey, orderProduct, type OrderInput } from "../lib/booking-service";
import { getServiceCatalogue } from "../lib/catalogue-service";
import { requestAdvancePayment } from "../lib/payment-service";
import { customerErrorCopy } from "../lib/server-error";
import { RULES_CHANGED_COPY, rulesChanged, useBookingRules } from "./useBookingRules";

export type OrderWork = { serviceId: string; extraIds?: readonly string[]; vehicleId: string; vehicleCategory: VehicleCategory; totalPaise: number; notes?: string; /** Work that goes first, on its own visit: its time is picked right after. */ next?: readonly string[]; quote?: OrderInput["quote"]; studioId?: string };
const codeOf = (e: unknown) => (e as { details?: { code?: string } } | null)?.details?.code;

/** Places the order and opens its page, where the half is paid. The order exists for 15 minutes without a payment. */
export function useOrder(onPriceChanged: () => void): { rules: BookingRuleSet; ready: boolean; busy: boolean; problem: string | null; place: (w: OrderWork) => Promise<void> } {
  const router = useRouter(), { rules, rulesVersion, reload } = useBookingRules();
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState<string | null>(null);
  const lock = useRef(false), last = useRef<{ work: string; key: string } | null>(null);
  async function place(w: OrderWork) {
    if (lock.current || rulesVersion === undefined) return;
    lock.current = true; setBusy(true); setProblem(null);
    const pay = orderPayment(w.totalPaise, rules), work = JSON.stringify([w, rulesVersion]);
    // The same tap twice is one order; other work is a new one.
    if (last.current?.work !== work) last.current = { work, key: generateIdempotencyKey() };
    try {
      const made = await orderProduct({
        serviceId: w.serviceId, ...(w.extraIds?.length ? { extraServiceIds: [...w.extraIds] } : {}), vehicleId: w.vehicleId, vehicleCategory: w.vehicleCategory, studioId: w.studioId ?? FIRST_STUDIO_ID,
        idempotencyKey: last.current.key, ...(w.notes ? { notes: w.notes } : {}), ...(w.quote ? { quote: w.quote } : {}), expectedTotalPaise: pay.totalPaise, expectedPayNowPaise: pay.payNowPaise, rulesVersion,
      });
      // The payment opens from the order's own page, so Back never leads to a second order. If the link is not ready, that page makes it.
      await requestAdvancePayment(made.id, pay.payNowPaise).catch(() => undefined);
      router.replace({ pathname: "/(tabs)/bookings/[id]", params: { id: made.id, placed: "1", pay: "ready", ...(w.next?.length ? { next: w.next.join(",") } : {}) } });
    } catch (e) {
      const code = codeOf(e);
      if (rulesChanged(e)) { reload(); setProblem(RULES_CHANGED_COPY); }
      else if (code === "price_changed") { onPriceChanged(); setProblem("The price changed just now. Look at it once more, then pay."); }
      else if (code === "in_stock") {
        await getServiceCatalogue(undefined, { fresh: true }).catch(() => undefined);
        router.replace({ pathname: "/(tabs)/book/[serviceId]", params: { serviceId: w.serviceId, vehicleId: w.vehicleId, ...(w.extraIds?.length ? { extras: w.extraIds.join(",") } : {}) } });
      } else setProblem(customerErrorCopy(e instanceof Error ? e.message : "", "Your order was not placed. Check your connection and try again."));
    } finally { lock.current = false; setBusy(false); }
  }
  return { rules, ready: rulesVersion !== undefined, busy, problem, place };
}
