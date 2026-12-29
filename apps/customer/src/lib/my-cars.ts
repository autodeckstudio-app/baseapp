// My cars: the dates that are coming up and the paper rows. Built only from the customer's own papers and Club plan.
const DAY = 86_400_000;

export type ComingUpRow = { key: string; day: string; month: string; title: string; detail: string; at: number; kind: "paper" | "club"; vehicleId?: string | undefined };
const PAPER: Record<string, string> = { INSURANCE: "Insurance renews", PUC: "PUC ends", FASTAG: "FASTag ends", RC: "RC ends" };

/** Dates within the next 90 days, soonest first, at most three. Expired or past dates are left out. */
export function comingUp(p: {
  cars: Array<{ id: string; name: string }>;
  papers: Array<{ id: string; vehicleId: string; kind: string; expiresOn: string | null; status: string; supersededAt?: string | null }>;
  club: { name: string; endDate: string | null } | null;
  now?: number;
}): ComingUpRow[] {
  const now = p.now ?? Date.now();
  const rows: ComingUpRow[] = [];
  const add = (key: string, iso: string, title: string, detail: string, kind: ComingUpRow["kind"], vehicleId?: string) => {
    const at = new Date(`${iso.slice(0, 10)}T00:00:00+05:30`).getTime();
    if (!Number.isFinite(at) || at < now - DAY || at > now + 90 * DAY) return;
    const d = new Date(at);
    rows.push({ key, at, kind, vehicleId, title, detail, day: d.toLocaleDateString("en-IN", { day: "numeric", timeZone: "Asia/Kolkata" }), month: d.toLocaleDateString("en-IN", { month: "short", timeZone: "Asia/Kolkata" }) });
  };
  const names = Object.fromEntries(p.cars.map((c) => [c.id, c.name]));
  const seen = new Set<string>();
  for (const x of p.papers) {
    if (seen.has(x.id)) continue;
    seen.add(x.id);
    const title = PAPER[x.kind];
    if (!title || !x.expiresOn || x.supersededAt || x.status === "REJECTED" || !names[x.vehicleId]) continue;
    add(`paper-${x.id}`, x.expiresOn, title, names[x.vehicleId] ?? "Your car", "paper", x.vehicleId);
  }
  if (p.club?.endDate) add("club", p.club.endDate, "Club renews", p.club.name, "club");
  return rows.sort((a, b) => a.at - b.at).slice(0, 3);
}

export type PaperRow = { key: string; title: string; sub: string; late: boolean };
const PAPER_NAME: Record<string, string> = { RC: "RC book", INSURANCE: "Insurance", PUC: "PUC", FASTAG: "FASTag" };
/** The papers this car has, the ones that end soonest first. */
export function paperRows(papers: Array<{ id: string; kind: string; title?: string | null; expiresOn: string | null; status: string; supersededAt?: string | null }>, now = Date.now()): PaperRow[] {
  return papers.filter((x) => !x.supersededAt && x.status !== "REJECTED").map((x) => {
    const at = x.expiresOn ? new Date(`${x.expiresOn.slice(0, 10)}T23:59:59+05:30`).getTime() : null;
    const left = at === null ? null : Math.floor((at - now) / DAY);
    const sub = left === null ? "Kept safe here" : left < 0 ? "Expired" : left === 0 ? "Ends today" : left <= 30 ? `Ends in ${left} day${left === 1 ? "" : "s"}` : `Ends ${new Date(at as number).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" })}`;
    return { key: x.id, title: PAPER_NAME[x.kind] ?? x.title ?? "Paper", sub, late: left !== null && left < 0, at: at ?? Infinity };
  }).sort((a, b) => a.at - b.at).map(({ at: _at, ...r }) => r);
}

/** The car after (1) or before (-1) this one, round and round. Undefined with one car: its picture has nothing to swipe to. */
export function besideCar(cars: ReadonlyArray<{ id: string }>, id: string | null | undefined, open: (id: string) => void): ((step: 1 | -1) => void) | undefined {
  if (cars.length < 2) return undefined;
  return (step) => { const next = cars[(Math.max(0, cars.findIndex((c) => c.id === id)) + step + cars.length) % cars.length]; if (next) open(next.id); };
}

/** Car page tabs, in design order. */
export const CAR_TABS = ["overview", "protection", "papers", "history"] as const;
export type CarTab = (typeof CAR_TABS)[number];

/** Reads the `tab` route param. Older links said "documents" for Papers and "upcoming" for Overview. */
export function carTabFromParam(raw: string | string[] | undefined): CarTab {
  const v = Array.isArray(raw) ? raw[0] : raw;
  if (v === "documents") return "papers";
  if (v === "upcoming") return "overview";
  return (CAR_TABS as readonly string[]).includes(v ?? "") ? (v as CarTab) : "overview";
}
