// Screen identity and notifications. Profile lives in bottom navigation; Help lives on the You page.
// One bar for every tab and every inner screen.
import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "expo-router";
import { AppBarView } from "./AppBarView";
import { useAuth } from "../hooks/useAuth";
import { STORE_RELEASE_ENABLED } from "../lib/release-gates";
import { useBag } from "../lib/store-bag";
import { listenToMyNotifications } from "../lib/notification-service";

/** The shared bar with live unread notifications. Guests (no session) see Help instead of the bell. */
export function AppBar({ onBack, trailing }: { onBack?: (() => void) | undefined; trailing?: ReactNode }) {
  const auth = useAuth();
  const router = useRouter();
  const [unread, setUnread] = useState(0), inBag = useBag().reduce((n, l) => n + l.quantity, 0);
  const ready = auth.status === "ready";
  const owner=ready?`${auth.claims.tenantId}:${auth.user.uid}:${auth.customerDocId??""}`:null;
  useEffect(() => {
    setUnread(0);if (auth.status !== "ready") return;let alive=true;
    const stop=listenToMyNotifications(auth.claims.tenantId, auth.user.uid, (n) => {if(alive)setUnread(n.filter((x) => x.readAt === null).length)}, () => undefined);return()=>{alive=false;stop()};
  }, [owner]);
  const go = (p: string) => () => router.push(p as never);
  return <AppBarView onBack={onBack} onHelp={ready ? undefined : go("/(tabs)/help")} onBell={ready ? go("/(tabs)/notifications") : undefined} onBag={STORE_RELEASE_ENABLED ? go("/(tabs)/store") : undefined} unread={unread} inBag={inBag} trailing={trailing} />;
}
