import { httpsCallable } from "firebase/functions";
import { normaliseGiftCode } from "@autodeck/core";
import { functions } from "./firebase";

// Floor-side gift check. Uses the existing studio-allowed lookupGift callable. It only reads:
// using a gift happens through the customer's booking, and voiding stays with the office.

export type GiftState = "pending" | "unused" | "redeemed" | "expired" | "void" | "refunded";
export type GiftCheck = { state: GiftState; amountPaise: number; tail: string; serviceName: string; expiresAt: string | null };

const STATES: readonly GiftState[] = ["pending", "unused", "redeemed", "expired", "void", "refunded"];

export const GIFT_STATE_LABEL: Record<GiftState, string> = {
  pending: "Not paid yet",
  unused: "Ready to use",
  redeemed: "Already used",
  expired: "Expired",
  void: "Cancelled by office",
  refunded: "Refunded",
};

/** Keeps only what the floor needs. Never buyer, claimer or booking ids. */
export function safeGiftCheck(raw: unknown): GiftCheck {
  const v = (raw ?? {}) as Record<string, unknown>;
  if (typeof v.state !== "string" || !STATES.includes(v.state as GiftState)) throw new Error("Invalid gift response");
  if (typeof v.amountPaise !== "number" || !Number.isSafeInteger(v.amountPaise) || v.amountPaise < 0) throw new Error("Invalid gift response");
  if (typeof v.tail !== "string" || !/^[A-Z2-9]{4}$/.test(v.tail)) throw new Error("Invalid gift response");
  return {
    state: v.state as GiftState,
    amountPaise: v.amountPaise,
    tail: v.tail,
    serviceName: typeof v.serviceName === "string" && v.serviceName.trim() ? v.serviceName.slice(0, 80) : "Gifted service",
    expiresAt: typeof v.expiresAt === "string" ? v.expiresAt : null,
  };
}

export async function checkGiftCode(entered: string): Promise<GiftCheck> {
  const code = normaliseGiftCode(entered);
  if (!code) throw new Error("Enter GW and the 8 letters and numbers on the gift.");
  const res = await httpsCallable<{ code: string }, unknown>(functions, "lookupGift")({ code });
  return safeGiftCheck(res.data);
}
