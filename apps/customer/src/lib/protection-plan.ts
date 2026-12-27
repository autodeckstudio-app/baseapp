import type { TimelineItem } from "./car-timeline";
import { whenText, SOON_DAYS } from "./car-timeline";
import { AREA_LABEL, isPaintProtection, isPpc, protectionLevel, warrantyView, type FittedArea, type Warranty } from "@autodeck/core";

// Protection plan for one car: e-warranty cards and the milestones they create.
// Pure. Every date comes from a sealed AutoDeck warranty or a protection the customer reported;
// nothing is guessed. A warranty with no end date never gets an invented one.

const DAY = 86_400_000;
/** Maintenance coat interval for coatings (studio rule, Dec 2026). */
export const COAT_EVERY_MONTHS = 6;

export type ProtectionKindLabel = "Ceramic" | "PPC" | "PPF" | "PPS" | "Film" | "Protection";

/** The card AutoDeck gave, and the kind of service it came from (older cards do not say what was fitted). */
export type WarrantyInput = Warranty & { category: string };

export type DeclaredInput = {
  id: string;
  kind: string;
  brand: string | null;
  coverage?: string | null | undefined;
  startDate: string | null;
  warrantyYears: number | null | undefined;
};

export type EWarrantyCard = {
  key: string;
  /** "Ceramic coating" */
  type: string;
  product: string;
  /** Which part of the car, and the number on the roll or bottle. */
  detail: string;
  /** "3 years", "Lifetime", or what is still to come. */
  covered: string;
  /** "12 Mar 2026 to 12 Mar 2031", or "From 12 Mar 2026" when no end date was recorded. */
  dates: string;
  /** 0 to 1, share of the cover still left. null when there is no end date. */
  left: number | null;
  /** "4 yr 2 mo left", "45 days left" or "Ended". Empty when there is no end date. */
  status: string;
  active: boolean;
  /** AutoDeck warranty id when a brand e-warranty is attached; open it through the server. */
  certificateFor: string | null;
  source: "autodeck" | "customer";
};

const iso = (s: string | null | undefined) => (s && /^\d{4}-\d{2}-\d{2}/.test(s) && !Number.isNaN(Date.parse(s)) ? Date.parse(s.slice(0, 10) + "T00:00:00+05:30") : null);
const fmt = (ms: number) => new Date(ms).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

export function kindOf(category: string, name = ""): ProtectionKindLabel {
  const c = category.toLowerCase(), n = name.toLowerCase();
  if (c === "ppc" || isPpc(name)) return "PPC";
  if (c === "ceramic" || c === "coating" || /ceramic|graphene|coat/.test(n)) return "Ceramic";
  if (c === "pps" || /\bpps\b|spray-on/.test(n)) return "PPS";
  if (c === "ppf" || /\bppf\b|protection film/.test(n)) return "PPF";
  if (/film|wrap|tint/.test(c + " " + n)) return "Film";
  return "Protection";
}

/** The card given in the last two weeks, for a word on Home. */
export function newWarrantyCard(warranties: readonly Warranty[], now = Date.now()): Warranty | null {
  return warranties.find((w) => !w.revokedAt && now - Date.parse(w.sealedAt) < 14 * DAY) ?? null;
}

/** Adds whole calendar months, clamping to the month's last day (31 Jan + 1 month = 28/29 Feb). */
export function addMonths(ms: number, months: number): number {
  const d = new Date(ms + 5.5 * 3_600_000);
  const y = d.getUTCFullYear(), m = d.getUTCMonth() + months, day = d.getUTCDate();
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return Date.UTC(y, m, Math.min(day, last)) - 5.5 * 3_600_000;
}

export function leftText(days: number): string {
  if (days < 0) return "Ended";
  if (days === 0) return "Ends today";
  if (days <= 60) return `${days} day${days === 1 ? "" : "s"} left`;
  // A card given today for three years says three years, not two years and eleven months.
  const months = Math.floor(days / 30.4375 + 0.1);
  const y = Math.floor(months / 12), mo = months % 12;
  return y ? `${y} yr${mo ? ` ${mo} mo` : ""} left` : `${mo} mo left`;
}

