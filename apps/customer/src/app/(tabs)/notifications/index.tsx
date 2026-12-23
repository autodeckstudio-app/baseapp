import { ObjectHeader } from "../../../ui/PageScene";
import { StatePanel } from "../../../ui/StatePanel";
import {useSegmentSwipe} from "../../../lib/segment-swipe";
import { inChip, type NotificationChip } from "../../../lib/notification-groups";
import { TabPills } from "../../../ui/CarOverview";
import { glassInner } from "../../../lib/glass";
import { repairText } from "../../../lib/text-repair";
import { invoiceHref } from "../../../lib/invoice-display";
import { useState, useEffect, useCallback } from "react";
import { Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import type { Notification } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { space } from "@autodeck/ui/theme";
import { Icon, useExperienceTheme } from "@autodeck/ui/native";
import { NavIcon } from "../../../ui/NavIcon";
import { Button, Kicker, Loading, Notice, Pane, Screen, T } from "../../../ui/kit";
import { db } from "../../../lib/firebase";
import { enablePush, pushPermission, type PushPermission } from "../../../lib/push";
import { listenToMyNotifications, markNotificationRead } from "../../../lib/notification-service";
import { useAuth } from "../../../hooks/useAuth";
import { clearable, isProtected, loadHidden, saveHidden, visibleNotifications } from "../../../lib/notification-hidden";


export const NOTIFICATIONS_LOAD_TIMEOUT_MS = 12_000;
export const NOTIFICATION_ACTION: Record<string, string> = { VisitIntake: "Review visit", Approval: "Review request", Booking: "View booking", Membership: "View membership", Invoice: "View bill", Message: "Reply" };

function formatWhen(iso: string): string {
  const d = new Date(iso);
  return `${d.toLocaleDateString("en-IN", { day: "numeric", month: "short" })} · ${d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true })}`;
}

export default function NotificationsScreen() {
  const auth = useAuth();
  const router = useRouter();
  const { colors } = useExperienceTheme();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [retryTick, setRetryTick] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [hidden, setHidden] = useState<Set<string>>(() => loadHidden());
  const hide = (ids: string[]) => { const next = new Set([...hidden, ...ids]); setHidden(next); saveHidden(next); };
  const [pushState, setPushState] = useState<PushPermission>(() => pushPermission());

  const load = useCallback(() => {
    setNotifications([]);if (auth.status !== "ready") return undefined;let alive=true;
    setLoading(true);
    setError(null);
    const stop=listenToMyNotifications(
      auth.claims.tenantId,
      auth.user.uid,
      (data) => {
        if(!alive)return;setError(null);
        setNotifications(data);
        setLoading(false);
      },
      (err) => {
        if(!alive)return;setError("Your updates could not load. Check your connection and retry.");
        setLoading(false);
      },
    );return()=>{alive=false;stop()};
  }, [auth.status,auth.status==="ready"?auth.user.uid:null,auth.status==="ready"?auth.claims.tenantId:null]);

  useEffect(() => {
    const unsub = load();
    return unsub;
  }, [load, retryTick]);

  // Never sit on "Checking for updates" for ever (a direct page load once hung 20 s+): signed-out stops at once, a slow load ends in a retry.
  useEffect(() => {
    if (auth.status === "unauthenticated" || auth.status === "authenticated_no_claims") { setLoading(false); setError("Sign in again to see your updates."); return undefined; }
    if (!loading) return undefined;
    const t = setTimeout(() => { setLoading(false); setError("This is taking longer than expected. Check your connection and try again."); }, NOTIFICATIONS_LOAD_TIMEOUT_MS);
    return () => clearTimeout(t);
  }, [loading, auth.status, retryTick]);

  // Opening the list reads everything on it: mark each unread item read once,
  // and show it read right away instead of waiting for the server round trip.
  const [asked] = useState(() => new Set<string>());
  useEffect(() => {
    const fresh = notifications.filter((n) => n.readAt === null && !asked.has(n.id));
    if (fresh.length === 0) return;
    for (const n of fresh) {
      asked.add(n.id);
      void markNotificationRead(n.id).catch(() => asked.delete(n.id));
    }
  }, [notifications, asked]);

  async function handlePress(n: Notification) {
    if (!n.readAt) void markNotificationRead(n.id).catch(() => undefined);

    if(n.entityType==="VisitIntake"&&n.entityId){router.push({pathname:"/(tabs)/bookings",params:{estimateId:n.entityId}});return;}
    if (n.entityType === "Booking" && n.entityId) {
      // Back from this booking returns here, to the same Notifications page.
      router.push({ pathname: "/(tabs)/bookings/[id]", params: { id: n.entityId, returnTo: "notifications" } });
      return;
    }
    if (n.entityType === "Message") {
      router.navigate("/(tabs)/messages");
      return;
    }
    if (n.entityType === "Membership") {
      router.navigate("/(tabs)/membership");
      return;
    }
    if (n.entityType === "Quote") {
      router.navigate("/(tabs)/quotes");
      return;
    }
    if (n.entityType === "Vehicle" && n.entityId) {
      router.push({ pathname: "/(tabs)/garage/[id]", params: { id: n.entityId, returnTo: "notifications" } });
      return;
    }
    if (n.entityType === "StoreOrder" && n.entityId) {
      router.push({ pathname: "/(tabs)/store/order/[id]", params: { id: n.entityId } });
      return;
    }
    if (n.entityType === "Listing") {
      router.navigate("/(tabs)/cars?tab=sell");
      return;
    }
    if (n.entityType === "Gift") {
      router.navigate("/(tabs)/gifts");
      return;
    }
    if (n.entityType === "Approval" && n.entityId) {
      router.push(`/(tabs)/approvals/${n.entityId}`);
      return;
    }
    if (n.entityType === "Invoice" && n.entityId) {
      // entityId is the invoice id: open that exact invoice (the rules still
      // decide whether this customer may read it).
      router.push(invoiceHref(n.entityId));
    }
  }

  const [chip, setChip] = useState<NotificationChip>("all");
  const notificationSwipe=useSegmentSwipe(["all","bookings","papers","club"] as const,()=>chip,setChip);
  const shown = inChip(visibleNotifications(notifications, hidden), chip);
  const canClear = chip === "all" && clearable(shown).length > 0;

  if (loading) return <Loading label="Checking for updates" />;
  if (error) {
    return (
      <Screen>
        <Notice title="Can't load notifications" body={error} action={<Button icon="refresh" label="Retry" onPress={() => setRetryTick((n) => n + 1)} />} />
      </Screen>
    );
  }

  return (
    <Screen header={<ObjectHeader object="bell" title="Notifications" trailing={canClear ? <Button kind="quiet" label="Clear all" onPress={() => hide(clearable(shown))} /> : null} />}>
      <View testID="notification-tab-swipe" {...notificationSwipe.handlers} style={[{gap:20,minHeight:320},notificationSwipe.style]}>
      <TabPills tabs={[{ key: "all", label: "All" }, { key: "bookings", label: "Bookings" }, { key: "papers", label: "Papers" }, { key: "club", label: "Club" }]} value={chip} onChange={setChip} />
      {pushState === "prompt" && pushPermission() === "prompt" ? (
        <Notice
          title="Get updates on this device"
          body="Turn on alerts so booking updates reach you even when the app is closed."
          action={<Button label="Turn on alerts" onPress={() => void enablePush().then((r) => setPushState(r)).catch(() => setPushState(pushPermission()))} />}
        />
      ) : null}
      {shown.length === 0 ? (
        <StatePanel icon="bell" title="You are all caught up" body="Booking and service updates show here. Older read updates hide from this list." />
      ) : (
        <View style={{ gap: space.line }}>
          {shown.map((item) => {
            const unread = item.readAt === null && !asked.has(item.id);
            return (
              <View key={item.id}>
                <Pane pad="inset">
                  {/* One tap area for the card text; its two small buttons sit beside it, never inside it (a button inside a button is invalid on web). */}
                  <View style={{ flexDirection: "row", alignItems: "flex-start", gap: space.line }}>
                    <Pressable accessibilityRole="button" accessibilityLabel={repairText(item.title)} onPress={() => void handlePress(item)} style={({ pressed }) => ({ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "flex-start", gap: space.line, opacity: pressed ? 0.85 : 1 })}>
                      <View style={{ width: 48, height: 48, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: unread ? "rgba(236,134,56,0.22)" : glassInner.backgroundColor }}>
                        <NavIcon name="bell" color={unread ? colors.accent : colors.textSecondary} size={20} cut="#18181C" />
                      </View>
                      <View style={{ flex: 1, minWidth: 0, gap: 9 }}>
                        <T role="bodyStrong">{repairText(item.title)}</T>
                        <T role="caption" tone="secondary">{repairText(item.body)}</T>
                        <T role="caption" tone="tertiary">{formatWhen(item.createdAt)}</T>
                      </View>
                    </Pressable>
                    {unread ? <View style={{ width: 8, height: 8, borderRadius: 4, marginTop: 6, backgroundColor: colors.accent }} /> : null}
                  </View>
                  {NOTIFICATION_ACTION[item.entityType ?? ""] || !isProtected(item) ? (
                    <View style={{ marginLeft: 48 + space.line, flexDirection: "row", alignItems: "center", gap: 16, marginTop: 9 }}>
                      {NOTIFICATION_ACTION[item.entityType ?? ""] ? (
                        <Pressable accessibilityRole="button" accessibilityLabel={NOTIFICATION_ACTION[item.entityType ?? ""]} onPress={() => void handlePress(item)} style={({ pressed }) => ({ minHeight: 36, borderRadius: 9999, paddingHorizontal: 14, justifyContent: "center", backgroundColor: ["Approval","VisitIntake"].includes(item.entityType??"") ? "rgba(236,134,56,0.22)" : glassInner.backgroundColor, opacity: pressed ? 0.8 : 1 })}>
                          <T role="caption" style={{ fontWeight: "700", color: colors.textPrimary }}>{NOTIFICATION_ACTION[item.entityType ?? ""]}</T>
                        </Pressable>
                      ) : null}
                      {!isProtected(item) ? (
                        <Pressable accessibilityRole="button" accessibilityLabel="Dismiss notification" hitSlop={8} onPress={() => hide([item.id])} style={{ minHeight: 36, justifyContent: "center" }}>
                          <T role="caption" tone="tertiary">Dismiss</T>
                        </Pressable>
                      ) : null}
                    </View>
                  ) : null}
                </Pane>
              </View>
            );
          })}
        </View>
      )}
      </View>
    </Screen>
  );
}
