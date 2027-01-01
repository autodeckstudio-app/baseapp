// The early HTML bridge owns the single-use browser event; screens only subscribe.
export type InstallMode = "prompt" | "ios" | "android" | "in-app";
export type InstallEvent = { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
type Bridge = { event: InstallEvent | null; installed: boolean; homeDismissed: boolean; subscribe: (fn: () => void) => () => void; notify: () => void };
type Browser = {
  __autodeckInstall?: Bridge;
  navigator?: { userAgent?: string; maxTouchPoints?: number; platform?: string; standalone?: boolean };
  matchMedia?: (query: string) => { matches: boolean };
  localStorage?: { getItem: (key: string) => string | null; setItem: (key: string, value: string) => void };
};
const browser = () => globalThis as unknown as Browser;
const KEY = "autodeck.install.snoozeUntil";
const WEEK = 7 * 24 * 60 * 60 * 1000;

export function installMode(onHome: boolean): InstallMode | null {
  const w = browser(), n = w.navigator, bridge = w.__autodeckInstall;
  if (bridge?.installed || n?.standalone || w.matchMedia?.("(display-mode: standalone)").matches || w.matchMedia?.("(display-mode: fullscreen)").matches) return null;
  if (onHome) {
    if (bridge?.homeDismissed) return null;
    try { if (Number(w.localStorage?.getItem(KEY) ?? 0) > Date.now()) return null; } catch { /* blocked storage must not block the app */ }
  }
  const ua = n?.userAgent ?? "";
  const ios = /iPhone|iPad|iPod/i.test(ua) || (n?.platform === "MacIntel" && (n?.maxTouchPoints ?? 0) > 1);
  const android = /Android/i.test(ua);
  if ((ios || android) && /Instagram|FBAN|FBAV|FB_IAB|WhatsApp|Line\//i.test(ua)) return "in-app";
  if (bridge?.event) return "prompt";
  if (ios) return "ios";
  // Some Android browsers omit beforeinstallprompt: keep manual instructions on You.
  if (android && !onHome) return "android";
  return null;
}

export function subscribeInstall(fn: () => void): () => void {
  return browser().__autodeckInstall?.subscribe(fn) ?? (() => undefined);
}
export function snoozeInstall(): void {
  const w = browser(), bridge = w.__autodeckInstall;
  if (bridge) bridge.homeDismissed = true;
  try { w.localStorage?.setItem(KEY, String(Date.now() + WEEK)); } catch { /* optional */ }
  bridge?.notify();
}

export async function requestInstall(): Promise<boolean> {
  const bridge = browser().__autodeckInstall;
  const event = bridge?.event;
  if (!event || !bridge) return false;
  // Consume the offer before invoking it, so even a second mounted card cannot reuse it.
  bridge.event = null;
  try {
    await event.prompt();
    const result = await event.userChoice;
    if (result.outcome === "accepted") bridge.installed = true;
    else snoozeInstall();
    return result.outcome === "accepted";
  } catch {
    return false;
  } finally {
    bridge.notify();
  }
}
