// Office People: one row per customer, and the last word says what matters most about them today.
import { customerKind, isToCollect, jobDuePaise, vehicleSnapshotLabel, type Customer, type Membership, type ServiceJob, type Vehicle } from "@autodeck/core";
import { formatPaise } from "./format";

export type PeopleFilter = "all" | "app" | "walkin" | "owes" | "club" | "wrote";
export type Person = {
  id: string; name: string; phone: string; email: string; addedAt: string; onApp: boolean; cars: Vehicle[]; carLine: string; club: string | null; duePaise: number; unread: number;
  end: string; tone: "late" | "act" | "plain"; order: string;
};
const CLUB: Record<string, string> = { starter: "Starter", silver: "Silver", gold: "Gold", platinum: "Platinum" };
export const clubName = (tier: string): string => CLUB[tier] ?? tier;
export const carLabel = (v: Vehicle): string => vehicleSnapshotLabel(v) || v.registrationNumber || "Car";

const dayOf = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
/** "Today", "Yesterday", or "14 Dec" (with the year when it is not this year). */
export function lastVisitLabel(iso: string, now: Date = new Date()): string {
  const a = dayOf(new Date(iso));
  const t = dayOf(now);
  if (a === t) return "Today";
  if (a === dayOf(new Date(now.getTime() - 86_400_000))) return "Yesterday";
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", ...(a.slice(0, 4) !== t.slice(0, 4) ? { year: "numeric" } : {}), timeZone: "Asia/Kolkata" });
}

type PersonJob = Pick<ServiceJob, "customerId" | "createdAt" | "status" | "paymentStatus" | "totalAmount" | "scheduledDate"> & Partial<Pick<ServiceJob, "combinedSettlement" | "offlineSettlement">>;
const AWAY = new Set(["PENDING_VEHICLE", "DELIVERED", "CANCELLED"]);

export function peopleOf(i: { customers: Customer[]; vehicles: Vehicle[]; jobs: PersonJob[] | undefined; memberships: Pick<Membership, "customerId" | "tier" | "status">[] | undefined; unread: Record<string, number> }, now = new Date()): Person[] {
  const today = dayOf(now);
  const cars = new Map<string, Vehicle[]>();
  for (const v of i.vehicles) cars.set(v.ownerId, [...(cars.get(v.ownerId) ?? []), v]);
  const club = new Map<string, string>();
  for (const m of i.memberships ?? []) if (m.status === "active") club.set(m.customerId, clubName(m.tier));
  const jobs = new Map<string, PersonJob[]>();
  for (const j of i.jobs ?? []) if (j.status !== "CANCELLED") jobs.set(j.customerId, [...(jobs.get(j.customerId) ?? []), j]);
  return i.customers.map((c) => {
    const mine = jobs.get(c.id) ?? [];
    const own = cars.get(c.id) ?? [];
    const duePaise = mine.reduce((t, j) => t + (isToCollect(j as ServiceJob) ? jobDuePaise(j as ServiceJob) : 0), 0);
    const unread = i.unread[c.id] ?? 0;
    const here = mine.some((j) => !AWAY.has(j.status));
    const next = mine.filter((j) => j.status === "PENDING_VEHICLE" && j.scheduledDate >= today).map((j) => j.scheduledDate).sort()[0];
    const last = mine.map((j) => j.createdAt).sort().at(-1);
    const [end, tone, rank] = duePaise > 0 ? [`${formatPaise(duePaise)} due`, "late", "0"] as const
      : unread ? ["Wrote to us", "act", "1"] as const
      : here ? ["In the studio", "plain", "2"] as const
      : next ? [next === today ? "Coming today" : `Coming ${lastVisitLabel(`${next}T06:30:00Z`, now)}`, "plain", "3"] as const
      : [last ? lastVisitLabel(last, now) : i.jobs ? "New" : "", "plain", "4"] as const;
    return {
      id: c.id, name: c.name || "No name yet", phone: c.phone ?? "", email: c.email ?? "", addedAt: c.createdAt, onApp: customerKind(c) === "App customer", cars: own, club: club.get(c.id) ?? null, duePaise, unread, end, tone,
      carLine: own.length ? `${carLabel(own[0] as Vehicle)}${own.length > 1 ? ` and ${own.length - 1} more` : ""}` : "No car yet",
      order: `${rank}${rank === "4" ? String(9e15 - Date.parse(last ?? c.createdAt)).padStart(16, "0") : rank === "3" ? next : c.name}`,
    };
  }).sort((a, b) => a.order.localeCompare(b.order));
}
export const inFilter = (p: Person, f: PeopleFilter): boolean => f === "owes" ? p.duePaise > 0 : f === "club" ? p.club !== null : f === "wrote" ? p.unread > 0 : f === "app" ? p.onApp : f === "walkin" ? !p.onApp : true;
