// Today: the one car to do now, what comes after it, and who is coming in (Team design, Dec 2026).
import { useEffect, useState } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import type { ServiceJob } from "@autodeck/core";
import { Button, ErrorState, LoadingState } from "@autodeck/ui";
import { useMinuteNow } from "@autodeck/ui/clock";
import { CheckUpsOnPhone } from "../../components/CheckUpsOnPhone";
import { WaitingYes } from "../../components/WaitingYes";
import { ComingIn } from "../../components/ComingIn";
import { FloorPage, Hall, HallCar, HallWords, ListRow, Panel, Quiet, ScopeSwitch, Section, TopBar, Tube } from "../../components/floor-kit";
import { useAuth } from "../../hooks/useAuth";
import { useJobLabels } from "../../hooks/useBayNames";
import { useFloorScope } from "../../hooks/useFloorScope";
import { useJobPeople } from "../../hooks/useJobPeople";
import { useMyDay } from "../../hooks/useMyDay";
import { useNewAlerts } from "../../hooks/useNewAlerts";
import { useQuoteStatusByBooking } from "../../hooks/useQuoteStatusByBooking";
import { useStudioDay } from "../../hooks/useStudioDay";
import { useTodayExtras } from "../../hooks/useTodayExtras";
import { carPeople, myOrder } from "../../lib/my-cars";
import { isGarageType } from "../../lib/next-step";
import { listenToJobsByDate, listenToStandby } from "../../lib/studio-service";
import { jobInScope } from "../../lib/team-scope";
import { hasReleasedBay, jobDuePaise, mayGoHomeUnpaid, STEP_BUTTON, STEP_NOW, STEP_TODO, todayCar, visitCars, type TodayCar } from "@autodeck/core";

