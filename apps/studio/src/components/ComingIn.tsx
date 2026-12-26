// Cars coming in, day by day: planned visits, bookings and booked jobs in one list. Tapping a car opens what staff can do with it.
import { useCallback, useState } from "react";
import { Linking, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { carLook, VISIT_STATUS_LABEL, VISIT_WINDOW_LABEL, visitNotStarted, vehicleSnapshotLabel, type ServiceJob, type VisitRequestRead } from "@autodeck/core";
import { Button } from "@autodeck/ui";
import { floor } from "@autodeck/ui/tokens";
import { useCars } from "../hooks/useCars";
import { useDayCars } from "../hooks/useDayCars";
import type { useJobLabels } from "../hooks/useBayNames";
import { useJobPeople } from "../hooks/useJobPeople";
import { carFace } from "../lib/job-people";
import { arrivalTime, arrivals, dayChips, dayRest, restLine, type Arrival } from "../lib/coming-in";
import { getWaitingJobs } from "../lib/studio-service";
import { markExpectedVisit, walkinFromVisit } from "../lib/expected-visits";
import { Chips, ListRow, Panel, Quiet, Section } from "./floor-kit";
import { Sheet } from "./Sheet";
import { VisitProblemPhoto } from "./visit-problem-photo";

type Open = { kind: "arrival"; arrival: Arrival } | { kind: "rest" } | { kind: "waiting" } | null;

export function ComingIn({ tenantId, studioId, owner, today, labels, inScope, hide }: { tenantId: string | null; studioId: string | null; owner: string | null; today: string; labels: ReturnType<typeof useJobLabels>; inScope: (j: Pick<ServiceJob, "bayId" | "serviceId">) => boolean; hide?: string | undefined }) {
  const router = useRouter();
  const [picked, setDay] = useState<string | null>(null);
  const day = picked && picked > today ? picked : today;
  const { visits, bookings, jobs, loading, error, retry, replace } = useDayCars(tenantId, studioId, day);
  // Kept bookings with no time yet. They belong to no day, so they are asked for once each time the page opens.
  const [kept, setKept] = useState<ServiceJob[]>([]);
  useFocusEffect(useCallback(() => {
    if (!tenantId || !studioId) return undefined;
    let active = true;
    getWaitingJobs(tenantId, studioId).then((rows) => { if (active) setKept(rows); }, () => undefined);
    return () => { active = false; };
  }, [tenantId, studioId]));
  const people = useJobPeople([...jobs, ...kept], owner, tenantId);
  const cars = useCars([...visits.map((v) => v.vehicleId), ...bookings.map((b) => b.vehicleId)], tenantId);
  const [open, setOpen] = useState<Open>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  const service = (id: string) => labels.services[id] ?? "Visit";
  const list = arrivals(day, jobs.filter(inScope), visits, bookings.filter(inScope)).filter((a) => a.id !== hide);
  const rest = dayRest(jobs.filter(inScope), visits);
  const noTime = kept.filter(inScope);
  const more = restLine(rest);
  const waits = (a: Arrival) => a.kind === "visit" && visitNotStarted(a.visit);
  const show = (o: Open) => { setProblem(""); setOpen(o); };

  function words(a: Arrival) {
    if (a.kind === "job") { const f = people.face(a.job); return { face: f, sub: [f.plate, service(a.job.serviceId)].filter(Boolean).join(", ") }; }
    if (a.kind === "visit") { const f = cars[a.visit.vehicleId] ?? { ...carFace(null), name: a.visit.vehicleLabel || "Car" }; return { face: f, sub: [f.plate, a.visit.lines.map((l) => l.name).join(", ")].filter(Boolean).join(", ") }; }
    const f = cars[a.booking.vehicleId] ?? { ...carFace(a.booking.vehicleSnapshot), name: (a.booking.vehicleSnapshot && vehicleSnapshotLabel(a.booking.vehicleSnapshot)) || "Car on file" };
    return { face: f, sub: [f.plate, service(a.booking.serviceId)].filter(Boolean).join(", ") };
  }

  async function mark(row: VisitRequestRead, action: "arrived" | "no_show") {
    if (busy) return;
    setBusy(true); setProblem("");
    try {
      const next = await markExpectedVisit(row, action);
      replace(next); setOpen(null);
      if (action === "arrived") router.push(walkinFromVisit(next));
    } catch { setProblem("That was not saved. Close this and try again."); retry(); } finally { setBusy(false); }
  }

  const jobRow = (j: ServiceJob, end: string) => { const f = people.face(j); return <ListRow key={j.id} look={f.look} title={f.name} sub={[f.plate, service(j.serviceId)].filter(Boolean).join(", ")} end={end} onPress={() => { setOpen(null); router.push(`/(tabs)/jobs/${j.id}`); }} />; };
  const visitRow = (v: VisitRequestRead) => { const f = cars[v.vehicleId]; return <ListRow key={v.id} look={f?.look ?? carLook(null)} title={f?.name ?? (v.vehicleLabel || "Car")} sub={v.customerName ?? undefined} end={VISIT_STATUS_LABEL[v.status]} tone="ink" onPress={v.status === "arrived" ? () => { setOpen(null); router.push(walkinFromVisit(v)); } : undefined} />; };
  const arrival = open?.kind === "arrival" ? open.arrival : null;

  return (
    <Section title="Coming in">
      <Chips label="Day" value={day} options={dayChips(today)} onChange={setDay} />
      {error ? <Panel><ListRow title="This day did not load" sub="Check your internet" end="Try again" onPress={retry} /></Panel>
        : loading ? <Panel label="Loading"><ListRow title="Loading" sub="One moment" /></Panel>
        : list.length || more ? (
          <Panel>
            {list.map((a) => { const w = words(a); return <ListRow key={a.id} look={w.face.look} title={w.face.name} sub={w.sub || undefined} end={arrivalTime(a, day)} tone={waits(a) ? "link" : "ink"} onPress={() => (a.kind === "job" ? router.push(`/(tabs)/jobs/${a.job.id}`) : a.kind === "visit" && waits(a) ? router.push(walkinFromVisit(a.visit)) : show({ kind: "arrival", arrival: a }))} />; })}
            {more ? <ListRow title={list.length ? "Other cars this day" : "No more cars to come"} sub={more} end="See" onPress={() => show({ kind: "rest" })} /> : null}
          </Panel>
        ) : <Quiet>No cars booked for this day.</Quiet>}
      {noTime.length ? <Panel><ListRow title="Need a new time" sub={`${noTime.length} ${noTime.length === 1 ? "booking" : "bookings"} kept`} end="See" onPress={() => show({ kind: "waiting" })} /></Panel> : null}

      <Sheet open={open !== null} title={arrival ? words(arrival).face.name : open?.kind === "waiting" ? "Need a new time" : "Other cars this day"} onClose={() => setOpen(null)}>
        {arrival?.kind === "visit" ? (
          <>
            <Panel>
              <ListRow title={arrival.visit.customerName ?? "Customer"} sub={arrival.visit.customerPhone ?? undefined} {...(arrival.visit.customerPhone ? { end: "Call", onPress: () => void Linking.openURL(`tel:${arrival.visit.customerPhone}`) } : {})} />
              <ListRow title={VISIT_WINDOW_LABEL[arrival.visit.window]} sub={cars[arrival.visit.vehicleId]?.plate || undefined} />
              {arrival.visit.lines.map((l) => <ListRow key={l.serviceId} title={l.name} sub={l.inspection ? "Free inspection first" : undefined} />)}
            </Panel>
            {arrival.visit.problem ? <Text style={{ fontSize: 14, lineHeight: 22, color: floor.ink }}>{"\u201C"}{arrival.visit.problem}{"\u201D"}</Text> : null}
            {arrival.visit.photo ? <VisitProblemPhoto visitId={arrival.visit.id} /> : null}
            {problem ? <Text accessibilityRole="alert" style={{ fontSize: 13, fontWeight: "600", color: floor.late }}>{problem}</Text> : null}
            <Button label="Car is here" loading={busy} onPress={() => void mark(arrival.visit, "arrived")} />
            <Button label="Did not come" variant="ghost" disabled={busy} onPress={() => void mark(arrival.visit, "no_show")} />
          </>
        ) : arrival?.kind === "booking" ? (
          <Panel>
            <ListRow title={service(arrival.booking.serviceId)} sub={words(arrival).face.plate || undefined} end={arrivalTime(arrival, day)} tone="ink" />
            <ListRow title={labels.bays[arrival.booking.bayId] ?? "Bay not set"} sub="Kept for this car" />
          </Panel>
        ) : open?.kind === "waiting" ? (
          <Panel>{noTime.map((j) => jobRow(j, "Open"))}</Panel>
        ) : open?.kind === "rest" ? (
          <View style={{ gap: 20 }}>
            {rest.here.length || rest.came.length ? <Section title="Here"><Panel>{rest.here.map((j) => jobRow(j, "Open"))}{rest.came.map(visitRow)}</Panel></Section> : null}
            {rest.done.length ? <Section title="Done"><Panel>{rest.done.map((j) => jobRow(j, "Open"))}</Panel></Section> : null}
            {rest.cancelled.length || rest.missed.length ? <Section title="Cancelled"><Panel>{rest.cancelled.map((j) => jobRow(j, "Open"))}{rest.missed.map(visitRow)}</Panel></Section> : null}
          </View>
        ) : null}
      </Sheet>
    </Section>
  );
}
