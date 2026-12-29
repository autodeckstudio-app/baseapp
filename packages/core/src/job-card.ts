// The job card: what is ticked on a car, service by service (owner, 25 Dec 2026: "a garage needs its own job card and
// so does the studio"). Every service on the car is one PART with its own short list. A wash lists its steps, film lists
// the panels, a repair lists the lines the customer approved. Pure: the server and all three apps build the same card.
import { finalChecksForServices, type FinalCheckTick } from "./final-checks.js";
import { GARAGE_EXTRA_SERVICE_ID, type QuoteDraftLine } from "./quote-draft.js";
import { inWorkOrder, serviceKind, type MapService, type ServiceKind } from "./service-map.js";
import { protectionLevel } from "./paint-protection.js";
import type { ProtectionCosmeticKind } from "./types/protection.js";
import { isPricing, type CarStep } from "./car-step.js";

export type JobTeam = "studio" | "garage";
/** How the part is worked, which decides its words and its track. */
export type WorkTrade = "wash" | "film" | "coat" | "garage" | "other";
export type FittedArea = "full_body" | "full_front" | "high_impact";
export interface WorkStep {
  /** `${lineId}:${key}`, unique on the card. */
  id: string;
  label: string;
  sub?: string;
  /** The final check this tick also answers, so nobody is asked twice. */
  check?: string;
  /** A part that has to arrive before it can be fitted. */
  part?: true;
  amountPaise?: number;
}
export interface WorkPart {
  /** The line this part belongs to: `booked-<n>` or `extra-<approvalId>`, the same ids as the work record. */
  lineId: string;
  serviceId: string;
  title: string;
  team: JobTeam;
  trade: WorkTrade;
  /** Set when the car's history must say what went on the paint. */
  fits: { kind: ProtectionCosmeticKind; area: FittedArea } | null;
  steps: WorkStep[];
}
/** One tick, or a part that is still on its way. */
export interface WorkTick extends FinalCheckTick { waiting?: string }
export type WorkTicks = Record<string, WorkTick>;
/** What was really fitted on one line, answered once when the film or coating is done. */
export interface FittedWork { name: string; kind: ProtectionCosmeticKind; area: FittedArea; replaces: { id: string; revision: number } | null; /** Printed on the roll or bottle. It goes on the warranty. */ roll?: string; at: string; by: string; byName: string }

export type CardService = MapService & { coverageLevel?: string | null };
export interface CardExtra { id: string; serviceId: string; serviceName: string; status: string; lines?: readonly QuoteDraftLine[]; carSize?: unknown; priceImpact?: number }
/** Agreed work to do. A corrected car size is agreed money, never work. */
export const isAgreedWork = (a: { status: string; carSize?: unknown; priceImpact?: number }): boolean => a.status === "approved" && !a.carSize && (a.priceImpact ?? 0) >= 0;
/** The services to load for this card. A price change and typed garage lines have no service of their own: asking for one
 *  is refused, and one refused read used to lose the whole card. */
export const cardServiceIds = (job: Pick<CardJob, "serviceId"> & { lines?: ReadonlyArray<{ serviceId: string }> | undefined }, extras: ReadonlyArray<Pick<CardExtra, "serviceId" | "status" | "carSize" | "priceImpact">> = []): string[] =>
  [...new Set([job.serviceId, ...(job.lines ?? []).map((l) => l.serviceId), ...extras.filter(isAgreedWork).map((e) => e.serviceId)])].filter((id) => id && id !== GARAGE_EXTRA_SERVICE_ID);
export interface CardJob {
  serviceId: string;
  lines?: ReadonlyArray<{ serviceId: string; name: string }> | undefined;
  /** The approved quote's lines, copied to the job when the repair was booked. */
  workLines?: readonly QuoteDraftLine[] | undefined;
  /** A free check: look at it and put it right, not the whole job again. */
  checkOf?: string | undefined;
}

