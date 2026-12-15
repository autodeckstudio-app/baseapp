// Customer app web push. The shared logic lives in @autodeck/ui/web; this file supplies Firebase.
// The VAPID value is the public Web Push certificate from the Firebase console (Project settings > Cloud
// Messaging) - public by design. EXPO_PUBLIC_FIREBASE_VAPID_KEY can override it at build time.
import { httpsCallable } from "firebase/functions";
import { createWebPush } from "@autodeck/ui/web";
import { functions } from "./firebase";

export type { PushPermission } from "@autodeck/ui/web";

const FIREBASE_VAPID_PUBLIC_KEY =
  "BM4fcynnn84IEkH5nCi_VSAqUBVvS_xqOUW8Vsf-VAxKNXxVWfTZ-NjebGh5LLZzWjnlO0T_x4Y_-QjdHY8M9vc";

export const { pushAvailable, pushPermission, enablePush, syncPushRegistration, onForegroundPush } = createWebPush({
  vapidKey: process.env["EXPO_PUBLIC_FIREBASE_VAPID_KEY"] ?? FIREBASE_VAPID_PUBLIC_KEY,
  loadMessaging: async () => {
    const { getMessaging, getToken, onMessage } = await import("firebase/messaging");
    const { getApp } = await import("firebase/app");
    const messaging = getMessaging(getApp());
    return {
      getToken: (reg, vapidKey) => getToken(messaging, { vapidKey, serviceWorkerRegistration: reg as ServiceWorkerRegistration }),
      onMessage: (handler) => onMessage(messaging, (p) => handler(p.notification?.title ?? "AutoDeck", p.notification?.body ?? "")),
    };
  },
  saveToken: async (token) => { await httpsCallable(functions, "registerPushToken")({ token }); },
});
