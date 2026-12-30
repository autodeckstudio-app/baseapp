// Floor: every bay from above, who is in it and how long it needs (Team design, Dec 2026).
// Tap a car to open it. Tap a waiting car, then a free bay, to put it there; tap a free bay on its own to start a new car in it.
import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import { formatSpan, isKeptOutside, jobHoldsBay, nextCarWaits, quoteBlocksWork, visitTiming } from "@autodeck/core";
import type { ApprovalRequest, Bay, BayType, ServiceJob, StudioConfig } from "@autodeck/core";
import { ErrorState } from "@autodeck/ui";
import { useMinuteNow } from "@autodeck/ui/clock";
import { Icon } from "@autodeck/ui/native";
import { floor as tone, floorArt } from "@autodeck/ui/tokens";
import { CarPicture } from "../../components/CarPicture";
import { BAR_SPACE, Chips, heading, Panel, ListRow, Quiet, ScopeSwitch, Section, TopBar, WIDE, mark } from "../../components/floor-kit";
import { useAuth } from "../../hooks/useAuth";
import { useJobLabels } from "../../hooks/useBayNames";
import { useFloorScope } from "../../hooks/useFloorScope";
import { useJobPeople } from "../../hooks/useJobPeople";
import { useQuoteStatusByBooking } from "../../hooks/useQuoteStatusByBooking";
import { useStudioDay } from "../../hooks/useStudioDay";
import { listenToPendingApprovalsForStudio } from "../../lib/approval-service";
import { bayOccupancy } from "../../lib/bay-holders";
import { addDays, clock } from "../../lib/coming-in";
import { jobTimeProgress } from "@autodeck/core";
import { getStudioConfig, listenToJobsByDate, listenToStandby, updateStandby } from "../../lib/studio-service";
import { STEP_NOW, carStep, hasReleasedBay, todayCar } from "@autodeck/core";

const ZONE: Record<BayType, string> = { wash: "Wash", protection: "Protection", general: "Garage" };
const ZONES: BayType[] = ["wash", "protection", "general"];
const BAY_H = 186;

/** What a bay says under the car: time left, late, or the step when no clock runs. */
function bayNote(j: ServiceJob, now: number): { text: string; late: boolean } {
  if (j.status === "CANCELLED") return { text: "Cancelled, still here", late: true };
  const timing = visitTiming(j, now);
  if (timing.phase === "overrun") return { text: `${formatSpan(timing.minutes)} late`, late: true };
  if (timing.phase === "not_arrived") return { text: "Did not come yet", late: true };
  if (j.status === "PENDING_VEHICLE") return { text: isKeptOutside(j) ? `Outside, starts ${clock(j.scheduledAt)}` : `Comes ${clock(j.scheduledAt)}`, late: false };
  if (j.status === "READY_FOR_DELIVERY") return { text: "Ready", late: false };
  return { text: timing.phase === "running" ? formatSpan(timing.minutes) : STEP_NOW[carStep(j)], late: false };
}

