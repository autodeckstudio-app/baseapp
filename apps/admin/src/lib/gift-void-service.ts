"use client";
import { httpsCallable } from "firebase/functions";
import { functions } from "./firebase";
import type { GiftVoidOutcome } from "../experience/GiftVoid";

/**
 * Admin void by entered code: finds the gift with the role-guarded lookup,
 * then voids it. Only the code tail leaves this function; the gift id and
 * buyer details stay here.
 */
export async function voidGiftByCode(code: string, reason: string): Promise<GiftVoidOutcome> {
  let giftId: string;
  let tail: string;
  try {
    const found = (await httpsCallable<{ code: string }, { id?: unknown; tail?: unknown; state?: unknown }>(functions, "lookupGift")({ code })).data;
    if (typeof found.id !== "string" || typeof found.tail !== "string") return { ok: false, message: "No gift found for that code." };
    if (found.state === "redeemed") return { ok: false, message: "This gift was already used, so it can't be voided." };
    if (found.state === "void" || found.state === "refunded") return { ok: false, message: "This gift is already void." };
    giftId = found.id;
    tail = found.tail;
  } catch {
    return { ok: false, message: "No gift found for that code." };
  }
  try {
    await httpsCallable<{ giftId: string; reason: string }, { ok: boolean }>(functions, "voidGift")({ giftId, reason });
    return { ok: true, tail };
  } catch (err) {
    return { ok: false, message: err instanceof Error && err.message ? err.message : "Couldn't void the gift." };
  }
}
