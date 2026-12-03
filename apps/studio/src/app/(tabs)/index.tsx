import {useStudioDay} from '../../hooks/useStudioDay';
import{MyDayActions,type MyDayAction}from'../../components/MyDayActions';
import { CanvasTitle } from "../../components/CanvasTitle";
import { isNightPalette as nightMaterial } from "@autodeck/ui";
import { Platform as NightPlatform, Pressable } from "react-native";
import { floatCard } from "@autodeck/ui/theme";
import { useState, useEffect } from "react";
import { View, Text, ScrollView, useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "../../hooks/useAuth";
import { listenToJobsByDate, listenToStandby } from "../../lib/studio-service";
import type { ServiceJob } from "@autodeck/core";
import { colors, spacing, typography, JobCard, LoadingState, ErrorState, Button } from "@autodeck/ui";
import { FadeUp } from "@autodeck/ui/native";
import { useJobLabels } from "../../hooks/useBayNames";
import { useJobPeople } from "../../hooks/useJobPeople";
import { useMyDay } from "../../hooks/useMyDay";
import { useFloorScope } from "../../hooks/useFloorScope";
import { jobInScope } from "../../lib/team-scope";
import { FloorScopeSwitch } from "../../components/FloorScopeSwitch";
import { useComingToday } from "../../hooks/useComingToday";
import { VISIT_WINDOW_LABEL } from "@autodeck/core";

export default function TodaysJobsScreen() {
  const router = useRouter();
  const authState = useAuth();
  const dayKey=useStudioDay();
  const [standby, setStandby] = useState<ServiceJob[]>([]);
  const [jobs, setJobs] = useState<ServiceJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [queueReady, setQueueReady] = useState(false);
  const studioId = authState.status === "ready" ? authState.claims.studioId : null;
  const tenantId = authState.status === "ready" ? authState.claims.tenantId : null;

  const owner=authState.status==="ready"?`${tenantId}:${studioId}:${authState.user.uid}`:null;
  const feedScope=`${owner}:${dayKey}`;
  const [sourceScope,setSourceScope]=useState<string|null>(null);
  const { width } = useWindowDimensions();
  const day = useMyDay();
  const floor = useFloorScope();
  const coming = useComingToday(studioId);
  const labels = useJobLabels(studioId,owner,tenantId);
  const people = useJobPeople([...jobs, ...standby],owner,tenantId);
  useEffect(() => {
    setJobs([]);setStandby([]);setSourceScope(null);setError(null);setLoading(true);setQueueReady(false);
    if (!studioId || !tenantId || !owner) return undefined;
    let active=true;
    setLoading(true); setQueueReady(false); setError(null);
    const unsub = listenToJobsByDate(
      tenantId,
      studioId,
      dayKey,
      (data) => {
        if(!active)return;
        setSourceScope(feedScope);setJobs(data);
        setLoading(false);
      },
      (err) => {
        if(active){setSourceScope(feedScope);setError(err.message); setLoading(false);}
      },
    );
    const queueUnsub = listenToStandby(tenantId, studioId, data => { if(active){setStandby(data); setQueueReady(true);} }, err => { if(active){setSourceScope(feedScope);setError(err.message); setQueueReady(true);} });
    return () => { active=false;unsub(); queueUnsub(); };
  }, [studioId, tenantId, owner, dayKey, attempt]);

  if (authState.status === "ready" && !studioId) return <ErrorState title="No studio assigned" message="This account is not linked to a studio yet. Ask an admin to assign one." onRetry={() => setAttempt(n => n + 1)} />;
  if (sourceScope!==feedScope) return <LoadingState label="Loading studio floor" />;
  if (error) return <ErrorState title="Floor unavailable" message={error} onRetry={() => setAttempt(n => n + 1)} />;
  if (loading || !queueReady) return <LoadingState label="Loading studio floor" />;

  // Studio or garage staff see their own floor first; "All" shows everything. Office and "both" always see all.
  const bayType: Record<string, string> = Object.fromEntries(labels.bayList.map((b) => [b.id, b.bayType]));
  const mine = (j: ServiceJob) => jobInScope(j, floor.types, bayType, labels.serviceBayType);
  const activeJobs = jobs.filter((j) => j.status !== "STANDBY" && j.status !== "DELIVERED" && j.status !== "CANCELLED").filter(mine);
  const waiting = standby.filter(mine);

  const longDate = new Date().toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long" });

  const glass = { backgroundColor: colors.surface, ...(NightPlatform.OS === "web" ? floatCard(nightMaterial) : {}) };
  const wide = width >= 900;
  // Today as a to-do list, in the order cars move: coming, parked, working, ready to give back.
  const working = activeJobs.filter((j) => j.status !== "READY_FOR_DELIVERY");
  const readyJobs = activeJobs.filter((j) => j.status === "READY_FOR_DELIVERY");
  const card = (j: ServiceJob, index: number) => (
    <FadeUp key={j.id} delay={Math.min(index, 5) * 50}>
      <JobCard job={j} carName={people.car(j)} customerName={people.customer(j)} viewDate={dayKey} bayName={labels.bays[j.bayId]} serviceName={labels.services[j.serviceId]} onPress={() => router.push(`/(tabs)/jobs/${j.id}`)} />
    </FadeUp>
  );
  const Lane = ({ title, count, children, more }: { title: string; count: number; children?: React.ReactNode; more?: { label: string; to: string } }) => (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
        <Text style={{ ...typography.title, color: colors.textPrimary }}>{title}</Text>
        <Text style={{ ...typography.caption, color: colors.textMuted }}>{count} {count === 1 ? "car" : "cars"}</Text>
      </View>
      {children}
      {more ? <Pressable accessibilityRole="button" accessibilityLabel={more.label} onPress={() => router.push(more.to as never)} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 4 }}><Text style={{ ...typography.bodyMedium, color: colors.textPrimary, textDecorationLine: "underline" } as never}>{more.label}</Text></Pressable> : null}
    </View>
  );
  const empty = (text: string) => <Text style={{ ...typography.body, color: colors.textMuted, ...glass, borderRadius: 16, padding: spacing.md }}>{text}</Text>;
  const jobsList = (
    <View style={{ flex: 1, gap: spacing.lg }}>
      <Lane title="Coming today" count={coming.length} more={{ label: "See all cars coming in", to: "/(tabs)/expected" }}>
        {coming.slice(0, 3).map((v) => <View key={v.id} style={{ ...glass, borderRadius: 16, padding: spacing.md, gap: 2 }}><Text style={{ ...typography.bodyMedium, color: colors.textPrimary }}>{v.vehicleLabel}</Text><Text style={{ ...typography.caption, color: colors.textMuted }}>{VISIT_WINDOW_LABEL[v.window]} · {v.lines.map((l) => l.name).join(", ")}</Text></View>)}
        {coming.length ? null : empty("No booked cars coming today.")}
      </Lane>
      <Lane title="Parked, waiting" count={waiting.length} more={{ label: "Cars waiting for a price", to: "/(tabs)/service-quotes" }}>
        {waiting.length ? waiting.map(card) : empty("No car is waiting for a bay.")}
      </Lane>
      <Lane title="Working now" count={working.length}>
        {working.length ? working.map(card) : empty("No car is being worked on. New cars show here when they arrive.")}
      </Lane>
      <Lane title="Ready to give back" count={readyJobs.length}>
        {readyJobs.length ? readyJobs.map(card) : empty("Nothing ready yet.")}
      </Lane>
    </View>
  );
  return (
    <View style={{ flex: 1 }}>
    {day.confirmDialog}
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.xl, paddingBottom: 130, flexGrow: 1, width: "100%", maxWidth: 1040, alignSelf: "center", gap: spacing.lg }}>
      <View style={{ flexDirection: wide ? "row" : "column", alignItems: wide ? "flex-end" : "flex-start", justifyContent: "space-between", gap: spacing.md, }}>
        {/* Same title block as Bays, Pickups, Calendar, Lookup and Account. */}
        <CanvasTitle eyebrow={longDate} title="Today" />
        <View style={{ width: wide ? 260 : "100%" }}>
          <Button label="New car" onPress={() => router.push("/(tabs)/walkin")} fullWidth />
        </View>
      </View>
      <FloorScopeSwitch team={floor.team} showAll={floor.showAll} onChange={floor.setShowAll} />
      <View accessibilityLabel="My day" style={{ ...glass, borderRadius: 20, padding: spacing.lg, gap: spacing.sm }}>
        <Text style={{ ...typography.caption, color: colors.textMuted, textTransform: "uppercase", letterSpacing: 1.2, fontWeight: "600" } as never}>My day</Text>
        <Text style={{ ...typography.title, color: colors.textPrimary }}>{day.ready ? day.state : day.readError ? "Your day is unavailable" : day.noProfile ? "No staff profile is linked to this account yet. Ask your admin." : "Checking your day..."}</Text>
        {day.readError?<Button label="Retry your day" variant="secondary" onPress={day.retry}/>:null}
        {day.note ? <Text style={{ ...typography.caption, color: colors.textMuted }}>{day.note}</Text> : null}
        <MyDayActions actions={[
          ...(day.ready?[
            ...(day.actions.in?[{key:'in',label:'Check in',icon:'check' as const,busy:day.busy==='in',disabled:day.busy!==null,onPress:()=>void day.run('in')}]:[]),
            ...(day.actions.out?[{key:'out',label:'Check out',accessibilityLabel:day.onBreak?'End break & check out':'Check out',icon:'close' as const,busy:day.busy==='out',disabled:day.busy!==null,onPress:()=>void day.run('out')}]:[]),
          ]:[]),
          {key:'pickups',label:'Pickup and drop',icon:'car',onPress:()=>router.push('/(tabs)/pickups')},
                  ] as MyDayAction[]}/>
      </View>
      <View style={{ flexDirection: wide ? "row" : "column", gap: spacing.lg, alignItems: wide ? "flex-start" : "stretch" }}>
        {jobsList}
      </View>
    </ScrollView>
    </View>
  );
}
