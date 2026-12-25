// Who has this car: one line on the car's page, and a sheet to take it or give it to someone.
import { useEffect, useState } from "react";
import { Text } from "react-native";
import { httpsCallable } from "firebase/functions";
import { carLead, movesCars, type ServiceJob } from "@autodeck/core";
import { Button } from "@autodeck/ui";
import { floor } from "@autodeck/ui/tokens";
import { useMyDay } from "../hooks/useMyDay";
import { functions } from "../lib/firebase";
import { dayErrorNote } from "../lib/my-day";
import { ListRow, Panel, Quiet } from "./floor-kit";
import { Sheet } from "./Sheet";

export interface FloorPerson { id: string; name: string; does: string; me: boolean; here: boolean }

export function CarPerson({ job }: { job: ServiceJob }) {
  const person = useMyDay().person, myId = person?.id ?? null;
  const [open, setOpen] = useState(false);
  const [people, setPeople] = useState<FloorPerson[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const lead = carLead(job);
  const over = job.status === "DELIVERED" || job.status === "CANCELLED";
  useEffect(() => {
    if (!open) return undefined;
    let live = true;
    setNote(null); setPeople(null);
    httpsCallable<object, { people: FloorPerson[] }>(functions, "getFloorPeople")({}).then((r) => { if (live) setPeople(r.data.people); }, () => { if (live) setNote("The team did not load. Check your internet."); });
    return () => { live = false; };
  }, [open, attempt]);

  async function give(employeeId: string | null) {
    if (busy) return;
    setBusy(true); setNote(null);
    try { await httpsCallable(functions, "assignJob")({ jobId: job.id, employeeId, expected: lead?.id ?? null }); setOpen(false); }
    catch (e) { setNote((e as { code?: string }).code?.endsWith("aborted") && e instanceof Error ? e.message : dayErrorNote(e)); }
    finally { setBusy(false); }
  }
  // A garage helper takes a free car or gives their own back; the manager moves the rest.
  const helper = person !== null && !movesCars(person), locked = helper && lead !== null && lead.id !== myId;
  if (over) return lead ? <ListRow title={`Done by ${lead.id === myId ? "you" : lead.name}`} /> : null;
  return (
    <>
      <ListRow title={!lead ? "Nobody has this car" : lead.id === myId ? "You have this car" : `${lead.name} has this car`} {...(locked ? {} : { end: lead ? "Change" : "Pick", onPress: () => setOpen(true) })} />
      <Sheet open={open} title="Who has this car?" onClose={() => setOpen(false)}>
        {note ? <Text accessibilityRole="alert" style={{ fontSize: 13, lineHeight: 20, color: floor.soft }}>{note}</Text> : null}
        {people ? (
          <Panel>
            {people.filter((p) => !helper || p.me).map((p) => <ListRow key={p.id} title={p.me ? `${p.name} (you)` : p.name} sub={`${p.does}, ${p.here ? "here now" : "not in"}`} end={p.id === lead?.id ? "Has it" : p.me ? "Take" : "Give"} {...(p.id === lead?.id || busy ? { tone: "ink" as const } : { onPress: () => void give(p.id) })} />)}
            {lead ? <ListRow title="Nobody for now" sub="The car goes back to the team" end="Give back" {...(busy ? {} : { onPress: () => void give(null) })} /> : null}
          </Panel>
        ) : note ? <Button label="Try again" variant="secondary" onPress={() => setAttempt((n) => n + 1)} /> : <Quiet>Loading the team.</Quiet>}
      </Sheet>
    </>
  );
}
