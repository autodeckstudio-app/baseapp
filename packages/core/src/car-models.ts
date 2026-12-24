import type { VehicleCategory } from "./types/index.js";
import { STAFF_SEGMENTS } from "./car-segments.js";

/**
 * Cars seen on Indian roads, by brand, with the size each one belongs to.
 * One list for every app and for the server, so a car's size is the same
 * everywhere and nobody has to pick it by hand. Sizes use the segment keys in
 * car-segments.ts. A car that is not here is still accepted; its size is asked.
 */
type SegmentKey = "hatchback" | "sedan" | "suv" | "compact-suv" | "van";
export interface CarMake { make: string; /** Other ways people write the brand. */ also?: string[]; /** Offered first when picking, most common on the road. */ top?: string[]; models: Partial<Record<SegmentKey, string[]>> }

export const CAR_MAKES: CarMake[] = [
  { make: "Maruti Suzuki", also: ["maruti", "suzuki", "nexa", "msil"], top: ["Swift", "Baleno", "Brezza", "Wagon R", "Ertiga", "Dzire", "Fronx", "Grand Vitara"], models: {
    hatchback: ["Swift", "Baleno", "Wagon R", "Alto", "Alto K10", "Alto 800", "Celerio", "Celerio X", "S-Presso", "Ignis", "Ritz", "A-Star", "Zen", "Zen Estilo", "800"],
    sedan: ["Dzire", "Swift Dzire", "Ciaz", "SX4", "Esteem"],
    "compact-suv": ["Brezza", "Vitara Brezza", "Fronx"],
    suv: ["Grand Vitara", "Victoris", "e Vitara", "Jimny", "S-Cross", "Gypsy"],
    van: ["Ertiga", "XL6", "Invicto", "Eeco", "Omni"],
  } },
  { make: "Hyundai", top: ["Creta", "Venue", "i20", "Exter", "Verna", "Grand i10 Nios", "Aura", "Alcazar"], models: {
    hatchback: ["i20", "i20 N Line", "Grand i10", "Grand i10 Nios", "i10", "Santro", "Santro Xing", "Eon", "Getz"],
    sedan: ["Verna", "Aura", "Xcent", "Accent", "Elantra", "Sonata"],
    "compact-suv": ["Venue", "Venue N Line", "Exter"],
    suv: ["Creta", "Creta N Line", "Creta Electric", "Alcazar", "Tucson", "Kona Electric", "Ioniq 5", "Santa Fe"],
  } },
  { make: "Tata", also: ["tata motors"], top: ["Nexon", "Punch", "Harrier", "Safari", "Tiago", "Altroz", "Curvv", "Tigor"], models: {
    hatchback: ["Tiago", "Tiago EV", "Altroz", "Bolt", "Indica", "Indica Vista", "Nano"],
    sedan: ["Tigor", "Tigor EV", "Zest", "Indigo", "Manza"],
    "compact-suv": ["Nexon", "Nexon EV", "Punch", "Punch EV"],
    suv: ["Harrier", "Harrier EV", "Safari", "Curvv", "Curvv EV", "Sierra", "Safari Storme", "Sumo"],
    van: ["Hexa", "Aria"],
  } },
  { make: "Mahindra", also: ["mahindra and mahindra", "m&m"], top: ["Scorpio N", "Thar", "XUV700", "XUV 3XO", "Thar Roxx", "Bolero", "Scorpio", "XUV300"], models: {
    hatchback: ["KUV100"],
    sedan: ["Verito"],
    "compact-suv": ["XUV 3XO", "XUV300", "XUV400", "Bolero Neo", "TUV300", "NuvoSport"],
    suv: ["Thar", "Thar Roxx", "Scorpio", "Scorpio N", "Scorpio Classic", "Bolero", "BE 6", "Alturas G4", "Rexton"],
    van: ["XUV700", "XUV 7XO", "XUV500", "XEV 9e", "XEV 9S", "Marazzo", "Xylo"],
  } },
  { make: "Kia", top: ["Seltos", "Sonet", "Carens"], models: {
    "compact-suv": ["Sonet", "Syros"],
    suv: ["Seltos", "EV6", "EV9"],
    van: ["Carens", "Carens Clavis", "Carnival"],
  } },
  { make: "Toyota", top: ["Innova Crysta", "Fortuner", "Innova Hycross", "Hyryder", "Glanza", "Taisor", "Urban Cruiser", "Corolla Altis"], models: {
    hatchback: ["Glanza", "Etios Liva"],
    sedan: ["Etios", "Yaris", "Corolla", "Corolla Altis", "Camry"],
    "compact-suv": ["Taisor", "Urban Cruiser Taisor", "Urban Cruiser"],
    suv: ["Fortuner", "Fortuner Legender", "Hyryder", "Urban Cruiser Hyryder", "Land Cruiser", "Prado", "Hilux"],
    van: ["Innova", "Innova Crysta", "Innova Hycross", "Rumion", "Vellfire", "Qualis"],
  } },
  { make: "Honda", top: ["City", "Amaze", "Elevate", "Jazz", "WR-V"], models: {
    hatchback: ["Jazz", "Brio"],
    sedan: ["City", "Amaze", "Civic", "Accord"],
    "compact-suv": ["WR-V"],
    suv: ["Elevate", "BR-V", "CR-V"],
    van: ["Mobilio"],
  } },
  { make: "Volkswagen", also: ["vw"], top: ["Virtus", "Taigun", "Polo", "Vento", "Tiguan"], models: {
    hatchback: ["Polo", "Polo GT", "Golf GTI"],
    sedan: ["Virtus", "Vento", "Ameo", "Jetta", "Passat"],
    suv: ["Taigun", "Tiguan", "Tiguan R-Line", "T-Roc"],
  } },
  { make: "Skoda", top: ["Slavia", "Kushaq", "Kylaq", "Octavia", "Rapid"], models: {
    hatchback: ["Fabia"],
    sedan: ["Slavia", "Rapid", "Octavia", "Superb", "Laura"],
    "compact-suv": ["Kylaq"],
    suv: ["Kushaq", "Kodiaq", "Karoq", "Yeti"],
  } },
  { make: "MG", also: ["mg motor", "morris garages"], top: ["Hector", "Windsor", "Astor", "Comet", "ZS EV"], models: {
    hatchback: ["Comet", "Comet EV"],
    suv: ["Hector", "Astor", "Gloster", "ZS EV", "Windsor", "Windsor EV"],
    van: ["Hector Plus", "M9"],
  } },
  { make: "Renault", top: ["Kwid", "Triber", "Kiger", "Duster"], models: {
    hatchback: ["Kwid", "Pulse"],
    sedan: ["Scala", "Fluence"],
    "compact-suv": ["Kiger"],
    suv: ["Duster", "Captur"],
    van: ["Triber", "Lodgy"],
  } },
  { make: "Nissan", top: ["Magnite", "Kicks", "Terrano"], models: {
    hatchback: ["Micra"],
    sedan: ["Sunny"],
    "compact-suv": ["Magnite"],
    suv: ["Kicks", "Terrano", "X-Trail"],
  } },
  { make: "Ford", models: {
    hatchback: ["Figo", "Freestyle"],
    sedan: ["Aspire", "Figo Aspire", "Fiesta", "Ikon"],
    "compact-suv": ["EcoSport"],
    suv: ["Endeavour"],
  } },
  { make: "Jeep", models: { suv: ["Compass", "Wrangler", "Grand Cherokee"], van: ["Meridian"] } },
  { make: "Citroen", also: ["citroën"], models: { hatchback: ["C3", "eC3"], suv: ["Basalt", "C3 Aircross", "Aircross", "C5 Aircross"] } },
  { make: "Chevrolet", also: ["chevy"], models: { hatchback: ["Beat", "Spark", "Sail Hatchback", "Aveo U-VA"], sedan: ["Sail", "Cruze", "Aveo", "Optra"], suv: ["Captiva", "Trailblazer"], van: ["Enjoy", "Tavera"] } },
  { make: "Fiat", models: { hatchback: ["Punto", "Grande Punto", "Palio"], sedan: ["Linea"], suv: ["Avventura"] } },
  { make: "BYD", models: { sedan: ["Seal"], suv: ["Atto 3", "Sealion 7"], van: ["eMax 7", "e6"] } },
  { make: "Isuzu", models: { suv: ["MU-X", "D-Max V-Cross", "V-Cross"] } },
  { make: "Mercedes-Benz", also: ["mercedes", "merc", "benz"], top: ["C-Class", "E-Class", "GLC", "GLA", "GLE", "A-Class", "S-Class"], models: { hatchback: ["A-Class Hatchback", "B-Class"], sedan: ["A-Class", "C-Class", "E-Class", "S-Class", "CLA", "EQS"], suv: ["GLA", "GLB", "GLC", "GLE", "GLS", "G-Class", "EQB", "EQE SUV"], van: ["V-Class"] } },
  { make: "BMW", top: ["3 Series", "5 Series", "X1", "X3", "X5", "7 Series"], models: { sedan: ["2 Series", "3 Series", "5 Series", "6 Series", "7 Series", "i4", "i5", "i7"], suv: ["X1", "X3", "X5", "X7", "iX1", "iX"] } },
  { make: "Audi", top: ["A4", "A6", "Q3", "Q5", "Q7"], models: { sedan: ["A3", "A4", "A6", "A8", "e-tron GT"], suv: ["Q3", "Q5", "Q7", "Q8", "Q8 e-tron"] } },
  { make: "Volvo", models: { sedan: ["S60", "S90"], suv: ["XC40", "XC60", "XC90", "EX30", "EX40"] } },
  { make: "Land Rover", also: ["range rover", "landrover"], models: { suv: ["Defender", "Discovery", "Discovery Sport", "Range Rover", "Range Rover Evoque", "Range Rover Velar", "Range Rover Sport"] } },
  { make: "Jaguar", models: { sedan: ["XE", "XF", "XJ"], suv: ["F-Pace", "I-Pace"] } },
  { make: "Mini", also: ["mini cooper"], models: { hatchback: ["Cooper", "Cooper S"], suv: ["Countryman"] } },
  { make: "Lexus", models: { sedan: ["ES"], suv: ["NX", "RX", "LX"], van: ["LM"] } },
  { make: "Porsche", models: { sedan: ["Panamera", "Taycan"], suv: ["Macan", "Cayenne"] } },
];

