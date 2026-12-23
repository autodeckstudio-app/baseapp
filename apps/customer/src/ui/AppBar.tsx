// Screen identity and notifications. Profile lives in bottom navigation; Help lives on the You page.
// One header for every tab (Home, Services, Bookings, Garage, You) and every inner screen:
// wordmark, Back on the left, the bell on the right. Signed-out visitors have no You page, so they get Help instead.
import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "expo-router";
import { AppBarView } from "./AppBarView";
import { useAuth } from "../hooks/useAuth";
import { listenToMyNotifications } from "../lib/notification-service";

/** The shared header with live unread notifications. Guests (no session) see Help instead of the bell. */
export function AppBar({ title, onBack, trailing, inlineBack = false }: { inlineBack?: boolean; title: string; textBack?: boolean; onBack?: (() => void) | undefined; trailing?: ReactNode }) {
  const auth = useAuth();
  const router = useRouter();
  const [unread, setUnread] = useState(0);
  const ready = auth.status === "ready";
  const owner=ready?`${auth.claims.tenantId}:${auth.user.uid}:${auth.customerDocId??""}`:null;
  useEffect(() => {
    setUnread(0);if (auth.status !== "ready") return;let alive=true;
    const stop=listenToMyNotifications(auth.claims.tenantId, auth.user.uid, (n) => {if(alive)setUnread(n.filter((x) => x.readAt === null).length)}, () => undefined);return()=>{alive=false;stop()};
  }, [owner]);
  const go = (p: string) => () => router.push(p as never);
  return <AppBarView title={title} onBack={onBack} onHelp={ready ? undefined : go("/(tabs)/help")} onBell={ready ? go("/(tabs)/notifications") : undefined} unread={unread} trailing={trailing} inlineBack={inlineBack} />;
}
