// The job card on a car's page. Each service has its own short list, so a wash, a film and a repair look like
// themselves. The part being worked is open; finished ones fold to one line with who and when.
import { useEffect, useState } from "react";
import { View } from "react-native";
import { AREA_LABEL, partProgress, type FittedArea, type Inspection, type ServiceJob, type WorkPart, type WorkStep } from "@autodeck/core";
import { Button, TextInput, floor } from "@autodeck/ui";
import { clock } from "../lib/coming-in";
import type { JobWork } from "../lib/use-job-work";
import { listenToWorkTargets, type WorkTargetOption } from "../lib/work-targets-service";
import { ListRow, Note, Panel, Quiet, Section, Segment, TextLink, TickRow, panel } from "./floor-kit";

const TEAM = { garage: "Garage", studio: "Studio" } as const;
const whoWhen = (t: { byName: string; at: string } | null | undefined) => (t?.byName ? [t.byName.split(/\s+/)[0], clock(t.at)].filter(Boolean).join(", ") : undefined);

export function WorkCard({ work, locked, onFitted, onWaiting }: { work: JobWork; /** Nothing can be ticked: work has not started, or the car has gone. */ locked: boolean; onFitted: (part: WorkPart) => void; onWaiting: (step: WorkStep) => void }) {
  const [openLine, setOpenLine] = useState<string | null>(null);
  const { parts, ticks, fitted, focus } = work;
  const one = parts.length === 1;
  const flip = (id: string, on: boolean) => void work.save(on ? { untick: [id] } : { tick: [id] });
  return (
    <>
      {parts.map((p) => {
        const at = partProgress(p, ticks);
        const open = !locked && (one || p === focus.part || openLine === p.lineId);
        if (!open) {
          return <Panel key={p.lineId}><ListRow title={p.title} sub={at.finished ? whoWhen(at.last) ?? `${TEAM[p.team]} team` : `${TEAM[p.team]} team`} end={at.finished ? "Done" : locked ? undefined : "Next"} tone="ink" {...(at.finished && !locked ? { onPress: () => setOpenLine(p.lineId), label: `Open ${p.title}` } : {})} /></Panel>;
        }
        const answer = fitted[p.lineId];
        return (
          <Section key={p.lineId} title={p.title} note={`${at.done} of ${at.total}`}>
            <View style={{ ...panel, paddingHorizontal: 14 }}>
              {p.steps.map((s, i) => {
                const t = ticks[s.id], waiting = t?.waiting !== undefined, on = t !== undefined && !waiting;
                return <TickRow key={s.id} first={i === 0} on={on} waiting={waiting} label={s.label} sub={waiting ? `Comes: ${t!.waiting}` : on ? whoWhen(t) ?? s.sub : s.sub} onPress={() => flip(s.id, on)}
                  end={s.part && !on ? <TextLink label={waiting ? "Change" : "Not here yet"} onPress={() => onWaiting(s)} /> : undefined} />;
              })}
              {p.fits && answer ? <View style={{ borderTopWidth: 1, borderTopColor: floor.line }}><ListRow title={answer.name} sub={`${AREA_LABEL[answer.area]}${answer.roll ? `, ${answer.roll}` : ""}${answer.replaces ? ", old one taken off" : ""}`} end="Change" onPress={() => onFitted(p)} /></View> : null}
            </View>
          </Section>
        );
      })}
      {work.error ? <Note bad>{work.error}</Note> : null}
    </>
  );
}