export interface CarModelMatch { make: string; model: string; size: VehicleCategory; sizeKey: SegmentKey; sizeLabel: string }

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const FLAT: Array<CarModelMatch & { makeId: string; modelId: string }> = CAR_MAKES.flatMap((m) =>
  (Object.entries(m.models) as Array<[SegmentKey, string[]]>).flatMap(([sizeKey, names]) => {
    const seg = STAFF_SEGMENTS.find((s) => s.key === sizeKey);
    if (!seg) return [];
    return names.map((model) => ({ make: m.make, model, size: seg.value, sizeKey, sizeLabel: seg.label, makeId: squash(m.make), modelId: squash(model) }));
  }));

/** The brand a person means by what they typed, or null. */
export function findCarMake(text: string): CarMake | null {
  const q = squash(text);
  if (!q) return null;
  return CAR_MAKES.find((m) => squash(m.make) === q || (m.also ?? []).some((a) => squash(a) === q)) ?? null;
}

/**
 * The listed car a brand and model point to, or null. A trim after the model
 * still counts ("Creta SX (O)" is a Creta): the longest listed model whose
 * words open the text wins, so "Thar Roxx AX7L" is a Thar Roxx, not a Thar.
 */
export function findCarModel(make: string, model: string): CarModelMatch | null {
  const brand = findCarMake(make);
  if (!brand) return null;
  let words = model.trim();
  // "Hyundai Creta" typed into the model box.
  for (const name of [brand.make, ...(brand.also ?? [])]) if (words.toLowerCase().startsWith(`${name.toLowerCase()} `)) { words = words.slice(name.length + 1); break; }
  const parts = words.split(/[\s/(),]+/).filter(Boolean).map(squash);
  const makeId = squash(brand.make);
  for (let n = parts.length; n > 0; n--) {
    const id = parts.slice(0, n).join("");
    const hit = FLAT.find((c) => c.makeId === makeId && c.modelId === id);
    if (hit) return { make: hit.make, model: hit.model, size: hit.size, sizeKey: hit.sizeKey, sizeLabel: hit.sizeLabel };
  }
  return null;
}

