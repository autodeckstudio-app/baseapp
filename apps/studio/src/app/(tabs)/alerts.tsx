import { useEffect, useState } from "react";
import { useRouter } from "expo-router";
import { LoadingState } from "@autodeck/ui";
import { FloorPage, Hall, HallWords, ListRow, Panel, Quiet, Section, TopBar } from "../../components/floor-kit";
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
  const when = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }); };

  const fresh = (a: StaffAlert) => !!seen && a.createdAt > seen;
  const row = (a: StaffAlert) => { const to = alertRoute(a); return <ListRow key={a.id} title={a.title} sub={a.body?.replace(/\.$/, "") || undefined} long end={to ? "Open" : when(a.createdAt)} endSub={to ? when(a.createdAt) : undefined} tone={to ? "link" : "ink"} onPress={to ? () => router.push(to as never) : undefined} />; };
  const unread = (alerts ?? []).filter(fresh);
  const read = (alerts ?? []).filter((a) => !fresh(a));
  return (
    <FloorPage label="Alerts" hall={<Hall low><TopBar onBack={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)"))} /><HallWords title="Alerts" sub={push === "denied" ? "Phone alerts are blocked in this browser" : push === "on" ? "Phone alerts are on" : undefined} /></Hall>}>
      {push === "prompt" ? <Panel><ListRow title="Alerts on this phone" sub="On iPhone, add the app to the Home Screen first" long end="Turn on" onPress={() => void enablePush().then(setPush).catch(() => setPush(pushPermission()))} /></Panel> : null}
      {failed ? <Quiet>Alerts did not load. Check your internet.</Quiet> : alerts === null ? <Quiet>Loading</Quiet> : alerts.length === 0 ? <Quiet>Nothing yet.</Quiet> : null}
      {unread.length ? <Section title="New"><Panel>{unread.map(row)}</Panel></Section> : null}
      {read.length ? <Section title={unread.length ? "Earlier" : ""}><Panel>{read.map(row)}</Panel></Section> : null}
    </FloorPage>
  );
}