/** "What did you use?" Asked once, already filled in from the booking. It becomes the car's history and its warranty. */
export function FittedSheet({ job, part, work, onSaved }: { job: ServiceJob; part: WorkPart; work: JobWork; onSaved: (version: string) => void }) {
  const was = work.fitted[part.lineId], word = ["ppf", "pps"].includes(part.fits!.kind) ? "film" : "coating";
  const [other, setOther] = useState(was !== undefined && was.name !== part.title);
  const [name, setName] = useState(was?.name ?? "");
  const [roll, setRoll] = useState(was?.roll ?? "");
  const [area, setArea] = useState<FittedArea>(was?.area ?? part.fits!.area);
  const [old, setOld] = useState<WorkTargetOption[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [off, setOff] = useState(true);
  const [busy, setBusy] = useState(false);
  useEffect(() => listenToWorkTargets({ tenantId: job.tenantId, vehicleId: job.vehicleId, customerId: job.customerId }, (items) => { setOld(items); setFailed(false); }, () => setFailed(true)), [job.id]);
  const before = (old ?? []).find((o) => o.kind === part.fits!.kind && o.coverage === area && !Object.entries(work.fitted).some(([line, f]) => line !== part.lineId && f.replaces?.id === o.id));
  const product = other ? name.trim() : part.title;
  async function save() {
    setBusy(true);
    const version = await work.save({ fitted: { lineId: part.lineId, name: product, area, ...(roll.trim() ? { roll: roll.trim() } : {}), replaces: before && off ? { id: before.id, revision: before.revision } : null } });
    setBusy(false);
    if (version) onSaved(version);
  }
  return (
    <View style={{ gap: 14 }}>
      {other ? <TextInput label={`Which ${word} went on?`} value={name} onChangeText={setName} maxLength={120} /> : <Panel><ListRow wrap title={part.title} sub="As booked" /></Panel>}
      <Segment label="Which area" value={area} onChange={setArea} options={(["full_body", "full_front", "high_impact"] as const).map((id) => ({ id, label: AREA_LABEL[id] }))} />
      <TextInput label={`Number on the ${word === "film" ? "roll" : "bottle"}`} value={roll} onChangeText={setRoll} maxLength={60} autoCapitalize="characters" placeholder="Goes on the warranty" />
      {before ? <View style={{ gap: 8 }}><Quiet>{`This car had ${before.label} here before. Was it taken off?`}</Quiet><Segment label={`Was the old ${word} taken off`} width={160} value={off ? "yes" : "no"} onChange={(v) => setOff(v === "yes")} options={[{ id: "yes", label: "Yes" }, { id: "no", label: "No" }]} /></View> : null}
      {other ? <Quiet>{`The booked ${word}'s warranty is not given for a different one.`}</Quiet> : null}
      {failed ? <Note bad>This car's older film did not load. Close this and open it again.</Note> : null}
      {work.error ? <Note bad>{work.error}</Note> : null}
      <Button label="Yes, this was fitted" disabled={product.length < 2 || old === null || failed} loading={busy} onPress={() => void save()} />
      <View style={{ alignItems: "center" }}><TextLink label={other ? "It was the booked one" : `A different ${word} was used`} onPress={() => setOther(!other)} /></View>
    </View>
  );
}

/** A part that has not come yet, in the floor's own words. */
export function WaitingSheet({ step, work, onSaved }: { step: WorkStep; work: JobWork; onSaved: () => void }) {
  const now = work.ticks[step.id]?.waiting;
  const [note, setNote] = useState(now ?? "");
  const [busy, setBusy] = useState(false);
  const send = async (text: string) => { setBusy(true); const ok = await work.save({ waiting: { step: step.id, note: text } }); setBusy(false); if (ok) onSaved(); };
  return (
    <View style={{ gap: 14 }}>
      <Quiet>{step.label}</Quiet>
      <TextInput label="When does it come?" placeholder="Today, 3 pm" value={note} onChangeText={setNote} maxLength={80} />
      {work.error ? <Note bad>{work.error}</Note> : null}
      <Button label="Save" disabled={!note.trim()} loading={busy} onPress={() => void send(note.trim())} />
      {now ? <View style={{ alignItems: "center" }}><TextLink label="It is here now" disabled={busy} onPress={() => void send("")} /></View> : null}
    </View>
  );
}

const FOUND = { poor: "Fix", fair: "Soon", good: "Good" } as const;
/** What the garage saw on this car, area by area. The good ones share one line. */
export function FoundOnCar({ inspection, busy, onOpen, closed }: { inspection: Inspection | null; busy: boolean; onOpen: () => void; closed: boolean }) {
  const areas = (inspection?.checklist ?? []).filter((i) => i.area === "service_specific" && i.rating && i.rating !== "not_applicable");
  const bad = areas.filter((i) => i.rating !== "good"), good = areas.filter((i) => i.rating === "good");
  if (closed && !inspection) return null;
  return (
    <Section title="What we found" {...(areas.length ? { note: `${areas.length} ${areas.length === 1 ? "area" : "areas"}` } : {})}>
      <Panel>
        {bad.map((i) => <ListRow key={i.key} title={i.label} sub={i.notes ?? undefined} end={FOUND[i.rating as "poor" | "fair"]} tone={i.rating === "poor" ? "late" : "ink"} />)}
        {good.length ? <ListRow title={good.map((i) => i.label).join(", ")} wrap end="Good" tone="ink" /> : null}
        <ListRow title={inspection?.status === "finalized" ? "Full check" : "Check the car"} sub={inspection ? undefined : "Brakes, suspension, engine, AC, battery, tyres"} end={busy ? "Opening" : !inspection ? "Start" : inspection.status === "finalized" ? "See" : "Go on"} onPress={onOpen} />
      </Panel>
    </Section>
  );
}
