import { useEffect, useState } from "react";
import { Platform, Text, View } from "react-native";
import { brand } from "../tokens/brand.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const g = globalThis as any;

/** True while the browser says there is a connection. Native builds report true (every app ships as a web app today). */
export function useOnline(): boolean {
  const [on, setOn] = useState<boolean>(() => (Platform.OS === "web" && g.navigator ? g.navigator.onLine !== false : true));
  useEffect(() => {
    if (Platform.OS !== "web" || !g.addEventListener) return undefined;
    const up = () => setOn(true);
    const down = () => setOn(false);
    g.addEventListener("online", up);
    g.addEventListener("offline", down);
    return () => { g.removeEventListener("online", up); g.removeEventListener("offline", down); };
  }, []);
  return on;
}

/** A slim bar at the top while the device is offline. It goes away by itself when the connection returns. */
export function OfflineBanner({ message = "No internet. Changes will not save until you reconnect." }: { message?: string }) {
  const online = useOnline();
  if (online) return null;
  return (
    <View testID="offline-banner" accessibilityRole="alert" accessibilityLiveRegion="polite" pointerEvents="none" style={{ position: "absolute", top: 8, left: 16, right: 16, maxWidth: 460, alignSelf: "center", zIndex: 70, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 14, backgroundColor: brand.ink }}>
      <Text style={{ color: brand.onInk, fontSize: 13, fontWeight: "700", textAlign: "center" }}>{message}</Text>
    </View>
  );
}
