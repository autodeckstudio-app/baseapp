import type { CarListingView } from "@autodeck/core";

/** Every car on sale, studio stock first (order otherwise unchanged), so Home counts the same cars Buy and sell shows. */
export function homeCars(listings: CarListingView[] | null | undefined): CarListingView[] {
  const ok = (listings ?? []).filter((l) => l.status === "live");
  return [...ok.filter((l) => l.source === "studio"), ...ok.filter((l) => l.source !== "studio")];
}

/** A price is shown only when the server sent a real one. Missing or hidden means "ask the studio", never NaN and never filtered out. */
export const hasCarPrice = (l: Pick<CarListingView, "askingPrice" | "priceHidden">): boolean => !l.priceHidden && typeof l.askingPrice === "number" && Number.isFinite(l.askingPrice) && l.askingPrice > 0;
/**
 * Asking prices are never public: the public listing feed carries no price, so a
 * signed-out visitor is told to sign in rather than shown "Price on request".
 */
export const SIGN_IN_FOR_PRICE = "Sign in for price";
export const carPriceText = (l: Pick<CarListingView, "askingPrice" | "priceHidden">, signedIn: boolean, inr: (paise: number) => string, onRequest = "Price on request"): string =>
  hasCarPrice(l) ? inr(l.askingPrice) : signedIn ? onRequest : SIGN_IN_FOR_PRICE;
