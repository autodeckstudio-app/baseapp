// Which of our codes is this? Bookings start with AD, gifts with GW, store orders are 4 numbers or AD-S and a number.
import { normaliseGiftCode } from "@autodeck/core";
import { readCheckInCode } from "./check-in";

export type KnownCode = { kind: "booking" | "gift" | "order"; code: string };

export function codeKind(text: string): KnownCode | null {
  const t = text.trim();
  const order = /^(?:ad-?s-?)?(\d{4,6})$/i.exec(t);
  if (order) return { kind: "order", code: order[1]! };
  const gift = normaliseGiftCode(t);
  if (gift) return { kind: "gift", code: gift };
  const booking = readCheckInCode(t);
  return booking ? { kind: "booking", code: booking } : null;
}