const longKind = (kind: ProtectionKindLabel): string => { const key = kind.toLowerCase(); return isPaintProtection(key) ? protectionLevel(key).long : kind; };
function cover(start: number | null, end: number | null, now: number): Pick<EWarrantyCard, "left" | "status" | "active"> {
  if (end === null) return { left: null, status: "", active: true };
  const days = Math.round((end - now) / DAY);
  return { left: start !== null && end > start ? Math.min(1, Math.max(0, (end - now) / (end - start))) : null, status: leftText(days), active: days >= 0 };
}

/** One card per AutoDeck warranty (not revoked) and per reported protection with a brand or warranty. Active first, then newest. */
export function eWarrantyCards(i: { warranties: WarrantyInput[]; declared: DeclaredInput[]; now?: number }): EWarrantyCard[] {
  const now = i.now ?? Date.now();
  const out: Array<EWarrantyCard & { at: number }> = [];
  for (const w of i.warranties) {
    if (w.revokedAt) continue;
    const v = warrantyView(w), start = iso(w.startDate);
    out.push({ key: `w-${w.id}`, type: w.kind ? v.type : longKind(kindOf(w.category, w.serviceName)), product: v.product, detail: v.detail, covered: v.asks && !w.termAt ? "Years being added" : v.covered, dates: v.dates, ...cover(start, iso(w.endDate), now), certificateFor: w.certificatePath ? w.id : null, source: "autodeck", at: start ?? 0 });
  }
  for (const d of i.declared) {
    if (!d.brand && !d.warrantyYears) continue;
    const type = longKind(kindOf(d.kind, d.brand ?? "")), start = iso(d.startDate);
    const end = start !== null && d.warrantyYears ? addMonths(start, d.warrantyYears * 12) : null;
    out.push({ key: `d-${d.id}`, type, product: d.brand ?? type, detail: [AREA_LABEL[d.coverage as FittedArea], "as you told us"].filter(Boolean).join(", ").replace(/^a/, "A"), covered: d.warrantyYears ? `${d.warrantyYears} year${d.warrantyYears === 1 ? "" : "s"}` : "", dates: start !== null && end !== null ? `${fmt(start)} to ${fmt(end)}` : start !== null ? `From ${fmt(start)}` : "Date not given", ...cover(start, end, now), certificateFor: null, source: "customer", at: start ?? 0 });
  }
  return out.sort((a, b) => Number(b.active) - Number(a.active) || b.at - a.at).map(({ at: _at, ...c }) => c);
}

/**
 * Upcoming milestones from protection: warranty end for every dated cover, and the next
 * maintenance coat for a reported ceramic (AutoDeck jobs already get theirs from the care plan).
 */
export function protectionMilestones(i: { warranties: WarrantyInput[]; declared: DeclaredInput[]; now?: number }): TimelineItem[] {
  const now = i.now ?? Date.now();
  const out: TimelineItem[] = [];
  const push = (key: string, at: number, title: string, sub: string, soonDays: number) => {
    const days = Math.round((at - now) / DAY);
    if (days < -30) return; // long past: history, not upcoming
    out.push({ key, when: whenText(days, at), title, sub, soon: days <= soonDays, at, ...(days <= soonDays ? { pill: leftText(days) } : {}) });
  };
  for (const w of i.warranties) {
    const end = iso(w.endDate);
    if (w.revokedAt || end === null) continue;
    push(`wend-${w.id}`, end, `${w.serviceName} warranty ends`, "Book an inspection before it ends.", 60);
  }
  for (const d of i.declared) {
    const start = iso(d.startDate);
    if (start === null) continue;
    const kind = kindOf(d.kind, d.brand ?? "");
    if (d.warrantyYears) push(`dend-${d.id}`, addMonths(start, d.warrantyYears * 12), `${d.brand ? d.brand + " " : ""}${kind} warranty ends`, "As you reported it", 60);
    if (kind === "Ceramic") {
      let next = addMonths(start, COAT_EVERY_MONTHS);
      while (next < now - 30 * DAY) next = addMonths(next, COAT_EVERY_MONTHS);
      push(`dcoat-${d.id}`, next, "Maintenance coat", `Every ${COAT_EVERY_MONTHS} months keeps the coating at its best`, SOON_DAYS);
    }
  }
  return out.sort((a, b) => a.at - b.at);
}
