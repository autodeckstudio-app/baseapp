// The warranty card of a film or coating. It fills itself from the job: which product, which part of the car, the roll
// number and the date (owner, 26 Dec 2026: "auto pick the protection, auto fill the e-warranty, show the card").
//
// How long it lasts is never guessed. It is what Office saved for the product, else the maker's own published term, else
// nothing: the card then says what was fitted and when, and Office can fill the years in with one tap.
import type { FittedArea, FittedWork, WorkPart } from "./job-card.js";
import { AREA_LABEL } from "./job-card.js";
import makers from "./maker-warranty.json";
import { isPaintProtection, protectionLevel, serviceBrand } from "./paint-protection.js";
import type { Protection, ProtectionCosmeticKind } from "./types/protection.js";
import type { Service, WarrantyDurationUnit } from "./types/service.js";
import type { Warranty } from "./types/warranty.js";

export interface WarrantyTerm { value: number | null; unit: WarrantyDurationUnit; /** Whose promise it is. */ by: "studio" | "maker" }
/** What Office saved for one product. A null unit means "no warranty period", so nobody is asked again. */
export interface SavedWarrantyTerm { value: number | null; unit: WarrantyDurationUnit | null }
export type SavedWarrantyTerms = Readonly<Record<string, SavedWarrantyTerm>>;

type TermService = Pick<Service, "id" | "name" | "warrantyLabel" | "warrantyDurationValue" | "warrantyDurationUnit">;
/** The maker's published term for this exact product. Sources: docs/WARRANTY-CLAIMS.md. */
export const makerWarranty = (name: string): { duration: string; terms: string; sourceUrl: string } | undefined => (makers as Record<string, { duration: string; terms: string; sourceUrl: string }>)[name];

export function warrantyTerm(service: TermService, saved?: SavedWarrantyTerm | null): WarrantyTerm | null {
  if (saved) return saved.unit ? { value: saved.value, unit: saved.unit, by: "studio" } : null;
  const { warrantyDurationUnit: unit, warrantyDurationValue: value } = service;
  if (unit && (unit === "lifetime" || value)) return { value: unit === "lifetime" ? null : value, unit, by: "studio" };
  const said = makerWarranty(service.name)?.duration ?? "", years = /^(\d+) years?$/.exec(said)?.[1];
  if (years) return { value: Number(years), unit: "years", by: "maker" };
  return /lifetime/i.test(said) ? { value: null, unit: "lifetime", by: "maker" } : null;
}
/** "5-year maker’s warranty", "Lifetime warranty". */
export function termLabel(t: WarrantyTerm): string {
  const whose = t.by === "maker" ? "maker\u2019s warranty" : "warranty";
  return t.unit === "lifetime" ? `Lifetime ${whose}` : `${t.value}-${t.unit.replace(/s$/, "")} ${whose}`;
}
/** Real calendar dates, the last day of a shorter month where needed. Null for a lifetime or no term. */
export function warrantyEnd(start: string, t: Pick<WarrantyTerm, "value" | "unit"> | null): string | null {
  if (!t || t.unit === "lifetime" || !t.value) return null;
  const [y = 0, m = 1, d = 1] = start.slice(0, 10).split("-").map(Number);
  if (t.unit === "days") return new Date(Date.UTC(y, m - 1, d + t.value)).toISOString().slice(0, 10);
  const months = m - 1 + (t.unit === "years" ? t.value * 12 : t.value);
  const last = new Date(Date.UTC(y, months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, months, Math.min(d, last))).toISOString().slice(0, 10);
}

/** What the card says, before and after it is given. */
export interface WarrantyFace {
  lineId: string;
  serviceId: string;
  kind: ProtectionCosmeticKind;
  /** "Ceramic coating" */
  type: string;
  product: string;
  brand: string | null;
  area: FittedArea;
  roll: string | null;
  term: WarrantyTerm | null;
  /** Office's own words for it, from the service: how long, without the extra words after it. */
  label: string | null;
  /** Office still has to say how long this product lasts. */
  asks: boolean;
}
type FaceService = TermService & Parameters<typeof serviceBrand>[0];

type CardPart = Pick<WorkPart, "lineId" | "serviceId" | "title" | "fits">;
/** What went on for this part: what the team wrote down, else exactly what was booked. */
export const fittedOrBooked = (part: CardPart, fitted: Readonly<Record<string, Pick<FittedWork, "name" | "kind" | "area"> & { roll?: string }>> | undefined): (Pick<FittedWork, "name" | "kind" | "area"> & { roll?: string }) | null =>
  part.fits ? fitted?.[part.lineId] ?? { name: part.title, kind: part.fits.kind, area: part.fits.area } : null;

