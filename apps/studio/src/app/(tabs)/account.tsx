// Me: my day, my week, tell the office something is broken, and the way out (Team design, Dec 2026).
import { useState } from "react";
import { Alert, Platform, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { signOut } from "firebase/auth";
import { STAFF_TEAM_LABEL } from "@autodeck/core";
import { Button, LoadingState } from "@autodeck/ui";
import { floor } from "@autodeck/ui/tokens";
import { CAR_CREDIT } from "@autodeck/ui/web";
import { FloorPage, Hall, HallWords, ListRow, Panel, Section, TopBar, panel } from "../../components/floor-kit";
import { Sheet } from "../../components/Sheet";
import { StaffProblem } from "../../components/staff-problem";
import { useAuth } from "../../hooks/useAuth";
import { useCheckUps } from "../../hooks/useCheckUps";
import { useMyDay } from "../../hooks/useMyDay";
import { useMyWeek } from "../../hooks/useMyWeek";
import { useNewAlerts } from "../../hooks/useNewAlerts";
import { useStudioDay } from "../../hooks/useStudioDay";
import { ADMIN_APPROVAL_ENABLED } from "../../lib/backend-features";
import { auth } from "../../lib/firebase";
import { closedForMe, weekBars } from "../../lib/my-week";

const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

export default function MeScreen() {
  const state = useAuth();
  const router = useRouter();
  const checkUps = useCheckUps();
  const day = useMyDay();
  const today = useStudioDay();
  const alerts = useNewAlerts();
  const ready = state.status === "ready";
  const week = useMyWeek(ready ? state.claims.tenantId : null, day.person?.id ?? null, today);
  const [ask, setAsk] = useState<"broken" | "pin" | "time" | null>(null);
  if (!ready) return <LoadingState />;

  const acts = day.actions;
  const rec = day.record;
  const team = day.person?.team ? `${STAFF_TEAM_LABEL[day.person.team]} team` : state.claims.role === "admin" ? "Office" : "Studio team";
  const breakSince = rec?.breaks?.find((b) => !b.endedAt)?.startedAt;
  const now = !day.ready ? "" : !rec?.checkInAt ? "not checked in yet" : rec.checkOutAt ? `left at ${clock(rec.checkOutAt)}` : breakSince ? `on a break since ${clock(breakSince)}` : `here since ${clock(rec.checkInAt)}`;
  const forgot = closedForMe(week);
  const { bars, total } = weekBars(week, rec, today, Date.now());

  function leave() {
    // Alert.alert with buttons does nothing on the web, so the browser asks there.
    const w = globalThis as { confirm?: (m: string) => boolean };
    const unsent = checkUps?.list().filter((c) => c.waiting).length ?? 0;
    const text = `Sign out of AutoDeck Studio?${unsent ? ` ${unsent === 1 ? "1 check-up has" : `${unsent} check-ups have`} not been sent yet. Sign in again on this phone to send ${unsent === 1 ? "it" : "them"}.` : ""}`;
    if (Platform.OS === "web") { if (typeof w.confirm !== "function" || w.confirm(text)) void signOut(auth); return; }
    Alert.alert("Sign out", text, [{ text: "Cancel", style: "cancel" }, { text: "Sign out", style: "destructive", onPress: () => void signOut(auth) }]);
  }

  return (
    <View style={{ flex: 1 }}>
      {day.confirmDialog}
      <FloorPage label="Me" hall={(
        <Hall low>
          <TopBar />
          <HallWords title={day.person?.name ?? state.user.displayName ?? "Me"} sub={[team, now].filter(Boolean).join(", ")}
            end={acts.in ? <Button label="Check in" size="md" fullWidth={false} loading={day.busy === "in"} disabled={day.busy !== null} onPress={() => void day.run("in")} />
              : acts.out ? <Button label="Check out" {...(day.onBreak ? { accessibilityLabel: "End break and check out" } : {})} size="md" fullWidth={false} loading={day.busy === "out"} disabled={day.busy !== null} onPress={() => void day.run("out")} /> : null}>
            {day.noProfile || day.note || day.readError ? <View style={{ marginTop: 14, gap: 8 }}>
              {day.noProfile ? <Text style={{ fontSize: 13, lineHeight: 20, color: floor.soft }}>The office has not added you to the team list yet, so check in is off.</Text> : null}
              {day.note ? <Text accessibilityRole="alert" style={{ fontSize: 13, lineHeight: 20, color: floor.soft }}>{day.note}</Text> : null}
              {day.readError ? <Button label="Try again" variant="secondary" onPress={day.retry} /> : null}
            </View> : null}
          </HallWords>
        </Hall>
      )}>
        {acts.bs || acts.be ? <Panel>{acts.be
          ? <ListRow title={day.busy === "be" ? "Ending your break" : "You are on a break"} sub="Your hours are paused" end="End break" onPress={() => void day.run("be")} />
          : <ListRow title={day.busy === "bs" ? "Starting your break" : "Take a break"} end="Start" onPress={() => void day.run("bs")} />}</Panel> : null}
        {forgot ? <Panel><ListRow title={`${forgot.day} was closed at ${clock(forgot.at)}`} sub="You did not check out. Left at another time?" long end="Tell" onPress={() => setAsk("time")} /></Panel> : null}
        {total ? (
          <Section title="This week" note={total}>
            <View style={{ ...panel, flexDirection: "row", gap: 10, paddingHorizontal: 16, paddingTop: 18, paddingBottom: 12 }}>
              {bars.map((b) => (
                <View key={b.day} accessible accessibilityLabel={b.spoken} style={{ flex: 1, alignItems: "center", gap: 8 }}>
                  <View style={{ height: 84, width: "100%", maxWidth: 34, justifyContent: "flex-end" }}>
                    <View style={{ height: Math.max(4, Math.round(84 * b.share)), borderRadius: 8, backgroundColor: b.today && b.share ? floor.studio : b.share ? floor.pastBar : floor.track }} />
                  </View>
                  <Text style={{ fontSize: 12, fontWeight: b.today ? "700" : "500", color: b.today ? floor.ink : floor.soft }}>{b.label}</Text>
                </View>
              ))}
            </View>
          </Section>
        ) : null}
        <Panel>
          {ADMIN_APPROVAL_ENABLED ? <ListRow title="Something is broken" sub="Tell the office" end="Tell" onPress={() => setAsk("broken")} /> : null}
          <ListRow title="Alerts" sub={alerts ? `${alerts} not read` : "Bookings, answers, pickups"} end="Open" onPress={() => router.push("/(tabs)/alerts")} />
          {ADMIN_APPROVAL_ENABLED ? <ListRow title="Change my PIN" sub="The office gives you a new one" end="Ask" onPress={() => setAsk("pin")} /> : null}
        </Panel>
        <Section title="At the desk">
          <Panel>
            <ListRow title="Prices" sub="Cars waiting for a price" end="Open" onPress={() => router.push("/(tabs)/service-quotes")} />
            <ListRow title="Pickup and drop" end="Open" onPress={() => router.push("/(tabs)/pickups")} />
            <ListRow title="Store orders" end="Open" onPress={() => router.push("/(tabs)/store-orders")} />
          </Panel>
        </Section>
        <Panel><ListRow title="Sign out" sub={day.person?.phone ?? state.user.email ?? undefined} end="Sign out" onPress={leave} /></Panel>
        <Text style={{ fontSize: 12, lineHeight: 18, color: floor.soft, textAlign: "center" }}>{CAR_CREDIT}</Text>
      </FloorPage>
      <Sheet open={ask !== null} title={ask === "pin" ? "Ask for a new PIN" : ask === "time" ? "When did you leave?" : "Something is broken"} onClose={() => setAsk(null)}>
        {ask ? <StaffProblem key={ask} uid={state.user.uid} tenantId={state.claims.tenantId} studioId={state.claims.studioId ?? null} {...(ask === "pin" ? { start: "I need a new PIN." } : ask === "time" && forgot ? { start: `On ${forgot.day} I left at ` } : {})} /> : null}
      </Sheet>
    </View>
  );
}
