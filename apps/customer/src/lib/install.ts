// Putting the app on the home screen, where it opens full screen. Chrome offers it once, a moment after the page opens,
// so index.html keeps the offer until a page asks for it. iPhones have no offer: there we show the steps. The small
// browsers inside WhatsApp and Instagram cannot do it at all, so there the way out is their own phone browser.
export type InstallWay = "offer" | "iphone" | "inside-android" | "inside-iphone";
type InstallOffer = { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
type Win = { adInstall?: InstallOffer | null; matchMedia?: (q: string) => { matches: boolean }; navigator?: { userAgent?: string; platform?: string; maxTouchPoints?: number; standalone?: boolean }; addEventListener?: (t: string, f: () => void) => void; removeEventListener?: (t: string, f: () => void) => void; location?: { host: string } };
const win = () => globalThis as unknown as Win;

/** Null: it is installed already, or this browser cannot. */
export function installWay(w: Win = win()): InstallWay | null {
  const n = w.navigator, ua = n?.userAgent ?? "";
  if (n?.standalone || w.matchMedia?.("(display-mode: standalone)").matches) return null;
  const iphone = /iPhone|iPad|iPod/.test(ua) || (n?.platform === "MacIntel" && (n.maxTouchPoints ?? 0) > 1);
  if (/Instagram|FBAN|FBAV|WhatsApp|; wv\)/.test(ua)) return iphone ? "inside-iphone" : "inside-android";
  return iphone ? "iphone" : w.adInstall ? "offer" : null;
}
/** Chrome's own question. True when it went on the home screen. */
export async function install(): Promise<boolean> {
  const w = win(), offer = w.adInstall;
  if (!offer) return false;
  // The browser lets one offer be used once.
  w.adInstall = null;
  await offer.prompt();
  return (await offer.userChoice.catch(() => ({ outcome: "dismissed" }))).outcome === "accepted";
}
export function onInstallChange(f: () => void): () => void {
  const w = win();
  w.addEventListener?.("ad-install", f); w.addEventListener?.("appinstalled", f);
  return () => { w.removeEventListener?.("ad-install", f); w.removeEventListener?.("appinstalled", f); };
}
/** Opens this app in Chrome, from inside another Android app. */
export const chromeLink = (host = win().location?.host ?? ""): string => `intent://${host}/#Intent;scheme=https;package=com.android.chrome;end`;