/** The size the list gives a car, or null when the car is not listed. */
export function listedCarSize(make: string, model: string): VehicleCategory | null {
  return findCarModel(make, model)?.size ?? null;
}

/** Size name for a saved car: the list knows Compact SUV from SUV, the stored size does not. */
export function carSizeLabel(car: { make?: string | null; model?: string | null; category?: unknown }): string | null {
  const hit = findCarModel(car.make ?? "", car.model ?? "");
  if (hit && (car.category === null || car.category === undefined || hit.size === car.category)) return hit.sizeLabel;
  const stored = car.category === "luxury" ? "suv" : car.category;
  return STAFF_SEGMENTS.find((s) => s.value === stored)?.label ?? null;
}

/** Brands to offer for what is typed so far; the common ones first when nothing is typed. */
export function suggestCarMakes(text: string, limit = 8): string[] {
  const q = squash(text);
  if (!q) return CAR_MAKES.slice(0, limit).map((m) => m.make);
  const starts = CAR_MAKES.filter((m) => [m.make, ...(m.also ?? [])].some((n) => squash(n).startsWith(q)));
  const holds = CAR_MAKES.filter((m) => !starts.includes(m) && squash(m.make).includes(q));
  return [...starts, ...holds].slice(0, limit).map((m) => m.make);
}

/** Models to offer inside a brand; an empty list when the brand is not known. */
export function suggestCarModels(make: string, text: string, limit = 12): string[] {
  const brand = findCarMake(make);
  if (!brand) return [];
  const makeId = squash(brand.make);
  const q = squash(text);
  const rank = (c: { model: string }) => { const i = (brand.top ?? []).indexOf(c.model); return i < 0 ? 99 : i; };
  const all = FLAT.filter((c) => c.makeId === makeId).sort((a, b) => rank(a) - rank(b));
  if (!q) return all.slice(0, limit).map((c) => c.model);
  return [...all.filter((c) => c.modelId.startsWith(q)), ...all.filter((c) => !c.modelId.startsWith(q) && c.modelId.includes(q))].slice(0, limit).map((c) => c.model);
}

/** Colours offered when adding a car. Any other colour can still be typed. */
export const CAR_COLOURS: Array<{ name: string; hex: string }> = [
  { name: "White", hex: "#F4F5F6" }, { name: "Silver", hex: "#B9BEC5" }, { name: "Grey", hex: "#6B7078" }, { name: "Black", hex: "#17181B" },
  { name: "Red", hex: "#A5161C" }, { name: "Blue", hex: "#1D3F8C" }, { name: "Brown", hex: "#5B3A29" }, { name: "Green", hex: "#2E4B3A" },
];