type Item = readonly [key: string, label: string, check?: string];
const PANELS: Record<FittedArea, readonly Item[]> = {
  full_body: [["bonnet", "Bonnet"], ["bumper", "Front bumper"], ["fenders", "Fenders and mirrors"], ["left", "Doors, left"], ["right", "Doors, right"], ["roof", "Roof"], ["rear", "Boot and rear bumper"]],
  full_front: [["bonnet", "Bonnet"], ["bumper", "Front bumper"], ["fenders", "Fenders and mirrors"], ["lamps", "Headlights"]],
  high_impact: [["bonnet", "Bonnet edge"], ["bumper", "Front bumper"], ["mirrors", "Mirrors"], ["edges", "Door edges and handles"]],
};
const CHECK: readonly Item[] = [["look", "Looked at it with the customer"], ["fix", "Put right"]];
const PREP: Item = ["prep", "Washed and ready to fit"];
const FOAM: Item = ["foam", "Foam wash and rinse", "wash_exterior"], DRY: Item = ["dry", "Dried with a soft cloth", "wash_dried"];
const MATS: Item = ["mats", "Mats and inside glass", "wash_mats_glass"], VACUUM: Item = ["vacuum", "Vacuum"];
const WASHED: readonly Item[] = [FOAM, DRY, MATS, VACUUM];
const DASH: Item = ["dash", "Dashboard and doors polished", "prem_dash_doors"];

function washSteps(name: string): readonly Item[] {
  if (/\bwax\b/.test(name)) return [["foam", "Foam wash and rinse", "wax_wash"], DRY, MATS, VACUUM, ["wax", "Wax on and wiped even", "wax_even"], ["wipe", "Glass and trim wiped", "wax_glass_trim"], DASH];
  if (/\bseal/.test(name)) return [["foam", "Foam wash and rinse", "wax_wash"], DRY, MATS, VACUUM, ["seal", "Sealant on and wiped even", "wax_even"], ["wipe", "Glass and trim wiped", "wax_glass_trim"], DASH];
  if (name.includes("premium")) return [FOAM, ["wheels", "Wheels, tyres and door jambs", "prem_wheels_jambs"], ["air", "Air dried, no water in gaps", "prem_air_dried"], MATS, VACUUM, ["tyres", "Tyre shine on", "prem_tyre_dressing"], DASH];
  return WASHED;
}
function insideSteps(name: string): readonly Item[] {
  if (name.includes("vacuum")) return [["vacuum", "Seats, mats and carpets vacuumed", "gen_inside"], DASH];
  return [["vacuum", "Seats, mats and carpets vacuumed", "int_vacuum"], ["steam", "Steam cleaned where needed", "int_steam"], ["care", "Seats and trim conditioned", "int_conditioned"]];
}
function garageSteps(name: string, title: string): readonly Item[] {
  const main: Item = ["main", title];
  if (name.includes("oil")) return [["main", "New oil and filter in"], ["level", "Oil level correct", "oil_level"], ["leak", "No leak at filter or sump", "oil_leak"], ["light", "Service light reset", "oil_light"]];
  if (/\bac\b|a\/c|air con/.test(name)) return [main, ["temp", "Cooling temperature noted", "ac_temp"], ["leak", "Leak test done", "ac_leak"], ["cabin", "Cabin filter checked", "ac_cabin"]];
  if (name.includes("battery")) return [main, ["volts", "Battery reading noted", "bat_voltage"], ["ends", "Terminals clean and tight", "bat_terminals"], ["charge", "Charging tested", "bat_charging"]];
  if (name.includes("brake")) return [main, ["pads", "Pads and discs measured", "brk_readings"], ["fluid", "Brake fluid checked", "brk_fluid"]];
  if (/alignment|balanc|wheel/.test(name)) return [main, ["print", "Before and after printout", "wc_printout"], ["nuts", "Wheel nuts tightened to spec", "wc_torque"], ["air", "Tyre pressures set", "wc_pressure"]];
  if (/scan|fault|diagnos/.test(name)) return [["main", "Codes read and saved", "scan_saved"], ["share", "Report shared with customer", "scan_shared"]];
  if (/inspect|multi-?point|health|assessment/.test(name)) return [["main", "Tyres, brakes, fluids, underbody checked", "mp_areas"], ["write", "Findings written down with photos", "mp_findings"]];
  return [main];
}
const COATS: Partial<Record<ServiceKind, readonly Item[]>> = {
  glass: [["clean", "Glass cleaned first", "gl_clean"], ["coat", "Coating on every glass", "gl_even"], ["edges", "Wipers and edges wiped", "gl_wipers"]],
  leather: [["clean", "Seats cleaned first", "fl_clean"], ["coat", "Coating on, even", "fl_even"]],
  fabric: [["clean", "Fabric cleaned first", "fl_clean"], ["coat", "Coating on, even", "fl_even"]],
  wheels: [["clean", "Wheels cleaned first", "wt_decon"], ["coat", "Coating on, even", "wt_even"], ["discs", "Brake discs wiped clear", "wt_discs"]],
  tyres: [["clean", "Tyres cleaned first", "wt_decon"], ["coat", "Coating on, even", "wt_even"]],
  trim: [["clean", "Trim cleaned first", "wt_decon"], ["coat", "Colour back, even", "wt_even"]],
  lights: [["clear", "Both lamps polished clear", "hl_clear"], ["seal", "Lamps sealed", "hl_sealed"], ["wipe", "Bumper and bonnet wiped", "hl_no_residue"]],
  underbody: [["clean", "Underbody washed and dry", "mc_prep"], ["coat", "Coating on, even", "mc_even"]],
};

