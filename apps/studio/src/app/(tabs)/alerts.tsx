import { isNightPalette as nightMaterial } from "@autodeck/ui";
import { Platform, Pressable, ScrollView, Text, View } from "react-native";
import { floatCard } from "@autodeck/ui/theme";
import { useEffect, useState } from "react";
import { useRouter } from "expo-router";
import { colors, spacing, typography, Button, LoadingState } from "@autodeck/ui";
import { CanvasTitle } from "../../components/CanvasTitle";
import { useAuth } from "../../hooks/useAuth";
import { alertRoute, alertsSeenAt, listenToMyAlerts, markAlertsSeen, staffPush, type PushPermission, type StaffAlert } from "../../lib/alerts-service";

const { enablePush, pushPermission } = staffPush;

// Alerts for the floor: new and cancelled bookings, the customer's yes or no on extra work, pickups,
// garage quote steps. Phone alerts are optional; this list always works.
export default function AlertsScreen() {
  const auth = useAuth();
  const router = useRouter();
  const [alerts, setAlerts] = useState<StaffAlert[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [seen] = useState(alertsSeenAt);
  const [push, setPush] = useState<PushPermission>(pushPermission);
  const tenantId = auth.status === "ready" ? auth.claims.tenantId : null;
  const uid = auth.status === "ready" ? auth.user.uid : null;

  useEffect(() => {
    if (!tenantId || !uid) return;
    setFailed(false);
    return listenToMyAlerts(tenantId, uid, (a) => { setAlerts(a); markAlertsSeen(); }, () => setFailed(true));
  }, [tenantId, uid]);

  if (auth.status !== "ready") return <LoadingState />;
  const glass = { backgroundColor: colors.surface, ...(Platform.OS === "web" ? floatCard(nightMaterial) : {}) };
  const when = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }); };

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.xl, paddingBottom: 130, width: "100%", maxWidth: 720, alignSelf: "center", gap: spacing.md }}>
      <CanvasTitle eyebrow="Bookings, answers, pickups" title="Alerts" />
      {push === "prompt" ? (
        <View style={{ ...glass, borderRadius: 24, padding: spacing.lg, gap: spacing.sm }}>
          <Text style={{ ...typography.bodyMedium, color: colors.textPrimary }}>Get alerts on this phone</Text>
          <Text style={{ ...typography.caption, color: colors.textMuted }}>On iPhone, add the app to the Home Screen first.</Text>
          <Button label="Turn on phone alerts" onPress={() => void enablePush().then(setPush).catch(() => setPush(pushPermission()))} />
        </View>
      ) : push === "denied" ? <Text style={{ ...typography.caption, color: colors.textMuted }}>Phone alerts are blocked in this browser's settings. This list still updates.</Text> : null}
      {failed ? <Text style={{ ...typography.body, color: colors.error }}>Alerts unavailable right now.</Text> : null}
      {alerts === null && !failed ? <Text style={{ ...typography.caption, color: colors.textMuted }}>Loading alerts…</Text> : null}
      {alerts?.length === 0 ? <Text style={{ ...typography.body, color: colors.textMuted }}>No alerts yet.</Text> : null}
      {alerts?.map((a) => {
        const to = alertRoute(a);
        const fresh = !!seen && a.createdAt > seen;
        return (
          <Pressable key={a.id} accessibilityRole={to ? "button" : "text"} disabled={!to} onPress={() => to && router.push(to as never)} style={{ ...glass, borderRadius: 20, padding: spacing.md, gap: 4, flexDirection: "row", alignItems: "flex-start" }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, marginTop: 7, marginRight: 10, backgroundColor: fresh ? colors.accent : "transparent" }} />
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text style={{ ...typography.bodyMedium, color: colors.textPrimary }}>{a.title}</Text>
              {a.body ? <Text style={{ ...typography.caption, color: colors.textSecondary }}>{a.body}</Text> : null}
              <Text style={{ ...typography.caption, color: colors.textMuted }}>{when(a.createdAt)}</Text>
            </View>
            {to ? <Text style={{ ...typography.caption, color: colors.textSecondary }}>Open</Text> : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