/** Rows shown before "Show all". */
const SHORT = 6;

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
  const [showAllNext, setShowAllNext] = useState(false);
  const studioId = authState.status === "ready" ? authState.claims.studioId : null;
  const tenantId = authState.status === "ready" ? authState.claims.tenantId : null;

  const owner=authState.status==="ready"?`${tenantId}:${studioId}:${authState.user.uid}`:null;
  const feedScope=`${owner}:${dayKey}`;
  const [sourceScope,setSourceScope]=useState<string|null>(null);
  const day = useMyDay();
  const floor = useFloorScope();
  const labels = useJobLabels(studioId,owner,tenantId);
  const people = useJobPeople([...jobs, ...standby],owner,tenantId);
  const quotes = useQuoteStatusByBooking(tenantId, studioId, dayKey);
  const extras = useTodayExtras(tenantId, studioId);
  const now = useMinuteNow();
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
  const kept = <View style={{ padding: 16, paddingBottom: 0 }}><CheckUpsOnPhone /></View>;
  if (sourceScope!==feedScope) return <View style={{ flex: 1 }}>{kept}<LoadingState label="Loading studio floor" /></View>;
  if (error) return <View style={{ flex: 1 }}>{kept}<ErrorState title="Floor unavailable" message={error} onRetry={() => setAttempt(n => n + 1)} /></View>;
  if (loading || !queueReady) return <View style={{ flex: 1 }}>{kept}<LoadingState label="Loading studio floor" /></View>;

  // Studio or garage staff see their own floor first; "All" shows everything. Office and "both" always see all.
  const bayType: Record<string, string> = Object.fromEntries(labels.bayList.map((b) => [b.id, b.bayType]));
  const inScope = (j: Pick<ServiceJob, "bayId" | "serviceId" | "bayPlan">) => jobInScope(j, floor.types, bayType, labels.serviceBayType);
  // A waiting car can be in both feeds; the waiting list wins because it is the newer truth.
  const waitingIds = new Set(standby.map((j) => j.id));
  // One car is one row, however many services it is in for.
  const cars = visitCars([...standby, ...jobs.filter((j) => j.status !== "STANDBY" && !waitingIds.has(j.id))].filter(inScope))
    .map((j) => todayCar(j, j.bookingId ? quotes[j.bookingId] : undefined, now));
  const { now: first, mine, rest: next } = myOrder(cars, day.person?.id ?? null);
  const open = (c: TodayCar) => router.push(`/(tabs)/jobs/${c.job.id}`);
  const garage = (j: ServiceJob) => isGarageType((j.bayId ? bayType[j.bayId] : undefined) ?? labels.serviceBayType[j.serviceId]);
  const work = (j: ServiceJob) => (j.lines && j.lines.length > 1 ? j.lines.map((l) => labels.services[l.serviceId] ?? l.name).join(", ") : labels.services[j.serviceId] ?? j.lines?.[0]?.name ?? "");

  const face = first ? people.face(first.job) : null;
  const scope = floor.team && floor.team !== "both" ? <ScopeSwitch showAll={floor.showAll} onChange={floor.setShowAll} /> : null;
  const hall = first && face ? (
    <Hall>
      <TopBar right={scope} />
      <HallCar look={face.look} name={face.name} onPress={() => open(first)} />
      <HallWords title={face.name} onPress={() => open(first)} sub={[work(first.job), face.plate, hasReleasedBay(first.job) ? "" : labels.bays[first.job.bayId]].filter(Boolean).join(", ")} now={STEP_NOW[first.step]} note={first.note} late={first.late}>
        <Tube progress={first.progress} garage={garage(first.job)} label={STEP_NOW[first.step]} />
        <Button label={first.step === "give" && jobDuePaise(first.job) > 0 && !mayGoHomeUnpaid(first.job) && !first.job.visitId ? "Take payment" : STEP_BUTTON[first.step]} onPress={() => open(first)} style={{ marginTop: 16 }} />
      </HallWords>
    </Hall>
  ) : (
    <Hall low>
      <TopBar right={scope} />
      <View style={{ height: 36 }} />
      <HallWords title="All done here" sub="Cars show here as soon as they come in">
        <Button label="New car" onPress={() => router.push("/(tabs)/walkin")} style={{ marginTop: 16 }} />
      </HallWords>
    </Hall>
  );

  const others = (c: TodayCar) => carPeople(c.job).filter((p) => p.id !== day.person?.id).map((p) => p.name.split(" ")[0]).join(" and ");
  const row = (c: TodayCar) => { const f = people.face(c.job), who = others(c), sub = [STEP_TODO[c.step], who ? `with ${who}` : ""].filter(Boolean).join(", "); return <ListRow key={c.job.id} look={f.look} title={f.name} sub={sub || undefined} long end={c.note || "Open"} endSub={f.plate.slice(-4) || undefined} label={`${f.name}, ${f.plate}, ${sub}${c.note ? `, ${c.note}` : ""}`} tone={c.late ? "late" : "ink"} onPress={() => open(c)} />; };
  const rows = showAllNext ? next : next.slice(0, SHORT);
  const after = [
    ...rows.map(row),
    ...(next.length > SHORT ? [<ListRow key="all" title={showAllNext ? "Show fewer" : `Show all ${next.length}`} onPress={() => setShowAllNext((v) => !v)} />] : []),
    ...extras.map((x) => <ListRow key={x.key} look={x.look} title={x.title} sub={x.sub} end={x.end} onPress={() => router.push(x.to as never)} />),
    ...(newAlerts > 0 ? [<ListRow key="alerts" title={newAlerts === 1 ? "New message for you" : "New messages for you"} sub={newAlerts === 1 ? "1 not read" : `${newAlerts} not read`} end="Read" onPress={() => router.push("/(tabs)/alerts")} />] : []),
  ];
  // Checking in is the first thing of the day, so it sits on top until it is done. Breaks start on Me and end here too. Checking out is on Me.
  const me = day.readError ? <ListRow title="Your day did not load" sub="Check your internet" end="Try again" onPress={day.retry} />
    : day.ready && day.actions.in ? <ListRow title={day.busy === "in" ? "Checking you in" : "You are not checked in"} sub={day.note ?? "Starts your day"} end="Check in" onPress={() => void day.run("in")} />
    : day.actions.be ? <ListRow title={day.busy === "be" ? "Ending your break" : "You are on a break"} sub={day.note ?? "Your hours are paused"} end="End break" onPress={() => void day.run("be")} />
    : null;

  return (
    <View style={{ flex: 1 }}>
      {day.confirmDialog}
      <FloorPage label="Today" hall={hall}>
        <CheckUpsOnPhone />
        {me ? <Panel>{me}</Panel> : null}
        {mine.length ? <Section title="Your cars"><Panel>{mine.map(row)}</Panel></Section> : null}
        <Section title={mine.length ? "Other cars" : "After this"}>{after.length ? <Panel>{after}</Panel> : <Quiet>Nothing else is waiting.</Quiet>}</Section>
        <WaitingYes tenantId={tenantId} studioId={studioId} />
        <ComingIn tenantId={tenantId} studioId={studioId} owner={owner} today={dayKey} labels={labels} inScope={inScope} hide={first?.job.id} />
      </FloorPage>
    </View>
  );
}
