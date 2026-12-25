// What a service already does, so the same work is never added or charged twice in one visit (owner, 24 Dec 2026:
// "ceramic coating has washing included ... adding washing along with ceramic makes no sense").
// Coatings, films and wraps go on a washed, bare surface: that wash is part of the work, and a wax or sealant put on
// the same day is taken off again. The other lines are what each service's own description says it includes.
// Admin can mark more services with "Already includes Exterior Wash" and "Standalone Exterior Wash service".
import { serviceKind, servicePlace } from "./service-map.js";
import type { Service } from "./types/service.js";

/** `finish` is wax, `seal` the spray sealant: neither does the other's job. */
type Work = "wash" | "finish" | "seal" | "gloss" | "interior" | "dash" | "sealant" | "maintenance" | "oil";
export type IncludingService = Pick<Service, "name" | "category" | "customerMenu" | "description"> &
  Partial<Pick<Service, "includesExteriorWash" | "standaloneExteriorWash">> & { id?: string };

const DOES: Readonly<Record<string, readonly Work[]>> = {
  "svc-wash-regular": ["wash"],
  "svc-wash-premium": ["wash", "finish", "dash"], // Wash & Wax: wax, vacuum and dashboard polish (owner, 24 Dec 2026)
  "menu-wash-exterior": ["wash", "seal", "dash"], // Wash & Seal: sealant, vacuum and dashboard polish (owner, 24 Dec 2026)
  "menu-wash-interior": ["wash", "interior", "dash"], // Interior Deep Clean: "Exterior wash" is on its list
  "svc-wash-detail-spa": ["wash", "finish", "seal", "gloss", "interior", "dash"], // Inside & Out Detail
  svc_a68025c3e10bfbe17ef6560ded766f18: ["dash"], // Vacuum & Polish
  "svc-coating-teflon": ["sealant"], // Paint Sealant
  "svc-coating-maintenance": ["maintenance"], // for a coating already on the car
  svc_fa321972f8859a1af6f78d90af458f87: ["wash", "oil"], // Oil & Filter Service: "wash + vacuum"
};
const FULL_DETAIL = "svc-wash-detail-spa";

const isCoating = (s: IncludingService) => ["ceramic", "ppc"].includes(serviceKind(s));
const isFilm = (s: IncludingService) => servicePlace(s) === "skin";
const overPaint = (s: IncludingService) => isCoating(s) || isFilm(s);

const own = (s: IncludingService): readonly Work[] =>
  DOES[s.id ?? ""] ?? (s.standaloneExteriorWash === true ? ["wash"] : []);
const covers = (s: IncludingService): ReadonlySet<Work> =>
  new Set<Work>([
    ...own(s),
    ...(overPaint(s) ? (["wash", "finish", "seal", "sealant"] as const) : []),
    ...(isCoating(s) ? (["maintenance"] as const) : []),
    ...(s.includesExteriorWash === true ? (["wash"] as const) : []),
  ]);

/** One service whose own list covers all the work of these, when it costs about the same or less than they do together
 *  (Interior Deep Clean with Wash & Seal is the Inside & Out Detail). Never one that costs less than a part of it: that
 *  would do less. `reach` is how far above their sum it may cost. Null when there is none. */
export function oneServiceForAll<S extends IncludingService & Pick<Service, "basePrice">>(services: readonly S[], menu: readonly S[], reach = 1.1): S | null {
  const parts = services.filter((s) => own(s).length > 0);
  if (parts.length < 2) return null;
  const work = new Set(parts.flatMap(own));
  const sum = parts.reduce((t, s) => t + s.basePrice, 0), most = Math.max(...parts.map((s) => s.basePrice));
  return menu
    .filter((m) => m.basePrice > 0 && m.basePrice >= most && m.basePrice <= sum * reach && !parts.some((p) => p.id === m.id) && [...work].every((w) => own(m).includes(w)))
    .sort((a, b) => a.basePrice - b.basePrice)[0] ?? null;
}

export interface IncludedWork<S extends IncludingService> {
  /** The service that already does the work. */
  big: S;
  /** The one that is not needed next to it. */
  small: S;
  /** One plain sentence for the customer, staff and the office. */
  text: string;
}

/** The first service in this visit whose work another one already does, or null. */
export function includedWork<S extends IncludingService>(services: readonly S[]): IncludedWork<S> | null {
  for (const big of services) for (const small of services) {
    if (big === small || (big.id !== undefined && big.id === small.id)) continue;
    if (overPaint(big) && small.id === FULL_DETAIL)
      return { big, small, text: `${big.name} already includes the outside wash and finish. For the inside, choose Interior Deep Clean instead of ${small.name}.` };
    const work = own(small);
    const has = covers(big);
    // Under film or a coating the wash, wax or sealant is wasted; only the dashboard polish is left, and that has its own service.
    if (overPaint(big) && work.includes("wash") && work.includes("dash") && work.every((w) => w === "dash" || has.has(w)))
      return { big, small, text: `${big.name} already includes a wash. For the inside, choose Vacuum & Polish instead of ${small.name}.` };
    if (!work.length || !work.every((w) => has.has(w))) continue;
    // Two washes that do the same as each other are alternatives, not one inside the other.
    if (!overPaint(big) && big.includesExteriorWash !== true && own(big).length === work.length) continue;
    const text = work.includes("wash")
      ? `${big.name} already includes a wash. ${small.name} is not needed.`
      : work.includes("sealant") || work.includes("maintenance")
        ? `${big.name} already protects the paint. ${small.name} is not needed.`
        : `${big.name} already includes ${small.name}.`;
    return { big, small, text };
  }
  return null;
}
