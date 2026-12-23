import { L } from "../../lib/language";
import {useStudioDay} from '../../hooks/useStudioDay';
import{MyDayActions,type MyDayAction}from'../../components/MyDayActions';
import { CanvasTitle } from "../../components/CanvasTitle";
import { useNewAlerts } from "../../hooks/useNewAlerts";
import { isNightPalette as nightMaterial } from "@autodeck/ui";
import { Platform as NightPlatform, Pressable } from "react-native";
import { floatCard } from "@autodeck/ui/theme";
import { useState, useEffect } from "react";
import { View, Text, ScrollView, useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "../../hooks/useAuth";
import { listenToJobsByDate, listenToStandby } from "../../lib/studio-service";
import type { ServiceJob } from "@autodeck/core";
import { colors, floor as board, spacing, typography, LoadingState, ErrorState, Button } from "@autodeck/ui";
import { FadeUp } from "@autodeck/ui/native";
import { useJobLabels } from "../../hooks/useBayNames";
import { useJobPeople } from "../../hooks/useJobPeople";
import { useMyDay } from "../../hooks/useMyDay";
import { useFloorScope } from "../../hooks/useFloorScope";
import { jobInScope } from "../../lib/team-scope";
import { FloorScopeSwitch } from "../../components/FloorScopeSwitch";
import { useComingToday } from "../../hooks/useComingToday";
import { VISIT_WINDOW_LABEL, visitTiming, quoteBlocksWork } from "@autodeck/core";
import { waitingDetail } from "../../lib/waiting-row";
import { NEXT_STEP_LABEL, STAGE_LABEL, isGarageType } from "../../lib/next-step";
import { CheckUpsOnPhone } from "../../components/CheckUpsOnPhone";
import { NextStepCard } from "../../components/NextStepCard";
import { useQuoteStatusByBooking } from "../../hooks/useQuoteStatusByBooking";

export default function TodaysJobsScreen() {
  const router = useRouter();
  const newAlerts = useNewAlerts();
  const authState = useAuth();
  const dayKey=useStudioDay();
  const [standby, setStandby] = useState<ServiceJob[]>([]);
  const [jobs, setJobs] = useState<ServiceJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [queueReady, setQueueReady] = useState(false);
  const [focus, setFocus] = useState<null | "coming" | "parked" | "late" | "working" | "ready">(null);
  const [hintClosed, setHintClosed] = useState(false);
  const [allLate, setAllLate] = useState(false);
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
  const quotes = useQuoteStatusByBooking(tenantId, studioId, dayKey);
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
  // Without a signal the floor may never load; check-ups kept on this phone still open from here.
  const kept = <View style={{ padding: spacing.lg, paddingBottom: 0 }}><CheckUpsOnPhone /></View>;
  if (sourceScope!==feedScope) return <View style={{ flex: 1 }}>{kept}<LoadingState label="Loading studio floor" /></View>;
  if (error) return <View style={{ flex: 1 }}>{kept}<ErrorState title="Floor unavailable" message={error} onRetry={() => setAttempt(n => n + 1)} /></View>;
  if (loading || !queueReady) return <View style={{ flex: 1 }}>{kept}<LoadingState label="Loading studio floor" /></View>;

  // Studio or garage staff see their own floor first; "All" shows everything. Office and "both" always see all.
  const bayType: Record<string, string> = Object.fromEntries(labels.bayList.map((b) => [b.id, b.bayType]));
  const mine = (j: ServiceJob) => jobInScope(j, floor.types, bayType, labels.serviceBayType);
  const activeJobs = jobs.filter((j) => j.status !== "STANDBY" && j.status !== "DELIVERED" && j.status !== "CANCELLED").filter(mine);
  const waiting = standby.filter(mine);

  const longDate = new Date().toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long" });

  // Board look: light grey ground, white cards. Night keeps its own surfaces.
  const glass = { backgroundColor: nightMaterial ? colors.surface : board.card, ...(NightPlatform.OS === "web" ? floatCard(nightMaterial) : {}) };
  const wide = width >= 900;
  // Today as a to-do list, in the order cars move: coming, parked, working, ready to give back.
  const nowMs = Date.now();
  // A job whose quote is not approved yet is never late: it stays in its lane with "Quote pending" (QA-10).
  const quoteOf = (j: ServiceJob) => (j.bookingId ? quotes[j.bookingId] : undefined);
  const late = activeJobs.filter((j) => j.status !== "READY_FOR_DELIVERY" && visitTiming({ ...j, quoteStatus: quoteOf(j) }, nowMs).phase === "overrun");
  const working = activeJobs.filter((j) => j.status !== "READY_FOR_DELIVERY" && !late.includes(j));
  const readyJobs = activeJobs.filter((j) => j.status === "READY_FOR_DELIVERY");
  const typeOf = (j: ServiceJob) => (j.bayId ? bayType[j.bayId] : undefined) ?? labels.serviceBayType[j.serviceId];
  const card = (j: ServiceJob, index: number) => {
    const timing = visitTiming({ ...j, quoteStatus: quoteOf(j) }, nowMs);
    const isLate = timing.phase === "overrun" && j.status !== "READY_FOR_DELIVERY";
    return (
      <FadeUp key={j.id} delay={Math.min(index, 5) * 50}>
        <NextStepCard car={people.car(j) || "Car"} detail={[labels.services[j.serviceId] ?? j.lines?.[0]?.name, people.customer(j)].filter(Boolean).join(" · ")}
          place={labels.bays[j.bayId] ?? undefined} garage={isGarageType(typeOf(j))} stage={STAGE_LABEL[j.status] ?? j.status}
          stageNote={isLate ? timing.label.replace("Over planned end by ", "") + " late" : quoteBlocksWork(quoteOf(j)) ? "Quote pending" : undefined} late={isLate}
          next={quoteBlocksWork(quoteOf(j)) ? "See price" : NEXT_STEP_LABEL[j.status] ?? "Open job"} onPress={() => router.push(`/(tabs)/jobs/${j.id}`)} />
      </FadeUp>
    );
  };
  const row = (j: ServiceJob, n?: number, note?: string, detail?: string) => (
    <Pressable key={j.id} accessibilityRole="button" accessibilityLabel={detail ? `${people.car(j)}, ${detail}` : people.car(j)} onPress={() => router.push(`/(tabs)/jobs/${j.id}`)}
      style={{ ...glass, borderRadius: 16, minHeight: 48, paddingHorizontal: spacing.md, paddingVertical: 10, flexDirection: "row", alignItems: "center", gap: 10 }}>
      {n ? <Text style={{ ...typography.bodyMedium, color: colors.textMuted, minWidth: 16 }}>{n}</Text> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ ...typography.bodyMedium, color: colors.textPrimary }}>{people.car(j)}</Text>
        {detail ? <Text numberOfLines={1} style={{ ...typography.caption, color: colors.textMuted }}>{detail}</Text> : null}
      </View>
      {note ? <Text numberOfLines={1} style={{ ...typography.caption, color: colors.error, flexShrink: 0 }}>{note}</Text> : null}
    </Pressable>
  );
  const Lane = ({ title, count, children, more }: { title: string; count: number; children?: React.ReactNode; more?: { label: string; to: string } }) => (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
        <Text style={{ ...typography.title, color: colors.textPrimary }}><L>{title}</L></Text>
        <Text style={{ ...typography.caption, color: colors.textMuted }}>{count} {count === 1 ? "car" : "cars"}</Text>
      </View>
      {children}
      {more ? <Pressable accessibilityRole="button" accessibilityLabel={more.label} onPress={() => router.push(more.to as never)} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 4 }}><Text style={{ ...typography.bodyMedium, color: colors.textPrimary, textDecorationLine: "underline" } as never}>{more.label}</Text></Pressable> : null}
    </View>
  );
  const empty = (text: string) => <Text style={{ ...typography.body, color: colors.textMuted, ...glass, borderRadius: 16, padding: spacing.md }}>{text}</Text>;
  const show = (k: NonNullable<typeof focus>) => focus === null || focus === k;
  // Tap a tile to see only that lane; tap it again to see everything.
  const tiles: { key: NonNullable<typeof focus>; label: string; n: number; tone?: string }[] = [
    { key: "parked", label: "Waiting", n: waiting.length },
    { key: "working", label: "Working", n: working.length },
    { key: "ready", label: "Ready", n: readyJobs.length },
    { key: "late", label: "Late", n: late.length, ...(late.length ? { tone: colors.error } : {}) },
  ];
  const strip = (
    <View accessibilityRole="tablist" style={{ flexDirection: "row", flexWrap: "nowrap", gap: 8 }}>
      {tiles.map((t) => (
        <Pressable key={t.key} accessibilityRole="tab" accessibilityState={{ selected: focus === t.key }} accessibilityLabel={`${t.label}, ${t.n}`} onPress={() => setFocus(focus === t.key ? null : t.key)}
          style={{ ...glass, flexGrow: 1, flexBasis: 0, minWidth: 0, borderRadius: 20, paddingVertical: 12, paddingHorizontal: 10, alignItems: "flex-start", ...(focus === t.key ? ({ backgroundColor: board.studio, borderWidth: 0 } as object) : {}) }}>
          <Text style={{ fontSize: 28, lineHeight: 30, fontWeight: "700", letterSpacing: -0.8, color: focus === t.key ? board.onInk : t.tone ?? colors.textPrimary, fontVariant: ["tabular-nums"] } as never}>{t.n}</Text>
          <Text numberOfLines={1} style={{ ...typography.caption, fontSize: 12, color: focus === t.key ? board.onInk : colors.textMuted }}><L>{t.label}</L></Text>
        </Pressable>
      ))}
    </View>
  );
  const pair = (a: React.ReactNode, b: React.ReactNode) => (
    <View style={{ flexDirection: wide ? "row" : "column", gap: spacing.lg, alignItems: "flex-start" }}>
      {a ? <View style={{ flex: 1, width: "100%" }}>{a}</View> : null}
      {b ? <View style={{ flex: 1, width: "100%" }}>{b}</View> : null}
    </View>
  );
  const comingLane = show("coming") && (focus === "coming" || coming.length > 0) ? <Lane title="Coming today" count={coming.length} more={{ label: "See all cars coming in", to: "/(tabs)/expected" }}>
    {coming.slice(0, 3).map((v) => <View key={v.id} style={{ ...glass, borderRadius: 16, padding: spacing.md, flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 }}><Text numberOfLines={1} style={{ ...typography.bodyMedium, color: colors.textPrimary, flexShrink: 1 }}>{v.vehicleLabel}</Text><Text numberOfLines={1} style={{ ...typography.caption, color: colors.textMuted, flexShrink: 1, textAlign: "right" }}>{VISIT_WINDOW_LABEL[v.window]} · {v.lines.map((l) => l.name).join(", ")}</Text></View>)}
    {coming.length ? null : empty("No booked cars today.")}
  </Lane> : null;
  const readyLane = show("ready") && (focus === "ready" || readyJobs.length > 0) ? <Lane title="Ready to give back" count={readyJobs.length}>
    {readyJobs.length ? readyJobs.map(card) : empty("Nothing ready yet.")}
  </Lane> : null;
  const workingLane = show("working") && (focus === "working" || working.length > 0) ? <Lane title="Do next" count={working.length}>
    {working.length ? working.map(card) : empty("No car is being worked on. Cars show here when work starts.")}
  </Lane> : null;
  const parkedLane = show("parked") && (focus === "parked" || waiting.length > 0) ? <Lane title="Waiting for a bay" count={waiting.length} more={{ label: "Cars waiting for a price", to: "/(tabs)/service-quotes" }}>
    {waiting.length ? waiting.map((j, i) => row(j, i + 1, undefined, [quoteBlocksWork(quoteOf(j)) ? "Quote pending" : "", waitingDetail(j)].filter(Boolean).join(" · "))) : empty("No car is waiting for a bay.")}
  </Lane> : null;
  const jobsList = (
    <View style={{ flex: 1, gap: spacing.lg }}>
      {late.length && show("late") ? (
        <Lane title="Running late" count={late.length}>
          {(allLate ? late : late.slice(0, 3)).map((j) => row(j, undefined, visitTiming({ ...j, quoteStatus: quoteOf(j) }, nowMs).label.replace("Over planned end by ", "") + " late"))}
          {late.length > 3 ? <Pressable accessibilityRole="button" onPress={() => setAllLate(v => !v)} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 4 }}><Text style={{ ...typography.bodyMedium, color: colors.textPrimary, textDecorationLine: "underline" } as never}>{allLate ? "Show fewer" : `Show all ${late.length}`}</Text></Pressable> : null}
        </Lane>
      ) : focus === "late" ? empty("No car is running late.") : null}
      {focus === null || focus === "ready" || focus === "coming" ? pair(readyLane, comingLane) : null}
      {focus === null || focus === "working" || focus === "parked" ? pair(workingLane, parkedLane) : null}
    </View>
  );
  return (
    <View style={{ flex: 1 }}>
    {day.confirmDialog}
    <ScrollView style={{ flex: 1, ...(nightMaterial ? {} : { backgroundColor: board.ground }) }} contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.xl, paddingBottom: 130, flexGrow: 1, width: "100%", maxWidth: 1180, alignSelf: "center", gap: spacing.lg }}>
      {/* Same title block as Bays, Pickups, Calendar, Lookup and Account. New car lives in the tab bar. */}
      <CanvasTitle eyebrow={longDate} title="Today" />
      <CheckUpsOnPhone />
      <FloorScopeSwitch team={floor.team} showAll={floor.showAll} onChange={floor.setShowAll} />
      {strip}
      {day.noProfile && !day.ready ? null : (
      <View accessibilityLabel="My day" style={{ ...glass, borderRadius: 20, padding: spacing.lg, gap: spacing.sm }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <Text style={{ ...typography.caption, color: colors.textMuted, textTransform: "uppercase", letterSpacing: 1.2, fontWeight: "600" } as never}><L>My day</L></Text>
        </View>
        <Text style={{ ...typography.title, color: colors.textPrimary }}>{day.ready ? day.state : day.readError ? "Your day is unavailable" : "Checking your day..."}</Text>
        {day.readError?<Button label="Retry your day" variant="secondary" onPress={day.retry}/>:null}
        {day.note ? <Text style={{ ...typography.caption, color: colors.textMuted }}>{day.note}</Text> : null}
        <MyDayActions actions={[
          ...(day.ready?[
            ...(day.actions.in?[{key:'in',label:'Check in',icon:'check' as const,busy:day.busy==='in',disabled:day.busy!==null,onPress:()=>void day.run('in')}]:[]),
            ...(day.actions.out?[{key:'out',label:'Check out',accessibilityLabel:day.onBreak?'End break & check out':'Check out',icon:'close' as const,busy:day.busy==='out',disabled:day.busy!==null,onPress:()=>void day.run('out')}]:[]),
          ]:[]),
          {key:'pickups',label:'Pickup and drop',icon:'car',onPress:()=>router.push('/(tabs)/pickups')},
          {key:'alerts',label:newAlerts>0?`Alerts (${newAlerts})`:'Alerts',accessibilityLabel:newAlerts>0?`${newAlerts} new alerts`:'Alerts',icon:'bell',onPress:()=>router.push('/(tabs)/alerts')},
                  ] as MyDayAction[]}/>
      </View>
      )}
      <View style={{ flexDirection: wide ? "row" : "column", gap: spacing.lg, alignItems: wide ? "flex-start" : "stretch" }}>
        {jobsList}
      </View>
      {day.noProfile && !day.ready && !hintClosed ? (
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, paddingHorizontal: 4 }}>
          <Text style={{ ...typography.caption, color: colors.textMuted, flexShrink: 1 }}>No staff profile on this account, so check in is off. Ask the office to link one.</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Hide this note" onPress={() => setHintClosed(true)} hitSlop={10} style={{ minWidth: 32, minHeight: 32, alignItems: "center", justifyContent: "center" }}><Text style={{ ...typography.bodyMedium, color: colors.textMuted }}>✕</Text></Pressable>
        </View>
      ) : null}
    </ScrollView>
    </View>
  );
}
