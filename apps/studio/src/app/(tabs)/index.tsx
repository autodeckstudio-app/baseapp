import {useStudioDay} from '../../hooks/useStudioDay';
import{MyDayActions,type MyDayAction}from'../../components/MyDayActions';
import { CanvasTitle } from "../../components/CanvasTitle";
import { useMinuteNow } from "@autodeck/ui/clock";
import { bayOccupancy } from "../../lib/bay-holders";
import { isNightPalette as nightMaterial } from "@autodeck/ui";
import { Platform as NightPlatform, Pressable } from "react-native";
import { floatCard } from "@autodeck/ui/theme";
import { useState, useEffect } from "react";
import { View, Text, ScrollView, useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "../../hooks/useAuth";
import { listenToJobsByDate, listenToStandby } from "../../lib/studio-service";
import type { ServiceJob } from "@autodeck/core";
import { IN_STUDIO_LABEL, JOB_STATUS_LABEL, isInStudio } from "@autodeck/core";
import { colors, spacing, radius, typography, phoneFont, JobCard, LoadingState, ErrorState, Button } from "@autodeck/ui";
import { Icon, FadeUp } from "@autodeck/ui/native";
import { useJobLabels } from "../../hooks/useBayNames";
import { useJobPeople } from "../../hooks/useJobPeople";
import { useMyDay } from "../../hooks/useMyDay";
import { BayRings, StagePipeline } from "../../components/FloorPulse";
import { bayLoadByKind, stagePipeline } from "../../lib/floor-summary";
import { useFloorScope } from "../../hooks/useFloorScope";
import { jobInScope } from "../../lib/team-scope";
import { FloorScopeSwitch } from "../../components/FloorScopeSwitch";

export default function TodaysJobsScreen() {
  const router = useRouter();
  const authState = useAuth();
  const minuteNow = useMinuteNow();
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

  const ready = activeJobs.filter((j) => j.status === "READY_FOR_DELIVERY").length;
  const inStudio = activeJobs.filter((j) => isInStudio(j.status)).length;
  const longDate = new Date().toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long" });

  const STATE: Record<string, string> = JOB_STATUS_LABEL;
  const glass = { backgroundColor: colors.surface, ...(NightPlatform.OS === "web" ? floatCard(nightMaterial) : {}) };
  const Stat = ({ label, value }: { label: string; value: number }) => (
    <View style={{ flexGrow: 1, flexBasis: wide ? 0 : "45%", ...glass, borderRadius: 20, paddingVertical: spacing.lg, paddingHorizontal: spacing.md, alignItems: "center" }}>
      <Text style={{ fontSize: phoneFont(34, 26), fontWeight: "700", color: colors.textPrimary }}>{value}</Text>
      <Text numberOfLines={1} style={{ ...typography.caption, color: colors.textMuted }}>{label}</Text>
    </View>
  );
  const bayIds = labels.bayList.filter((b) => !floor.types || floor.types.includes(b.bayType)).map((b) => b.id);
  const wide = width >= 900;
  const jobsList = (
    <View style={{ flex: 1, gap: spacing.sm }}>
      <Text style={{ ...typography.title, color: colors.textPrimary }}>On the floor</Text>
      {activeJobs.length === 0 ? (
        <View style={{ alignItems: "center", ...glass, borderRadius: 20, paddingVertical: spacing.xxl, paddingHorizontal: spacing.lg, gap: spacing.sm }}>
          <View style={{ width: 56, height: 56, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(236,134,56,0.16)" }}>
            <Icon name="check" color={colors.accent} size={28} />
          </View>
          <Text style={{ ...typography.title, color: colors.textPrimary }}>All clear</Text>
          <Text style={{ ...typography.body, color: colors.textMuted, textAlign: "center" }}>No cars on the floor. Bookings and walk-ins land here the moment they arrive.</Text>
        </View>
      ) : activeJobs.map((item, index) => (
        <FadeUp key={item.id} delay={Math.min(index, 5) * 50}>
          <JobCard job={item} carName={people.car(item)} customerName={people.customer(item)} viewDate={dayKey} bayName={labels.bays[item.bayId]} serviceName={labels.services[item.serviceId]} onPress={() => router.push(`/(tabs)/jobs/${item.id}`)} />
        </FadeUp>
      ))}
    </View>
  );
  const baysBoard = bayIds.length === 0 ? null : (
    <View style={{ width: wide ? 340 : "100%", gap: spacing.sm }}>
      <Text style={{ ...typography.title, color: colors.textPrimary }}>Bays</Text>
      {bayIds.map((id) => {
        const occ = bayOccupancy(activeJobs, id, minuteNow);
        const j = occ.jobs[0];
        const plate = occ.conflict ? occ.jobs.map((x) => x.vehicleSnapshot?.registrationNumber).filter(Boolean).join(" + ") : j?.vehicleSnapshot?.registrationNumber;
        return (
          <View key={id} style={{ ...glass, borderRadius: 20, paddingVertical: spacing.md, paddingHorizontal: spacing.lg, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md }}>
            <View style={{ flex: 1 }}>
              <Text style={{ ...typography.body, fontWeight: "600", color: colors.textPrimary }}>{labels.bays[id]}</Text>
              <Text style={{ ...typography.caption, color: colors.textMuted }} numberOfLines={1}>{j ? [plate, labels.services[j.serviceId]].filter(Boolean).join(" · ") || "In use" : "Free"}</Text>
            </View>
            <View style={{ paddingVertical: 4, paddingHorizontal: 12, borderRadius: 999, backgroundColor: j ? "rgba(236,134,56,0.18)" : "rgba(120,200,140,0.16)" }}>
              <Text style={{ ...typography.caption, color: j ? colors.accent : "#8fd4a0", fontWeight: "600" }}>{occ.conflict ? `${occ.jobs.length} jobs` : j ? STATE[j.status] ?? "Busy" : "Free"}</Text>
            </View>
          </View>
        );
      })}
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
          <Button label="New walk-in" onPress={() => router.push("/(tabs)/walkin")} fullWidth />
          {/* One main action (walk-in); visit requests is a quiet link, not a second equal button. */}
          <Pressable accessibilityRole="button" accessibilityLabel="Visit requests" onPress={() => router.push("/(tabs)/visit-requests")} style={{ minHeight: 44, justifyContent: "center", alignSelf: wide ? "flex-end" : "flex-start", paddingHorizontal: 4 }}>
            <Text style={{ ...typography.bodyMedium, color: colors.textPrimary, textDecorationLine: "underline" } as never}>Visit requests</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Garage inspections" onPress={() => router.push("/(tabs)/service-quotes")} style={{ minHeight: 44, justifyContent: "center", alignSelf: wide ? "flex-end" : "flex-start", paddingHorizontal: 4 }}>
            <Text style={{ ...typography.bodyMedium, color: colors.textPrimary, textDecorationLine: "underline" } as never}>Garage inspections</Text>
          </Pressable>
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
          {key:'pickups',label:'Pickups',icon:'car',onPress:()=>router.push('/(tabs)/pickups')},
          {key:'account',label:'Account',icon:'profile',onPress:()=>router.push('/(tabs)/account')},
        ] as MyDayAction[]}/>
      </View>
      {/* Four tiles in one row on wide screens, two by two on phones so labels stay on one line. */}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        <Stat label="On the floor" value={activeJobs.length} />
        <Stat label={IN_STUDIO_LABEL} value={inStudio} />
        <Stat label={JOB_STATUS_LABEL.READY_FOR_DELIVERY} value={ready} />
        <Stat label="Waiting" value={waiting.length} />
      </View>
      {/* Where every car is, and how full each bay type is (2 wash, 3 protection, 3 garage). */}
      <View style={{ flexDirection: wide ? "row" : "column", gap: spacing.sm, alignItems: "stretch" }}>
        <View style={{ flex: wide ? 1 : undefined }}><StagePipeline stages={stagePipeline(activeJobs)} cardStyle={glass} /></View>
        <View style={{ flex: wide ? 1 : undefined }}><BayRings loads={bayLoadByKind(labels.bayList.filter((b) => !floor.types || floor.types.includes(b.bayType)), activeJobs, minuteNow)} cardStyle={glass} /></View>
      </View>
      {waiting.length > 0 && (
        <View style={{ gap: spacing.sm }}>
          <Text style={{ ...typography.title, color: colors.textPrimary }}>Waiting for a bay ({waiting.length})</Text>
          {waiting.map((j) => <JobCard key={j.id} job={j} carName={people.car(j)} customerName={people.customer(j)} serviceName={labels.services[j.serviceId]} onPress={() => router.push(`/(tabs)/jobs/${j.id}`)} />)}
        </View>
      )}
      <View style={{ flexDirection: wide ? "row" : "column", gap: spacing.lg, alignItems: wide ? "flex-start" : "stretch" }}>
        {jobsList}
        {baysBoard}
      </View>
    </ScrollView>
    </View>
  );
}
