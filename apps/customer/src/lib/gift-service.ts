import { httpsCallable } from "firebase/functions";
import type { GiftState } from "@autodeck/core";
import { functions } from "./firebase";

export interface GiftView { id: string; serviceId?:string;serviceName?:string|undefined; state: GiftState; tail: string; amountPaise: number; expiresAt: string | null; purchasedAt: string | null; redeemedAt: string | null; refundRequested: boolean; refundable: boolean; earned?: { why: "care" | "friend"; fromDay: string | null; vehicleId: string | null; weekdaysOnly: boolean } | null; byMessage?: boolean }
/** What a gift costs today. Set by the server; the app only shows it. */
export interface GiftOffer { amountPaise: number;serviceId?:string;serviceName?:string|undefined;home?:"washing"|"detailing" }

export async function claimGift(code: string): Promise<GiftView> {
  return (await httpsCallable<{ code: string }, GiftView>(functions, "redeemGift")({ code })).data;
}
export async function listMyGifts(): Promise<{ gifts: GiftView[]; offer: GiftOffer | null;offers?:GiftOffer[] }> {
  const d = (await httpsCallable<Record<string, never>, { gifts: GiftView[]; offer: GiftOffer | null;offers?:GiftOffer[] }>(functions, "listMyGifts")({})).data;
  return { gifts: d.gifts, offer: d.offer ?? null,offers:d.offers??[] };
}
/** Starts a purchase: the server makes the unpaid gift and its payment. Pay it through the platform payment entrypoint. */
export async function startGiftPurchase(serviceId?:string): Promise<{ giftId: string; paymentId: string; amountPaise: number;serviceId?:string;serviceName?:string|undefined }> {
  return (await httpsCallable<{serviceId?:string}, { giftId: string; paymentId: string; amountPaise: number;serviceId?:string;serviceName?:string|undefined }>(functions, "createGift")(serviceId?{serviceId}:{})).data;
}
/** The code of a gift you bought. The server only returns it after the payment is verified. */
export async function fetchGiftCode(giftId: string): Promise<{ code: string; expiresAt: string | null;serviceId?:string;serviceName?:string|undefined }> {
  return (await httpsCallable<{ giftId: string }, { code: string; expiresAt: string | null;serviceId?:string;serviceName?:string|undefined }>(functions, "getGiftCode")({ giftId })).data;
}

export async function requestGiftPaymentLink(paymentId: string): Promise<{ paymentId: string; paymentUrl: string | null; status: string }> {
  return (await httpsCallable<{ paymentId: string }, { paymentId: string; paymentUrl: string | null; status: string }>(functions, "requestGiftPaymentLink")({ paymentId })).data;
}