/** The area of the car a film or coating covers. Our films are sold as the full car unless the name says less. */
export function fittedArea(s: { name: string; coverageLevel?: string | null }): FittedArea {
  if (s.coverageLevel === "full_front" || s.coverageLevel === "high_impact") return s.coverageLevel;
  if (/high[- ]impact/i.test(s.name)) return "high_impact";
  return /\b(full )?front\b/i.test(s.name) ? "full_front" : "full_body";
}
export const AREA_LABEL: Readonly<Record<FittedArea, string>> = { full_body: "Full car", full_front: "Full front", high_impact: "Front edges" };

function plan(s: CardService | undefined, title: string): { trade: WorkTrade; team: JobTeam; items: readonly Item[]; fits: WorkPart["fits"] } {
  if (!s) return { trade: "other", team: "studio", items: [["main", title]], fits: null };
  const name = s.name.toLowerCase(), area = fittedArea(s);
  // Window film is sold under several brand names; a service typed in the office has no menu family to say so.
  const windows = s.category === "tinting" || (s.category === "modifications" && /tint|window|crystalline|llumar|(3m|standard) film/.test(name));
  const known = serviceKind(s), kind: ServiceKind = known === "other" && windows ? "tint" : known;
  const studio = (trade: WorkTrade, items: readonly Item[], fits: WorkPart["fits"] = null) => ({ trade, team: "studio" as const, items, fits });
  switch (kind) {
    case "wash": return studio("wash", washSteps(name));
    case "inside": return studio("wash", insideSteps(name));
    case "full-detail": return studio("wash", [["foam", "Outside washed, wheels and jambs", "det_exterior"], ["inside", "Inside deep cleaned", "det_interior"], ["engine", "Engine bay and underbody, if booked", "det_engine_under"]]);
    case "sprayed-film": return studio("film", [["prep", "Washed and masked"], ["spray", "Sprayed, all coats", "pps_even"], ["unmask", "Masking off, edges clean"]], { kind: "pps", area });
    case "film": return studio("film", [PREP, ...PANELS[area]], { kind: "ppf", area });
    case "colour-film": case "wrap": return studio("film", [PREP, ...PANELS[area]]);
    case "tint": return studio("film", [["prep", "Glass cleaned, inside covered"], ["front", "Front windows"], ["back", "Rear windows"], ["rear", "Rear glass"]]);
    case "ceramic": return studio("coat", [["prep", "Washed and clay cleaned"], ["polish", "Paint polished", "cer_polished"], ["wipe", "Wiped down, no oil left"], ["coat", "Coating on every panel"]], { kind: "ceramic", area });
    case "ppc": return studio("coat", [["prep", "Washed and clay cleaned"], ["polish", "Paint polished", "cer_polished"], ["wipe", "Wiped down, no oil left"], ["coat", "PPC on every panel", "ppc_even"]], { kind: "ppc", area });
    case "film-coating": case "sealant": case "top-up": return studio("coat", [["prep", "Washed and ready", "mc_prep"], ["coat", "Coating on every panel", "mc_even"]]);
    case "repair": return { trade: "garage", team: "garage", items: garageSteps(name, title), fits: null };
    case "other": return s.category === "garage" || s.category === "inspection" ? { trade: "garage", team: "garage", items: garageSteps(name, title), fits: null } : studio("other", [["main", title]]);
    default: return studio("coat", COATS[kind] ?? [["main", title]]);
  }
}

