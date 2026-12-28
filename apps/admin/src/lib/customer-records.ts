// Office, all customer records: who is on the app, what is stored about each, and which of it was only a test.
// Mirrors functions/src/schemas/test-data.ts.
import { csvText } from "./csv";
import { statusLabel } from "./status-label";

export type VisitRecord = { id: string; kind: "booking" | "walkin"; what: string; car: string; date: string; status: string; paidPaise: number; onlinePaise: number; bills: number };
export type CustomerRecord = { id: string; name: string; phone: string; email: string; onApp: boolean; appSince: string | null; addedAt: string; team: boolean; deleted: boolean; cars: string[]; visits: VisitRecord[]; paidPaise: number; onlinePaise: number; bills: number };
export type Removal = { id: string; at: string; names: string[]; records: number; state: "removing" | "removed" | "restored" };
/** Two records of one person that became one. */
export type Joined = { id: string; at: string; names: string[] };
export type Records = { customers: CustomerRecord[]; removals: Removal[]; /** Missing until the server is updated. */ joins?: Joined[] };
/** Mirrors joinPlanSchema in functions/src/schemas/customer.ts. */
export type JoinPlan = { keep: { id: string; name: string }; gone: { id: string; name: string }; counts: { what: string; n: number }[]; stops: string[]; key: string; joinId: string | null };
export type Pick = { customerIds: string[]; bookingIds: string[]; walkinIds: string[]; listingIds?: string[]; leadIds?: string[]; paperIds?: string[]; films?: { vehicleId: string; id: string }[] };
/** One thing that waits for the office, by name. `gone`: its car was removed, so nobody can finish it. */
export type WaitingRecord = { kind: "listing" | "lead" | "paper" | "film"; id: string; vehicleId: string | null; title: string; sub: string; at: string; gone: boolean };
export const waitingPick = (all: WaitingRecord[]): Partial<Pick> => {
  const ids = (k: WaitingRecord["kind"]) => all.filter((x) => x.kind === k).map((x) => x.id);
  const films = all.flatMap((x) => (x.kind === "film" && x.vehicleId ? [{ vehicleId: x.vehicleId, id: x.id }] : []));
  // A car for sale takes the people who asked about it along, so naming them twice would do no harm.
  return Object.fromEntries(Object.entries({ listingIds: ids("listing"), leadIds: ids("lead"), paperIds: ids("paper"), films }).filter(([, v]) => v.length));
};
export type RemovalPlan = { key: string; records: number; counts: { what: string; n: number }[]; onlinePaise: number; counterPaise: number; returnedPaise: number; stops: string[]; removalId: string | null };

export type RecordFilter = "all" | "app" | "walkin" | "novisit";
export function recordsShown(all: CustomerRecord[], filter: RecordFilter, search: string): CustomerRecord[] {
  const q = search.trim().toLowerCase().replace(/\s/g, "");
  return all.filter((c) => (filter === "app" ? c.onApp && !c.deleted : filter === "walkin" ? !c.onApp && !c.deleted : filter === "novisit" ? !c.visits.length : true)
    && (!q || [c.name, c.phone, c.email, ...c.cars].join(" ").toLowerCase().replace(/\s/g, "").includes(q)));
}

/** A person takes all their visits along, so a visit is only named on its own when its person stays. */
export function pickOf(all: CustomerRecord[], ticked: ReadonlySet<string>): Pick {
  const visits = all.filter((c) => !ticked.has(c.id)).flatMap((c) => c.visits).filter((v) => ticked.has(v.id));
  return { customerIds: all.filter((c) => ticked.has(c.id)).map((c) => c.id), bookingIds: visits.filter((v) => v.kind === "booking").map((v) => v.id), walkinIds: visits.filter((v) => v.kind === "walkin").map((v) => v.id) };
}
const some = (n: number, one: string) => (n ? `${n} ${one}${n === 1 ? "" : "s"}` : "");
export const pickWords = (p: Pick): string => [some(p.customerIds.length, "customer"), some(p.bookingIds.length + p.walkinIds.length, "visit")].filter(Boolean).join(", ");
const kindOf = (c: CustomerRecord): string => (c.deleted ? "Left AutoDeck" : c.onApp ? "App customer" : "Walk-in");
export const recordWords = (c: CustomerRecord): string => [kindOf(c), some(c.cars.length, "car"), some(c.visits.length, "visit") || "No visits"].filter(Boolean).join(", ");

const rupees = (paise: number) => paise / 100;
export const customersCsv = (all: CustomerRecord[]): string => csvText(
  ["Name", "Kind", "Phone", "Email", "Signed in since", "Added", "Cars", "Visits", "Paid (Rs)", "Paid online (Rs)", "Bills"],
  all.map((c) => [c.name, kindOf(c), c.phone.replace(/^\+/, ""), c.email, c.appSince?.slice(0, 10) ?? "", c.addedAt.slice(0, 10), c.cars.join("; "), c.visits.length, rupees(c.paidPaise), rupees(c.onlinePaise), c.bills]),
);
export const visitsCsv = (all: CustomerRecord[]): string => csvText(
  ["Customer", "Kind", "Phone", "Date", "Work", "Car", "How", "Status", "Paid (Rs)", "Paid online (Rs)", "Bills"],
  all.flatMap((c) => c.visits.map((v) => [c.name, kindOf(c), c.phone.replace(/^\+/, ""), v.date, v.what, v.car, v.kind === "booking" ? "Booked" : "Came without booking", statusLabel(v.status), rupees(v.paidPaise), rupees(v.onlinePaise), v.bills])),
);
