"use client";
import { httpsCallable } from "firebase/functions";
import { functions } from "./firebase";
import { formatDate } from "./format";
import type { GiftChanged } from "../experience/GiftChange";

/**
 * Stop a gift by its code: finds it with the role-guarded lookup, then stops it. Only the code tail leaves this function; the gift id and
 * buyer details stay here.
 */
export async function stopGiftByCode(code: string): Promise<GiftChanged> {
  let giftId: string;
  let tail: string;
  try {
    const found = (await httpsCallable<{ code: string }, { id?: unknown; tail?: unknown; state?: unknown }>(functions, "lookupGift")({ code })).data;
    if (typeof found.id !== "string" || typeof found.tail !== "string") return { ok: false, message: "No gift found for that code." };
    if (found.state === "redeemed") return { ok: false, message: "This gift was already used, so it can't be stopped." };
    if (found.state === "void" || found.state === "refunded") return { ok: false, message: "This gift is already stopped." };
    giftId = found.id;
    tail = found.tail;
  } catch {
    return { ok: false, message: "No gift found for that code." };
  }
  try {
    await httpsCallable<{ giftId: string }, { ok: boolean }>(functions, "voidGift")({ giftId });
    return { ok: true, text: `Gift ending ${tail} is stopped. It can no longer be used.` };
  } catch (err) {
    return { ok: false, message: err instanceof Error && err.message ? err.message : "The gift was not stopped. Try again." };
  }
}

/** 30 more days on a gift, by its code. The person who has it is told. */
export async function addGiftDays(code: string): Promise<GiftChanged> {
  try {
    const { expiresAt, tail } = (await httpsCallable<{ what: "gift"; code: string }, { expiresAt: string; tail: string }>(functions, "giveBack")({ what: "gift", code })).data;
    return { ok: true, text: `Gift ending ${tail} is good until ${formatDate(expiresAt)}. They are told.` };
  } catch (err) {
    return { ok: false, message: err instanceof Error && err.message ? err.message : "The days were not added. Try again." };
  }
}