const quoteItems = (lineId: string, lines: readonly QuoteDraftLine[]): WorkStep[] =>
  lines.map((l, i) => ({ id: `${lineId}:q${i}`, label: l.label, sub: l.kind === "part" ? "Part" : "Labour", amountPaise: l.amountPaise, ...(l.kind === "part" ? { part: true as const } : {}) }));

/** Every part on this car, in the order it is worked: the garage first, then clean, then film and coatings. */
export function workParts(job: CardJob, serviceOf: (id: string) => CardService | undefined, extras: readonly CardExtra[] = []): WorkPart[] {
  const booked = job.lines?.length ? job.lines : [{ serviceId: job.serviceId, name: serviceOf(job.serviceId)?.name ?? "Work" }];
  const rows = [
    ...booked.map((l, i) => ({ lineId: `booked-${i}`, serviceId: l.serviceId, title: l.name, quote: i === 0 ? job.workLines : undefined })),
    ...extras.filter(isAgreedWork).map((e) => ({ lineId: `extra-${e.id}`, serviceId: e.serviceId, title: e.serviceName, quote: e.lines })),
  ].filter((r) => serviceOf(r.serviceId)?.category !== "pickup");
  const parts = rows.map((r) => {
    const s = serviceOf(r.serviceId);
    const freeLook = job.checkOf && r.lineId === "booked-0";
    const quoted = r.quote?.length ? quoteItems(r.lineId, r.quote) : null;
    const p = freeLook ? { ...plan(s, r.title), items: CHECK, fits: null } : plan(s, r.title);
    // Typed part and labour lines are the garage's own; a studio job priced after a look keeps its studio list.
    const garage = p.team === "garage" || (!s && quoted !== null);
    const steps = garage && quoted ? quoted : p.items.map(([key, label, check]) => ({ id: `${r.lineId}:${key}`, label, ...(check ? { check } : {}) }));
    const part: WorkPart = { lineId: r.lineId, serviceId: r.serviceId, title: r.title, team: garage ? "garage" : p.team, trade: garage ? "garage" : p.trade, fits: p.fits, steps };
    return { part, order: s ?? ({ name: r.title, category: garage ? "garage" : "other", description: "" } as MapService) };
  });
  return inWorkOrder(parts.map((x, i) => ({ ...x.order, at: i }))).flatMap((o) => parts[o.at]?.part ?? []).sort((a, b) => Number(a.team === "studio") - Number(b.team === "studio"));
}

const isDone = (t: WorkTick | undefined) => t !== undefined && t.waiting === undefined;
export function partProgress(part: WorkPart, ticks: WorkTicks | undefined | null): { done: number; total: number; left: WorkStep[]; waiting: WorkStep[]; finished: boolean; last: WorkTick | null } {
  const t = ticks ?? {};
  const left = part.steps.filter((s) => !isDone(t[s.id]));
  const done = part.steps.length - left.length;
  const last = part.steps.flatMap((s) => { const tick = t[s.id]; return tick && isDone(tick) ? [tick] : []; }).sort((a, b) => b.at.localeCompare(a.at))[0] ?? null;
  return { done, total: part.steps.length, left, waiting: left.filter((s) => t[s.id]?.waiting !== undefined), finished: left.length === 0, last };
}
/** The part being worked now: the first one with something left. Null when everything is ticked. */
export const currentPart = (parts: readonly WorkPart[], ticks: WorkTicks | undefined | null): WorkPart | null => parts.find((p) => !partProgress(p, ticks).finished) ?? null;
/** Whose floor the car is on: the team of the part being worked, or of the last one when all is done. */
export const cardTeam = (parts: readonly WorkPart[], ticks: WorkTicks | undefined | null): JobTeam => (currentPart(parts, ticks) ?? parts.at(-1))?.team ?? "studio";

