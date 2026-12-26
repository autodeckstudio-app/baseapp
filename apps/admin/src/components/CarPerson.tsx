"use client";
// Who has this car, and who has worked on it. The office can hand it to someone else at any time.
import { useState } from "react";
import { carLead, carWorkers, type ServiceJob } from "@autodeck/core";
import { Row, Rows } from "../experience/office-kit";
import { Said, useSaving } from "../experience/use-saving";
import { assignJob, getFloorPeople, type FloorPerson } from "../lib/staff-service";

export function CarPerson({ job }: { job: ServiceJob }) {
  const { busy, said, run } = useSaving();
  const [people, setPeople] = useState<FloorPerson[] | null>(null);
  const [open, setOpen] = useState(false);
  const lead = carLead(job);
  // Nobody needs to take a car that is only waiting to go home.
  const over = job.status === "DELIVERED" || job.status === "CANCELLED" || (job.status === "READY_FOR_DELIVERY" && !lead);
  const workers = carWorkers(job).map((w) => w.name).join(", ");
  const worked = workers ? `Worked on by ${workers}` : undefined;
  if (over) return lead || workers ? <Rows><Row title={lead ? `Done by ${lead.name}` : "Done"} {...(worked ? { sub: worked } : {})} /></Rows> : null;
  const load = () => {
    if (open) { setOpen(false); return; }
    setOpen(true); setPeople(null);
    void run(async () => setPeople(await getFloorPeople()), "").then((ok) => { if (!ok) setOpen(false); });
  };
  const give = (p: FloorPerson | null) => { if (!busy) void run(() => assignJob(job.id, p?.id ?? null, lead?.id ?? null), p ? `${p.name} has this car now.` : "The car is back with the team.").then((ok) => { if (ok) setOpen(false); }); };
  return (
    <>
      <Rows>
        <Row onPress={load} title={lead ? `${lead.name} has this car` : "Nobody has this car"} {...(worked ? { sub: worked } : {})} end={open ? "Close" : lead ? "Change" : "Pick"} />
        {open && people ? people.map((p) => <Row key={p.id} title={p.name} sub={`${p.does}, ${p.here ? "here now" : "not in"}`} end={p.id === lead?.id ? "Has it" : "Give"} tone={p.id === lead?.id ? "plain" : "act"} {...(p.id === lead?.id ? {} : { onPress: () => give(p) })} />) : null}
        {open && people && lead ? <Row onPress={() => give(null)} title="Nobody for now" end="Take back" /> : null}
      </Rows>
      {said?.text ? <Said said={said} /> : null}
    </>
  );
}
