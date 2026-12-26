import type { TimelineItem } from "./car-timeline";
import { whenText, SOON_DAYS } from "./car-timeline";
import { isPpc } from "@autodeck/core";

// Protection plan for one car: e-warranty cards and the milestones they create.
// Pure. Every date comes from a sealed AutoDeck warranty or a protection the customer reported;
// nothing is guessed. A warranty with no end date never gets an invented one.

const DAY = 86_400_000;
/** Maintenance coat interval for coatings (studio rule, Dec 2026). */
export const COAT_EVERY_MONTHS = 6;

export type ProtectionKindLabel = "Ceramic" | "PPC" | "PPF" | "PPS" | "Film" | "Protection";

export type WarrantyInput = {
  id: string;
  label: string;
  serviceName: string;
  /** Printed on the roll or bottle that went on this car. */
  roll?: string | null;
  category: string;
  startDate: string | null;
  endDate: string | null;
  hasCertificate: boolean;
  revokedAt: string | null;
};

export type DeclaredInput = {
  id: string;
  kind: string;
  brand: string | null;
  startDate: string | null;
  warrantyYears: number | null | undefined;
};

export type EWarrantyCard = {
  key: string;
  kind: ProtectionKindLabel;
  title: string;
  product: string;
  /** "12 Mar 2026 to 12 Mar 2031", or "From 12 Mar 2026" when no end date was recorded. */
  dates: string;
  /** 0 to 1, share of the cover already used. null when there is no end date. */
  progress: number | null;
  /** "4 yr 2 mo left", "45 days left", "Ended", or "Active". */
  status: string;
  active: boolean;
  /** AutoDeck warranty id when a brand e-warranty card is attached; open it through the server. */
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
  const months = Math.floor(days / 30.44);
  const y = Math.floor(months / 12), mo = months % 12;
  return y ? `${y} yr${mo ? ` ${mo} mo` : ""} left` : `${mo} mo left`;
}

function card(i: { key: string; kind: ProtectionKindLabel; title: string; product: string; start: number | null; end: number | null; certificateFor: string | null; source: "autodeck" | "customer"; now: number }): EWarrantyCard {
  const { start, end, now } = i;
  const days = end === null ? null : Math.round((end - now) / DAY);
  const dates = start !== null && end !== null ? `${fmt(start)} to ${fmt(end)}` : start !== null ? `From ${fmt(start)}` : end !== null ? `Until ${fmt(end)}` : "Dates not recorded";
  const progress = start !== null && end !== null && end > start ? Math.min(1, Math.max(0, (now - start) / (end - start))) : null;
  return { key: i.key, kind: i.kind, title: i.title, product: i.product, dates, progress, status: days === null ? "Active" : leftText(days), active: days === null || days >= 0, certificateFor: i.certificateFor, source: i.source };
}

/** One card per AutoDeck warranty (not revoked) and per reported protection with a brand or warranty. Active first, then newest. */
export function eWarrantyCards(i: { warranties: WarrantyInput[]; declared: DeclaredInput[]; now?: number }): EWarrantyCard[] {
  const now = i.now ?? Date.now();
  const out: Array<EWarrantyCard & { at: number }> = [];
  for (const w of i.warranties) {
    if (w.revokedAt) continue;
    const start = iso(w.startDate), end = iso(w.endDate);
    out.push({ ...card({ key: `w-${w.id}`, kind: kindOf(w.category, w.serviceName), title: w.label, product: w.roll ? `${w.serviceName}, number ${w.roll}` : w.serviceName, start, end, certificateFor: w.hasCertificate ? w.id : null, source: "autodeck", now }), at: start ?? 0 });
  }
  for (const d of i.declared) {
    const kind = kindOf(d.kind, d.brand ?? "");
    if (!d.brand && !d.warrantyYears) continue;
    const start = iso(d.startDate);
    const end = start !== null && d.warrantyYears ? addMonths(start, d.warrantyYears * 12) : null;
    const title = `${d.brand ? d.brand + " " : ""}${kind}${d.warrantyYears ? `, ${d.warrantyYears}-year warranty` : ""}`;
    out.push({ ...card({ key: `d-${d.id}`, kind, title, product: "Reported by you", start, end, certificateFor: null, source: "customer", now }), at: start ?? 0 });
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
    push(`wend-${w.id}`, end, `${w.label} ends`, "Brand warranty. Book an inspection before it ends.", 60);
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
