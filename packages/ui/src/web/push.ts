// Web push (FCM) for the Expo web apps. iPhone/iPad: web push only works after the site is added to the
// Home Screen. The app passes in its Firebase calls, so this package does not depend on Firebase itself.

export type PushPermission = "on" | "prompt" | "denied" | "unavailable";
type Messaging = {
  getToken: (registration: unknown, vapidKey: string) => Promise<string>;
  onMessage: (handler: (title: string, body: string) => void) => () => void;
};
export type WebPushDeps = {
  vapidKey: string;
  /** Loads Firebase messaging lazily, so app start never pays for it. */
  loadMessaging: () => Promise<Messaging>;
  /** Saves this device's token on the server (registerPushToken). */
  saveToken: (token: string) => Promise<void>;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const g = globalThis as any;

/**
 * Lets the web app open without internet: the service worker keeps the last page it served (offline-shell.js).
 * The same worker carries web push, because a site can have only one. Never throws and never asks for anything.
 */
export async function registerOfflineShell(): Promise<void> {
  try { await g.navigator?.serviceWorker?.register("/firebase-messaging-sw.js"); } catch { /* private window or blocked worker: the app works as before, online only */ }
}

export function createWebPush(deps: WebPushDeps) {
  const pushAvailable = (): boolean =>
    g.document !== undefined && deps.vapidKey !== "" && g.Notification !== undefined && g.navigator?.serviceWorker !== undefined;

  function pushPermission(): PushPermission {
    if (!pushAvailable()) return "unavailable";
    const p = g.Notification?.permission as string | undefined;
    return p === "granted" ? "on" : p === "denied" ? "denied" : "prompt";
  }

  async function registerToken(): Promise<void> {
    const reg = await g.navigator.serviceWorker.register("/firebase-messaging-sw.js");
    const m = await deps.loadMessaging();
    await deps.saveToken(await m.getToken(reg, deps.vapidKey));
  }

  /** Ask for permission (browser prompt), then register this device's token. */
  async function enablePush(): Promise<"on" | "denied" | "unavailable"> {
    if (!pushAvailable()) return "unavailable";
    if ((await g.Notification.requestPermission()) !== "granted") return "denied";
    await registerToken();
    return "on";
  }

  /** Silent refresh when permission is already granted, so a rotated token self-heals. Never prompts or throws. */
  async function syncPushRegistration(): Promise<void> {
    if (pushPermission() !== "on") return;
    try { await registerToken(); } catch { /* a stale worker or revoked token must not break the session */ }
  }

  /** Foreground pushes: the browser shows nothing while the tab is focused, so the app shows the payload. */
  function onForegroundPush(handler: (title: string, body: string) => void): () => void {
    if (!pushAvailable()) return () => undefined;
    let active = true;
    let unsub: (() => void) | undefined;
    void deps.loadMessaging().then((m) => { if (active) unsub = m.onMessage(handler); }).catch(() => undefined);
    return () => { active = false; unsub?.(); };
  }

  return { pushAvailable, pushPermission, enablePush, syncPushRegistration, onForegroundPush };
}
