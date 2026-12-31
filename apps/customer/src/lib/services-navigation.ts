import {
  SERVICE_HOMES,
  customerOfferingVisible,
  referencePlacement,
  uniqueServices,
  type Service,
  type ServiceHomeKey,
} from "@autodeck/core";
import { BRAND_ENQUIRIES, type BrandEnquiry } from "./brand-enquiries";
export type ServicesPath = {
  home?: ServiceHomeKey | undefined;
  family?: string | undefined;
  brand?: string | undefined;
  work?: string | undefined;
};
// Where a service or product sits on the menu is one shared rule for all apps (packages/core).
export { FAMILY_COPY, referencePlacement, servicePlacement } from "@autodeck/core";
export function currentServices(xs: Service[]): Service[] {
  return uniqueServices(xs)
    .filter((s) => s.active === true && customerOfferingVisible(s))
    .sort(
      (a, b) =>
        (a.displayOrder ?? 0) - (b.displayOrder ?? 0) ||
        a.name.localeCompare(b.name),
    );
}
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");
/** A reference is not another product when the same exact named/brand range is already published. Different tiers remain distinct. */
export function referenceChoices(
  xs: Service[],
  refs?: BrandEnquiry[],
): BrandEnquiry[] {
  // A supplied list is the exact reviewed publication, not the static fallback.
  return (refs??BRAND_ENQUIRIES).filter(
    (r) =>
      (refs!==undefined||customerOfferingVisible(r)) &&
      !(referencePlacement(r).home==='detailing'&&xs.some(s=>s.active===true&&s.brand===null&&s.customerMenu?.home==='detailing'&&s.customerMenu.family===referencePlacement(r).family)) &&
      !xs.some(
        (s) =>
          s.productKey === r.key ||
          (norm(s.brand ?? "") === norm(r.brand ?? "") &&
            norm(s.name) === norm(`${r.brand ?? ""} ${r.name}`)),
      ),
  );
}
export function routePath(
  params: Record<string, string | undefined>,
  xs: Service[],
): ServicesPath {
  const home = SERVICE_HOMES.find((h) => h.key === params.home)?.key;
  if (home)
    // Brand only narrows a family: a brand without a family would float over
    // every family card and imply offerings the brand may not have (e.g. a
    // ceramic-only brand over PPF/PPS), so it is dropped here.
    return {
      home,
      ...(params.family ? { family: params.family } : {}),
      ...(params.family && params.brand ? { brand: params.brand } : {}),
      ...(params.work ? { work: params.work } : {}),
    };
  const cat =
    params.cat ??
    (
      {
        wash: "wash",
        shine: "coatings",
        ceramic: "coatings",
        ppf: "ppf",
        tint: "mods",
        check: "garage",
      } as Record<string, string>
    )[params.need ?? ""];
  const keys = (params.p ?? "").split(",").filter(Boolean);
  const brand = params.brand ?? keys.find((k) => xs.some((s) => s.brand === k));
  const homeByCat: Record<string, ServiceHomeKey> = {
    wash: "washing",
    coatings: "paint",
    ppf: "paint",
    garage: "garage",
    mods: "modifications",
  };
  const type = keys[0];
  const detailFamily: Record<string, string> = {
    glass: "Glass",
    wheels: "Wheels & trim",
    leather: "Leather",
    fabric: "Fabric",
    trim: "Trim restoration",
    "maintenance-coating": "Maintenance",
    sealant: "Paint sealant",
    "ppf-coat": "Film aftercare",
  };
  if (cat === "coatings" && type && detailFamily[type])
    return {
      home: "detailing",
      family: detailFamily[type],
      ...(brand ? { brand } : {}),
    };
  if (cat && homeByCat[cat]) {
    const fam =
      cat === "ppf" ? "PPF" : cat === "coatings" ? "Ceramic" : undefined;
    return {
      home: homeByCat[cat],
      ...(fam ? { family: fam } : {}),
      ...(fam && brand ? { brand } : {}),
    };
  }
  return {};
}
export function pathParams(path: ServicesPath): Record<string, string> {
  return Object.fromEntries(
    Object.entries(path).filter(([, v]) => !!v),
  ) as Record<string, string>;
}
export function parentPath(path: ServicesPath): ServicesPath {
  if (path.brand) {
    const { brand, ...p } = path;
    return p;
  }
  if (path.work) {
    const { work, ...p } = path;
    return p;
  }
  if (path.family) return { home: path.home };
  return {};
}
