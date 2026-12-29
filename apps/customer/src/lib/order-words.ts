// What an order says about itself: a booking without a time, until the product is at the studio and a time is picked.
import { orderExpected, orderHasNoTime, rulesOf, waitEndsAt, type Booking } from "@autodeck/core";

const day = (date: string): string => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
/** The last day to pick a time, for an order that is here or a visit the car missed. */
export const pickBy = (b: Pick<Booking, "waitingSince" | "updatedAt" | "bookingRules">): string => day(new Date(waitEndsAt(Date.parse(b.waitingSince ?? b.updatedAt), rulesOf(b)) + 19_800_000).toISOString().slice(0, 10));
export type OrderWords = { title: string; sub: string; word: string; /** How far it is: ordering, on the way, here. */ at: 0 | 1 | 2 | 3; canPick: boolean };

/** Null for every booking with a time, and for one that is over. */
export function orderWords(b: Booking): OrderWords | null {
  if (!b.order || !orderHasNoTime(b) || (b.status !== "PENDING" && b.status !== "CONFIRMED")) return null;
  if (b.status === "PENDING") return { title: "Not ordered yet", sub: "Pay half and we order it", word: "Pay to order", at: 0, canPick: false };
  const { step, items } = b.order, expected = orderExpected(items), again = items.some((i) => i.problem && i.state !== "here");
  if (step === "here") return { title: "It is here", sub: `Pick your time by ${pickBy(b)}`, word: "Pick a time", at: 3, canPick: true };
  if (step === "unavailable") return { title: "Not available right now", sub: "Pick another, wait, or take your full refund", word: "Your choice", at: 1, canPick: false };
  if (step === "ordered") return { title: again ? "It is coming again" : "It is on the way", sub: expected ? `We expect it ${day(expected)}` : "We tell you when it is here", word: "On order", at: 2, canPick: false };
  return { title: "We are ordering it", sub: "You pick a time once it is here", word: "Ordering", at: 1, canPick: false };
}