/** What the floor does next: a finished film or coating still to be named comes first, then the part being worked. */
export function workFocus(parts: readonly WorkPart[], ticks: WorkTicks | undefined | null, fitted: Record<string, unknown> | undefined | null): { part: WorkPart | null; last: boolean; unanswered: boolean } {
  const open = (p: WorkPart) => p.fits !== null && !fitted?.[p.lineId];
  const unnamed = parts.find((p) => open(p) && partProgress(p, ticks).finished);
  const part = unnamed ?? currentPart(parts, ticks);
  return { part, last: !parts.some((p) => p !== part && !partProgress(p, ticks).finished), unanswered: part !== null && open(part) };
}

/** Final checks that belong to this card and that these ticks answer. */
export function checksAnswered(parts: readonly WorkPart[], services: ReadonlyArray<{ name: string; category: string }>, stepIds: readonly string[]): string[] {
  const valid = new Set(finalChecksForServices([...services]).map((c) => c.id)), ids = new Set(stepIds);
  return [...new Set(parts.flatMap((p) => p.steps).flatMap((s) => (ids.has(s.id) && s.check && valid.has(s.check) ? [s.check] : [])))];
}

const TRADE_WORD: Record<WorkTrade, string> = { wash: "Wash", film: "Film", coat: "Coating", garage: "Work", other: "Work" };
const partWord = (p: WorkPart): string => (p.fits ? protectionLevel(p.fits.kind).name : TRADE_WORD[p.trade]);
export const partDone = (part: WorkPart): string => `${partWord(part)} done`;

export interface CardStep { label: string; state: "done" | "now" | "next" }
/** The thin line under the car: where this car is in its own kind of work. */
export function cardTrack(parts: readonly WorkPart[], ticks: WorkTicks | undefined | null, step: CarStep, quoted: boolean): CardStep[] {
  const at = (labels: readonly string[], now: number): CardStep[] => labels.map((label, i) => ({ label, state: i < now ? "done" : i === now ? "now" : "next" }));
  const ended = step === "give" || step === "done", waiting = isPricing(step) || ["come", "bay", "start"].includes(step);
  const mixed = parts.some((p) => p.team === "garage") && parts.some((p) => p.team === "studio");
  if (mixed) return at(["Garage", "Studio", "Ready"], ended ? 3 : ["final", "dry"].includes(step) ? 2 : cardTeam(parts, ticks) === "garage" ? 0 : 1);
  const only = parts.length === 1 ? parts[0] ?? null : null;
  if (parts.length > 1 && parts[0]?.team === "studio") {
    const words = [...new Set(parts.map(partWord))];
    const now = currentPart(parts, ticks), word = now ? partWord(now) : null;
    return at([...words, "Check"], ended ? words.length + 1 : step === "final" || step === "dry" ? words.length : waiting ? 0 : word ? words.indexOf(word) : words.length);
  }
  const trade = only?.trade ?? parts[0]?.trade ?? "other";
  if (trade === "garage") return quoted ? at(["Check car", "Price", "Work", "Test drive"], ended ? 4 : step === "final" ? 3 : isPricing(step) ? 1 : step === "come" ? 0 : 2) : at(["Car in", "Work", "Test drive"], ended ? 3 : step === "final" ? 2 : waiting ? 0 : 1);
  if (trade === "film" || trade === "coat") {
    const prep = only?.steps[0], ready = prep ? isDone(ticks?.[prep.id]) : true;
    return at(["Prepare", trade === "film" ? "Fit" : "Coat", "Dry outside", "Check"], ended ? 4 : step === "final" ? 3 : step === "dry" ? 2 : !waiting && ready ? 1 : 0);
  }
  if (trade === "wash") {
    const outside = (only?.steps ?? []).filter((s) => /:(foam|dry|wheels|air)$/.test(s.id));
    if (!outside.length) return at(["Inside", "Check"], ended ? 2 : step === "final" ? 1 : 0);
    return at(["Wash", "Inside", "Check"], ended ? 3 : step === "final" ? 2 : !waiting && outside.every((s) => isDone(ticks?.[s.id])) ? 1 : 0);
  }
  return at(["Prepare", "Work", "Check"], ended ? 3 : step === "final" ? 2 : waiting ? 0 : 1);
}
