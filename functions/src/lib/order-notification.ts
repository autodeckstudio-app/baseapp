// What the customer hears about a product we order for their car. No count, no vendor, no cost.
import type { AuditLog, Booking, NotificationType } from "@autodeck/core";

type Words = [NotificationType, string, string];
const day = (iso: string): string => new Date(`${iso}T12:00:00+05:30`).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long" });

/** One step the Office took on the order. */
export function orderStepWords(log: Pick<AuditLog, "after">, b: Pick<Booking, "order">, car: string): Words | null {
  const step = log.after?.["step"], name = String(log.after?.["serviceName"] ?? "Your product"), expected = log.after?.["expectedDate"];
  const on = typeof expected === "string" ? ` We expect it on ${day(expected)}.` : " We will tell you when it is here.";
  switch (step) {
    case "ordered": return ["order_update", "Your order is placed", `${name} for your ${car} is ordered.${on}`];
    case "new_day": return ["order_update", "A new day for your order", `${name} for your ${car}.${on}`];
    case "problem": return ["order_update", "Your product has to come again", `${name} did not arrive the way it should, so we are getting it again.${on} Then you choose the day.`];
    case "unavailable": return ["order_update", "We could not get this product", `${name} is not available right now. Pick another, wait for it, or take your full refund. Message us and we will sort it out.`];
    case "received": return log.after?.["orderStep"] === "here" ? ["order_update", "It is here", `Everything for your ${car} is at the studio. Choose the day that suits you.`] : b.order ? ["order_update", "One part is here", `${name} for your ${car} is at the studio. We tell you as soon as the rest arrives.`] : null;
    case "car": return ["order_update", "Your order moved to another car", `It is now for your ${car}. The price and what you paid stay the same.`];
    default: return null;
  }
}

/** The usual booking messages, for a booking that is an order without a time. */
export function orderBookingWords(action: string, car: string): Words | null {
  if (action === "confirmed") return ["booking_confirmed", "Thank you, 50% received", `We order the product for your ${car} now and tell you when it is here. Then you choose the day.`];
  if (action === "expired") return ["booking_cancelled", "Order not placed", `The payment for your ${car} was not completed in 15 minutes, so nothing was ordered. You can order again any time.`];
  if (action === "ended") return ["booking_cancelled", "Your order has ended", `No time was picked for your ${car}. Message us and we will help.`];
  return null;
}