export default function FloorScreen() {
  // Re-check bay occupancy every minute: a no-show frees its bay when the slot end passes.
  const now = useMinuteNow();
  const auth = useAuth();
  const router = useRouter();
  const scope = useFloorScope();
  const today = useStudioDay();
  const wide = useWindowDimensions().width >= WIDE;
  const [config, setConfig] = useState<StudioConfig | null>(null);
  const [jobs, setJobs] = useState<ServiceJob[]>([]);
  const [waiting, setWaiting] = useState<ServiceJob[]>([]);
  // Now shows who is in each bay; Tomorrow shows what is booked into each bay.
  const [tomorrow, setTomorrow] = useState(false);
  const [approvals, setApprovals] = useState<ApprovalRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [jobsReady, setJobsReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [parking, setParking] = useState<string | null>(null);
  const [parked, setParked] = useState<string | null>(null);
  const [problem, setProblem] = useState("");

  const studioId = auth.status === "ready" ? auth.claims.studioId : null;
  const tenantId = auth.status === "ready" ? auth.claims.tenantId : null;
  const owner = auth.status === "ready" ? `${tenantId}:${studioId}:${auth.user.uid}` : null;
  const labels = useJobLabels(studioId, owner, tenantId);
  const people = useJobPeople([...jobs, ...waiting], owner, tenantId);
  const quotes = useQuoteStatusByBooking(tenantId, studioId, today);
  const day = tomorrow ? addDays(today, 1) : today;

  useEffect(() => {
    if (!studioId) return undefined;
    let active = true;
    setLoading(true); setError(null);
    getStudioConfig(studioId).then((c) => { if (active) { setConfig(c); setLoading(false); } }, (err: Error) => { if (active) { setError(err.message); setLoading(false); } });
    return () => { active = false; };
  }, [studioId, attempt]);

  useEffect(() => {
    if (!tenantId || !studioId) return undefined;
    setJobsReady(false);
    const fail = (err: Error) => setError(err.message);
    const stops = [listenToJobsByDate(tenantId, studioId, day, (rows) => { setJobs(rows); setJobsReady(true); }, fail), listenToStandby(tenantId, studioId, setWaiting, fail)];
    return () => stops.forEach((stop) => stop());
  }, [tenantId, studioId, attempt, day]);

  // The sign on a bay is a help, not a gate: if it cannot be read the floor still shows.
  useEffect(() => (tenantId && studioId ? listenToPendingApprovalsForStudio(tenantId, studioId, setApprovals, () => setApprovals([])) : undefined), [tenantId, studioId, attempt]);

  if (error) return <ErrorState title="Floor unavailable" message={error} onRetry={() => setAttempt((n) => n + 1)} />;
  if (!loading && !config) return <ErrorState title="Studio not set up" message="The bays are missing. Ask the owner to add them in the office app." onRetry={() => setAttempt((n) => n + 1)} />;

  const ready = !loading && jobsReady;
  const shownZones = ZONES.filter((z) => !scope.types || scope.types.includes(z));
  const baysOf = (z: BayType) => (config?.bays ?? []).filter((b) => b.bayType === z);
  const mine = waiting.filter((j) => { const t = labels.serviceBayType[j.serviceId]; return !scope.types || !t || scope.types.includes(t); });
  // Cars that left their bay and are still with us: drying, or ready to go home.
  const outside = tomorrow ? [] : jobs.filter((j) => { const t = labels.serviceBayType[j.serviceId]; return hasReleasedBay(j) && (!scope.types || !t || scope.types.includes(t)); });
  // A shared visit is moved from its own page, and a price the customer has not accepted keeps the car out of a bay.
  const canPark = (j: ServiceJob) => !j.visitId && !quoteBlocksWork(j.bookingId ? quotes[j.bookingId] : undefined) && !!labels.serviceBayType[j.serviceId];
  const pick = tomorrow ? undefined : mine.find((j) => j.id === picked);

  async function park(j: ServiceJob, bay: Bay) {
    if (parking) return;
    setParking(bay.id); setProblem("");
    try { await updateStandby(j.id, "admit", bay.id); setParked(j.id); setPicked(null); }
    catch (err) { setProblem(err instanceof Error && err.message ? err.message : "The car was not moved. Try again."); }
    finally { setParking(null); }
  }

  const cell = { width: (wide ? "calc((100% - 40px) / 6)" : "calc((100% - 16px) / 3)") as unknown as number, minWidth: 0, height: BAY_H, borderRadius: 16, overflow: "hidden", alignItems: "center", justifyContent: "flex-end", paddingHorizontal: 4, paddingBottom: 8 } as const;
  const lit = { backgroundImage: floorArt.bay, boxShadow: floorArt.bayEdge } as object;
  const lines = (
    <>
      <View style={{ position: "absolute", left: "18%", right: "18%", top: 0, height: 4, borderBottomLeftRadius: 4, borderBottomRightRadius: 4, backgroundColor: tone.onInk, ...({ boxShadow: floorArt.bayLamp } as object) }} />
      <View style={{ position: "absolute", left: 12, right: 12, top: 14, height: 124, borderWidth: 2, borderTopWidth: 0, borderColor: tone.onInk, borderRadius: 3 }} />
    </>
  );
  const word = (text: string, color: string, bold = true) => <Text numberOfLines={1} style={{ fontSize: bold ? 14 : 12, lineHeight: bold ? 17 : 16, fontWeight: bold ? "700" : "400", color, maxWidth: "100%" }}>{text}</Text>;

  function bayTile(bay: Bay) {
    if (tomorrow) {
      const booked = jobs.filter((j) => j.bayId === bay.id && jobHoldsBay(j, Date.parse(j.scheduledAt)));
      const first = booked[0];
      const f = first ? people.face(first) : null;
      return (
        <Pressable key={bay.id} accessibilityRole="button" disabled={!first} accessibilityLabel={first ? `${bay.name}, ${f!.name}, ${clock(first.scheduledAt)}` : `${bay.name}, nothing booked`} onPress={() => first && router.push(`/(tabs)/jobs/${first.id}`)} style={{ ...cell, ...lit }}>
          {lines}
          {f ? <CarPicture look={f.look} view="top" height={122} style={{ position: "absolute", top: 11, left: "50%", transform: "translateX(-50%)", opacity: 0.55 }} /> : null}
          {word(f ? f.model : "Free", f ? tone.ink : tone.soft)}
          {word(first ? `${clock(first.scheduledAt)}${booked.length > 1 ? `, +${booked.length - 1} more` : ""}` : bay.name, tone.soft, false)}
        </Pressable>
      );
    }
    const { jobs: here, conflict } = bayOccupancy(jobs, bay.id, now);
    const j = here[0];
    if (!j) {
      const fits = pick && labels.serviceBayType[pick.serviceId] === bay.bayType;
      return (
        <Pressable key={bay.id} accessibilityRole="button" disabled={parking !== null} accessibilityState={{ busy: parking === bay.id }} accessibilityLabel={fits ? `Park ${people.face(pick).name} in ${bay.name}` : `${bay.name} is free. Start a new car here`}
          onPress={() => (fits ? void park(pick, bay) : router.push({ pathname: "/(tabs)/walkin", params: { bayId: bay.id } }))}
          style={{ ...cell, ...lit, ...(fits ? ({ backgroundImage: floorArt.bayPicked, boxShadow: `inset 0 0 0 2.5px ${tone.studio}` } as object) : {}) }}>
          {lines}
          {word(parking === bay.id ? "Parking" : fits ? "Park here" : "Free", fits ? tone.link : tone.soft)}
          {word(bay.name, tone.soft, false)}
        </Pressable>
      );
    }
    const f = people.face(j);
    const note = conflict ? { text: `${here.length} cars here`, late: true } : approvals.some((a) => a.jobId === j.id) ? { text: "Waiting for a yes", late: false } : bayNote(j, now);
    const done = j.status === "READY_FOR_DELIVERY" ? 1 : jobTimeProgress(j, now)?.fraction ?? 0;
    return (
      <Pressable key={bay.id} accessibilityRole="button" accessibilityLabel={`${bay.name}, ${f.name}, ${note.text}`} onPress={() => router.push(`/(tabs)/jobs/${j.id}`)} style={({ pressed }) => ({ ...cell, ...lit, opacity: pressed ? 0.7 : 1, ...(conflict ? ({ boxShadow: `inset 0 0 0 2.5px ${tone.late}` } as object) : {}) })}>
        {lines}
        <CarPicture look={f.look} view="top" height={122} {...(parked === j.id ? { move: "drive" as const } : {})} style={{ position: "absolute", top: 11, left: "50%", transform: "translateX(-50%)", ...(j.status === "PENDING_VEHICLE" ? { opacity: 0.45 } : {}) }} />
        <View style={{ position: "absolute", left: 6, top: 16, width: 4, height: 118, borderRadius: 4, overflow: "hidden", backgroundColor: tone.barOff }}>
          <View style={{ width: 4, height: 118, borderRadius: 4, backgroundColor: note.late ? tone.late : bay.bayType === "general" ? tone.garageDeep : tone.studio, ...({ transform: `translateY(${100 - Math.round(done * 100)}%)`, transition: "transform .5s cubic-bezier(.2,.8,.2,1)" } as object) }} />
        </View>
        {word(f.model, tone.ink)}
        <Text numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, fontWeight: note.late ? "600" : "400", color: note.late ? tone.late : tone.soft }}>{note.text}</Text>
      </Pressable>
    );
  }

  const open = (config?.bays ?? []).filter((b) => b.active && shownZones.includes(b.bayType));
  const freeNow = open.filter((b) => !bayOccupancy(jobs, b.id, now).jobs.length).length;
  const off = (config?.bays ?? []).filter((b) => !b.active && (!scope.types || scope.types.includes(b.bayType)));
  const crowded = ready && !tomorrow ? (config?.bays ?? []).filter((b) => b.active && shownZones.includes(b.bayType)).map((b) => ({ bay: b, ...bayOccupancy(jobs, b.id, now) })).filter((x) => x.conflict) : [];

  // The car inside will not be out by the next booked time. The next car can take another bay from its own page.
  const held = ready && !tomorrow ? (config?.bays ?? []).filter((b) => shownZones.includes(b.bayType)).flatMap((b) => { const next = nextCarWaits(jobs, b.id, now); return next ? [{ bay: b, next }] : []; }) : [];

  return (
    <ScrollView {...mark("page", "pull")} accessibilityLabel="Floor" style={{ flex: 1, backgroundColor: tone.ground }} contentContainerStyle={{ paddingBottom: BAR_SPACE, width: "100%", maxWidth: wide ? 1180 : 640, alignSelf: "center" }}>
      {/* The same soft light from above as every other page, ending before the bays. */}
      <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, height: 160, ...({ backgroundImage: floorArt.hallLow } as object) }} />
      <TopBar right={scope.scoped ? <ScopeSwitch showAll={scope.showAll} onChange={scope.setShowAll} /> : null} />
      <View style={{ paddingHorizontal: 16, gap: 24 }}>
        <Text accessibilityRole="header" style={heading(24)}>{!ready ? "Bays" : tomorrow ? "Tomorrow" : freeNow ? `${freeNow} of ${open.length} free` : open.length ? "Every bay is busy" : "Bays"}</Text>
        <Chips tabs label="Day" value={tomorrow ? "tomorrow" : "now"} options={[{ id: "now", label: "Now" }, { id: "tomorrow", label: "Tomorrow" }]} onChange={(v) => { setTomorrow(v === "tomorrow"); setPicked(null); }} />
        {!ready ? (
          <View accessibilityRole="progressbar" accessibilityLabel="Loading the floor" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {[0, 1, 2, 3, 4, 5].map((i) => <View key={i} style={{ ...cell, ...lit, opacity: 0.6 }} />)}
          </View>
        ) : shownZones.map((z, i) => {
          const bays = baysOf(z).filter((b) => b.active);
          if (!bays.length && i) return null;
          return (
            <View key={z} accessibilityLabel={ZONE[z]} style={{ gap: 8 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: z === "general" ? tone.garage : tone.studio }} />
                <Text accessibilityRole="header" style={{ fontSize: 16, lineHeight: 20, fontWeight: "700", color: tone.ink }}>{ZONE[z]}</Text>
              </View>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {bays.map(bayTile)}
                {i === 0 && !tomorrow ? (
                  <Pressable accessibilityRole="button" accessibilityLabel="New car" onPress={() => router.push("/(tabs)/walkin")} style={{ ...cell, justifyContent: "center", paddingBottom: 0, gap: 4, borderWidth: 1.5, borderColor: tone.addEdge }}>
                    <Icon name="plus" size={24} color={tone.ink} />
                    <Text style={{ fontSize: 14, fontWeight: "600", color: tone.ink }}>New car</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          );
        })}

        {crowded.map((x) => (
          <Section key={x.bay.id} title={`${x.bay.name} has ${x.jobs.length} cars`}>
            <Panel>{x.jobs.map((j) => { const f = people.face(j); return <ListRow key={j.id} look={f.look} title={f.name} sub={`Planned ${clock(j.scheduledAt)}`} end="Check" onPress={() => router.push(`/(tabs)/jobs/${j.id}`)} />; })}</Panel>
          </Section>
        ))}

        {held.length ? (
          <Section title="Bay still busy">
            <Panel>{held.map(({ bay, next }) => { const f = people.face(next); return <ListRow key={bay.id} look={f.look} title={f.name} sub={`${clock(next.scheduledAt)} for ${bay.name}`} end="Change bay" onPress={() => router.push(`/(tabs)/jobs/${next.id}`)} />; })}</Panel>
          </Section>
        ) : null}

        {ready && !tomorrow ? (
          <Section title="Waiting for a bay">
            {mine.length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
                {mine.map((j) => {
                  const f = people.face(j), on = pick?.id === j.id, quote = j.bookingId ? quotes[j.bookingId] : undefined;
                  const service = labels.services[j.serviceId] ?? j.lines?.[0]?.name ?? "";
                  return (
                    <Pressable key={j.id} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${f.name}, ${f.plate}`} onPress={() => { setProblem(""); if (canPark(j)) setPicked(on ? null : j.id); else router.push(`/(tabs)/jobs/${j.id}`); }}
                      style={{ width: 164, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 8, backgroundColor: tone.card, ...({ boxShadow: on ? `inset 0 0 0 2.5px ${tone.ink}` : `inset 0 0 0 1px ${tone.edge}` } as object) }}>
                      <CarPicture look={f.look} view="side" height={36} style={{ marginBottom: 8 }} />
                      <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: "700", color: tone.ink }}>{f.name}</Text>
                      <Text numberOfLines={1} style={{ fontSize: 12, color: tone.soft }}>{f.plate || service}</Text>
                      <Text numberOfLines={1} style={{ fontSize: 12, color: tone.soft }}>{quoteBlocksWork(quote) ? STEP_NOW[carStep(j, quote)] : service}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : <Quiet>Nobody is waiting.</Quiet>}
            {problem ? <Text accessibilityRole="alert" style={{ fontSize: 14, fontWeight: "600", color: tone.late }}>{problem}</Text> : null}
            {pick ? <Panel><ListRow title={`Tap a free ${ZONE[labels.serviceBayType[pick.serviceId] as BayType]?.toLowerCase() ?? ""} bay`} sub={people.face(pick).name} end="Open car" onPress={() => router.push(`/(tabs)/jobs/${pick.id}`)} /></Panel> : null}
          </Section>
        ) : null}
        {ready && outside.length ? (
          <Section title="Outside">
            <Panel>{outside.map((j) => { const f = people.face(j), at = todayCar(j, undefined, now); return <ListRow key={j.id} look={f.look} title={f.name} sub={at.note || STEP_NOW[at.step]} end="Open" onPress={() => router.push(`/(tabs)/jobs/${j.id}`)} />; })}</Panel>
          </Section>
        ) : null}
        {off.length ? <Quiet>Not in use: {off.map((b) => b.name).join(", ")}</Quiet> : null}
      </View>
    </ScrollView>
  );
}
