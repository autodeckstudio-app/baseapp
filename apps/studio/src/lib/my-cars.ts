// Today in the order that helps this person: their own cars, then cars nobody has, then the ones a teammate has.
import { carLead, todayOrder, type ServiceJob, type TodayCar } from "@autodeck/core";

/** Everyone who has a part of this car's visit, once each. */
export function carPeople(job: ServiceJob & { parts?: ServiceJob[] }): { id: string; name: string }[] {
  const all = (job.parts?.length ? job.parts : [job]).filter((j) => j.status !== "DELIVERED" && j.status !== "CANCELLED").flatMap((j) => carLead(j) ?? []);
  return all.filter((p, i) => all.findIndex((q) => q.id === p.id) === i);
}

export function myOrder(cars: TodayCar[], myId: string | null): { now: TodayCar | null; mine: TodayCar[]; rest: TodayCar[] } {
  const has = (c: TodayCar) => carPeople(c.job);
  const isMine = (c: TodayCar) => myId !== null && has(c).some((p) => p.id === myId);
  const groups = [cars.filter(isMine), cars.filter((c) => !isMine(c) && !has(c).length), cars.filter((c) => !isMine(c) && has(c).length)].map(todayOrder);
  // A car that has not come in yet waits, unless it is late or nothing else is here.
  const lead = groups.find((g) => g.now && (g.now.step !== "come" || g.now.late)) ?? groups.find((g) => g.now);
  const rows = (g: (typeof groups)[number] | undefined) => (!g?.now ? [] : g === lead || g.now.step === "come" ? g.next : [g.now, ...g.next]);
  return { now: lead?.now ?? null, mine: rows(groups[0]), rest: [...rows(groups[1]), ...rows(groups[2])] };
}