/** One card for each film or coating on the car. */
export function warrantyFaces(parts: readonly CardPart[], fitted: Parameters<typeof fittedOrBooked>[1], serviceOf: (id: string) => FaceService | undefined, saved?: SavedWarrantyTerms | null): WarrantyFace[] {
  return parts.flatMap((part) => {
    const on = fittedOrBooked(part, fitted), service = serviceOf(part.serviceId);
    if (!on) return [];
    // A different product than the booked one never takes the booked one's warranty.
    const asBooked = on.name === part.title && service !== undefined, own = asBooked ? saved?.[service.id] : undefined;
    const term = asBooked ? warrantyTerm(service, own) : null;
    return [{ lineId: part.lineId, serviceId: part.serviceId, kind: on.kind, type: protectionLevel(on.kind).long, product: on.name, brand: asBooked ? serviceBrand(service) : null, area: on.area, roll: on.roll ?? null, term, label: (asBooked && !own && service.warrantyLabel?.split(" \u00b7 ")[0]) || null, asks: asBooked && term === null && own === undefined }];
  });
}
/** "Full car, number AB123" */
export const faceDetail = (f: Pick<WarrantyFace, "area" | "roll">): string => [AREA_LABEL[f.area], f.roll ? `number ${f.roll}` : ""].filter(Boolean).join(", ");

/** Older film or coating still on this car after today's work, which staff may say came off. Only asked when something new went on. */
export function olderOnCar(records: readonly Protection[], faces: readonly Pick<WarrantyFace, "lineId" | "kind" | "area">[], fitted: Readonly<Record<string, Pick<FittedWork, "replaces">>> | undefined): Protection[] {
  if (!faces.length) return [];
  const gone = new Set(faces.map((f) => fitted?.[f.lineId]?.replaces?.id));
  const swapped = (p: Protection) => faces.some((f) => !fitted?.[f.lineId] && f.kind === p.kind && f.area === p.coverage);
  return records.filter((p) => (p.lifecycle ?? "current") === "current" && isPaintProtection(p.kind) && !gone.has(p.id) && !swapped(p));
}
export const olderLabel = (p: Pick<Protection, "kind" | "provider" | "coverage">): string => [p.provider || (isPaintProtection(p.kind) ? protectionLevel(p.kind).long : "Protection"), AREA_LABEL[p.coverage as FittedArea]?.toLowerCase()].filter(Boolean).join(", ");

/** One card as Office and the Team app show it: a preview before the car goes home, the real one after. */
export interface WarrantyCardView { key: string; lineId: string | null; type: string; product: string; detail: string; covered: string; dates: string; asks: boolean; warranty: Warranty | null }
const day = (iso: string) => new Date(`${iso.slice(0, 10)}T06:30:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
export const warrantyDates = (start: string, end: string | null): string => (end ? `${day(start)} to ${day(end)}` : `From ${day(start)}`);
export const faceView = (f: WarrantyFace): WarrantyCardView => ({ key: f.lineId, lineId: f.lineId, type: f.type, product: f.product, detail: faceDetail(f), covered: f.label ?? (f.term ? termLabel(f.term) : ""), dates: "Starts at handover", asks: f.asks, warranty: null });
export function warrantyView(w: Warranty, saved?: SavedWarrantyTerms | null): WarrantyCardView {
  const type = w.kind ? protectionLevel(w.kind).long : "Warranty", dated = Boolean(w.term || w.endDate || !w.lineId);
  return { key: w.id, lineId: w.lineId ?? null, type, product: w.serviceName, detail: w.area ? faceDetail({ area: w.area, roll: w.productBatchNumber }) : w.productBatchNumber ? `Number ${w.productBatchNumber}` : "", covered: w.revokedAt ? "Cancelled" : dated ? w.warrantyLabel : "", dates: warrantyDates(w.startDate, w.endDate), asks: !dated && !w.revokedAt && saved?.[w.serviceId] === undefined, warranty: w };
}
/** What this car's visit shows: the cards already given, and a preview for each film or coating that has none yet. */
export function warrantyViews(faces: readonly WarrantyFace[], given: readonly Warranty[], saved?: SavedWarrantyTerms | null, home = false): WarrantyCardView[] {
  const has = (f: WarrantyFace) => given.some((w) => (w.lineId ? w.lineId === f.lineId : w.serviceId === f.serviceId));
  return [...given.map((w) => warrantyView(w, saved)), ...faces.filter((f) => !has(f)).map((f) => ({ ...faceView(f), ...(home ? { asks: true, dates: "No card given yet" } : {}) }))];
}
export const TERM_CHOICES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12] as const;
