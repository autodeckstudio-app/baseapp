// Final checks before handover. One list per catalogue service, derived from the service's category and name,
// so studio, admin and customer always show the same checks. Ticks are saved on the job (ServiceJob.finalChecks).

import { isPpc } from "./service-homes.js";

export interface FinalCheck {
  id: string;
  label: string;
}

/** One saved tick. Staff identity stays server side: customers only see that it is ticked and when. */
export interface FinalCheckTick {
  at: string;
  by: string;
  byName: string;
}

export type FinalCheckTicks = Record<string, FinalCheckTick>;

export interface FinalCheckServiceRef {
  name: string;
  category: string;
  standaloneExteriorWash?: boolean;
}

/** Checks on every job, whatever the service. */
export const ALWAYS_FINAL_CHECKS: readonly FinalCheck[] = [
  { id: "after_photos", label: "After photos are taken" },
  { id: "things_back", label: "Customer's things are back in the car" },
];

const c = (id: string, label: string): FinalCheck => ({ id, label });

const REGULAR_WASH = [c("wash_exterior", "Exterior washed and foam rinsed"), c("wash_dried", "Dried with microfibre"), c("wash_mats_glass", "Mats and interior glass cleaned")];
const DASH_DOORS = c("prem_dash_doors", "Dashboard and doors polished");
const PREMIUM_EXTRA = [c("prem_air_dried", "Air dried (no water in gaps)"), c("prem_tyre_dressing", "Tyre dressing applied"), c("prem_wheels_jambs", "Wheels, tyres and door jambs cleaned"), DASH_DOORS];
const INTERIOR = [c("int_vacuum", "Seats, mats and carpets vacuumed"), c("int_steam", "Steam cleaned where included"), c("int_conditioned", "Seats and trim conditioned"), c("int_no_wet_odour", "No wet patches, no odour"), c("int_no_tools", "No tools left inside")];
const DETAIL = [c("det_interior", "Interior deep clean checks done"), c("det_exterior", "Exterior detail wash checks done"), c("det_engine_under", "Engine bay and underbody cleaned where included"), c("det_no_wet_residue", "No wet patches, no product left on trim")];
const WAX_SEAL = [c("wax_wash", "Wash checks done"), c("wax_even", "Wax or sealant even, no streaks or residue"), c("wax_glass_trim", "Glass and trim wiped clean of product")];
const HEADLIGHT = [c("hl_clear", "Both lamps clear, no haze"), c("hl_sealed", "Sealed or coated after buffing"), c("hl_no_residue", "No polish residue on bumper or bonnet")];
const FABRIC_LEATHER = [c("fl_clean", "Surface cleaned before coating"), c("fl_even", "Coating even, no streaks or patches"), c("prod_written", "Products used written down"), c("fl_cure_told", "Dry or cure time and care instruction told to customer")];
const GLASS = [c("gl_clean", "All glass cleaned before coating"), c("gl_even", "Even, no smears at any angle"), c("gl_wipers", "Wipers and edges clear of product"), c("prod_written", "Products used written down")];
const WHEEL_TRIM = [c("wt_decon", "Cleaned and decontaminated first"), c("wt_even", "Even coat, no high spots"), c("wt_discs", "Brake discs and paint clear of product"), c("prod_written", "Products used written down")];
const MAINTENANCE = [c("mc_prep", "Surface prepared"), c("mc_even", "Even coat, no high spots"), c("prod_written", "Products used written down"), c("mc_care", "Care instruction given")];
const CERAMIC = [c("cer_polished", "Paint decontaminated and polished as booked"), c("cer_light", "Checked under light, no high spots or smears"), c("cer_cure_told", "Cure time and first-wash rule explained to customer"), c("cer_recorded", "Brand, tier, batch and warranty recorded")];
const PPC = [c("cer_polished", "Paint decontaminated and polished as booked"), c("ppc_even", "One even layer, no runs, dust or thin edges"), c("cer_cure_told", "Cure time and first-wash rule explained to customer"), c("ppc_recorded", "Product, batch, who applied it and warranty recorded")];
const PPF = [c("ppf_covered", "Every panel in the booked coverage is covered"), c("ppf_no_defects", "No bubbles, dust or lifted edges"), c("ppf_edges", "Edges tucked and sealed"), c("ppf_recorded", "Film brand, batch and warranty recorded"), c("aftercare_told", "Aftercare told to customer")];
const PPS = [c("pps_even", "Even coat, no runs or dust nibs"), c("pps_cure", "Cure instruction given"), c("pps_recorded", "Product and batch recorded")];
const OIL = [c("oil_level", "Oil level correct"), c("oil_leak", "No leak at filter or sump"), c("oil_light", "Service light reset"), c("oil_disposed", "Old oil and filter disposed of")];
const AC = [c("ac_temp", "Cooling temperature reading noted"), c("ac_leak", "Leak test done"), c("ac_cabin", "Cabin filter checked")];
const BATTERY = [c("bat_voltage", "Battery voltage reading recorded"), c("bat_terminals", "Terminals clean and tight"), c("bat_charging", "Charging system tested")];
const BRAKE = [c("brk_readings", "Pad or shoe and disc or drum readings recorded"), c("brk_fluid", "Fluid level and colour checked"), c("brk_drive", "Test drive done, brakes feel right")];
const WHEEL_CARE = [c("wc_printout", "Before and after alignment printout"), c("wc_torque", "Wheel nuts torqued"), c("wc_pressure", "Tyre pressures set")];
const SCAN = [c("scan_saved", "Codes read and saved"), c("scan_shared", "Report shared with customer")];
const MULTIPOINT = [c("mp_findings", "Findings written down with photos"), c("mp_areas", "Tyres, brakes, fluids, underbody covered"), c("mp_report", "Report ready for customer")];
const REPAIR = [c("rep_quote", "Work matches the approved quote"), c("rep_parts", "Old parts shown or offered back"), c("rep_drive", "Test drive done"), c("rep_lights", "No new warning lights")];
const TINT = [c("tint_film", "Film even, no bubbles or lifting edges"), c("tint_windows", "All windows run freely"), c("tint_shade", "Shade noted on the job"), c("tint_cure", "Curing instruction given (do not roll windows down)")];
const WRAP = [c("wrap_seams", "Seams and edges sealed"), c("wrap_lifting", "No lifting at handles, doors and corners"), c("wrap_bubbles", "No bubbles or creases"), c("aftercare_told", "Aftercare told to customer")];
const ACCESSORY = [c("acc_fitted", "Fitted and secure"), c("acc_works", "Works as expected"), c("acc_wiring", "Wiring tidy, nothing loose")];
const GENERIC_WASH = [c("gen_clean", "Car is washed and dried"), c("gen_inside", "Inside is clean, no tools left")];

function has(name: string, ...words: string[]): boolean {
  return words.some((w) => name.includes(w));
}

/** Service-specific checks, before the always-on ones. */
function serviceChecks(service: FinalCheckServiceRef): FinalCheck[] {
  const name = service.name.toLowerCase();
  switch (service.category) {
    case "washing": {
      if (has(name, "headlight")) return HEADLIGHT;
      if (has(name, "inside and out", "inside & out", "detail spa", "detail")) return DETAIL;
      if (has(name, "interior")) return INTERIOR;
      // Wash & Wax and Wash & Seal include the dashboard polish (owner, 24 Dec 2026).
      if (has(name, "wax", "seal")) return has(name, "wash") ? [...WAX_SEAL, DASH_DOORS] : WAX_SEAL;
      if (has(name, "vacuum")) return [c("gen_inside", "Inside is clean, no tools left"), DASH_DOORS];
      if (has(name, "premium")) return [...REGULAR_WASH, ...PREMIUM_EXTRA];
      if (has(name, "wash")) return REGULAR_WASH;
      return GENERIC_WASH;
    }
    case "coating": {
      if (has(name, "glass")) return GLASS;
      if (has(name, "wheel", "trim", "tyre", "tire", "rubber")) return WHEEL_TRIM;
      if (has(name, "fabric", "leather", "upholstery")) return FABRIC_LEATHER;
      if (has(name, "teflon", "maintenance")) return MAINTENANCE;
      return MAINTENANCE;
    }
    case "ceramic":
      return isPpc(service.name) ? PPC : CERAMIC;
    case "ppf":
      return has(name, "spray", "pps") ? PPS : PPF;
    case "garage": {
      if (has(name, "oil")) return OIL;
      if (/\bac\b|a\/c|air con/.test(name)) return AC;
      if (has(name, "battery")) return BATTERY;
      if (has(name, "brake")) return BRAKE;
      if (has(name, "alignment", "balanc", "wheel")) return WHEEL_CARE;
      if (has(name, "scan", "fault", "diagnos")) return SCAN;
      if (has(name, "inspect", "multi-point", "multipoint", "health")) return MULTIPOINT;
      return REPAIR;
    }
    case "inspection":
      return MULTIPOINT;
    case "tinting":
      return TINT;
    case "modifications": {
      if (has(name, "wrap", "vinyl", "colour", "color")) return WRAP;
      if (has(name, "tint", "film", "crystalline")) return TINT;
      return ACCESSORY;
    }
    case "pickup":
      return [];
    default:
      return [];
  }
}

/** Final checks for one service. Pickup and drop has none: its handover form covers it. */
export function finalChecksFor(service: FinalCheckServiceRef): FinalCheck[] {
  if (service.category === "pickup") return [];
  return dedupe([...serviceChecks(service), ...ALWAYS_FINAL_CHECKS]);
}

/** Checks for a visit with several services: each service's own checks once, the always-on checks last. */
export function finalChecksForServices(services: FinalCheckServiceRef[]): FinalCheck[] {
  const out: FinalCheck[] = [];
  for (const s of services) {
    if (s.category === "pickup") continue;
    out.push(...serviceChecks(s));
  }
  if (out.length === 0 && services.every((s) => s.category === "pickup")) return [];
  return dedupe([...out, ...ALWAYS_FINAL_CHECKS]);
}

function dedupe(list: FinalCheck[]): FinalCheck[] {
  const seen = new Set<string>();
  return list.filter((x) => (seen.has(x.id) ? false : (seen.add(x.id), true)));
}

export function finalChecksProgress(list: FinalCheck[], ticks: FinalCheckTicks | undefined | null): { done: number; total: number; missing: FinalCheck[] } {
  const t = ticks ?? {};
  const missing = list.filter((x) => !t[x.id]);
  return { done: list.length - missing.length, total: list.length, missing };
}

/** Customer-safe ticks: when only, never who. Same shape as FinalCheckTicks with the staff identity blanked. */
export function customerFinalChecks(ticks: FinalCheckTicks | undefined | null): FinalCheckTicks {
  const out: FinalCheckTicks = {};
  for (const [id, t] of Object.entries(ticks ?? {})) out[id] = { at: t.at, by: "", byName: "" };
  return out;
}
