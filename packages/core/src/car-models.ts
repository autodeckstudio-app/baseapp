import type { VehicleCategory } from "./types/index.js";
import { STAFF_SEGMENTS } from "./car-segments.js";
import { knownColour } from "./car-colours.js";
import { addedCars, squashCar as squash } from "./car-additions.js";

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
    hatchback: ["i20", "i20 N Line", "Grand i10", "Grand i10 Nios", "i10", "Santro", "Santro Xing", "Eon", "Getz", "i20 Active", "Elite i20"],
    sedan: ["Verna", "Aura", "Xcent", "Accent", "Elantra", "Sonata", "Accent Viva", "Sonata Embera", "Sonata Transform", "Verna Fluidic", "Verna Transform"],
    "compact-suv": ["Venue", "Venue N Line", "Exter", "Bayon"],
    suv: ["Creta", "Creta N Line", "Creta Electric", "Alcazar", "Tucson", "Kona Electric", "Ioniq 5", "Santa Fe"],
  } },
  { make: "Tata", also: ["tata motors"], top: ["Nexon", "Punch", "Harrier", "Safari", "Tiago", "Altroz", "Curvv", "Tigor"], models: {
    hatchback: ["Tiago", "Tiago EV", "Altroz", "Bolt", "Indica", "Indica Vista", "Nano", "Tiago NRG", "Indica V2", "Indica eV2"],
    sedan: ["Tigor", "Tigor EV", "Zest", "Indigo", "Manza", "Indigo CS", "Indigo eCS", "Indigo XL", "Indigo Marina"],
    "compact-suv": ["Nexon", "Nexon EV", "Punch", "Punch EV"],
    suv: ["Harrier", "Harrier EV", "Safari", "Curvv", "Curvv EV", "Sierra", "Safari Storme", "Sumo", "Sierra EV", "Safari EV", "Sumo Gold", "Sumo Grande", "Sumo Victa", "Xenon"],
    van: ["Hexa", "Aria", "Venture"],
  } },
  { make: "Mahindra", also: ["mahindra and mahindra", "m&m"], top: ["Scorpio N", "Thar", "XUV700", "XUV 3XO", "Thar Roxx", "Bolero", "Scorpio", "XUV300"], models: {
    hatchback: ["KUV100", "e2o", "e2o Plus", "Reva"],
    sedan: ["Verito", "Logan"],
    "compact-suv": ["XUV 3XO", "XUV300", "XUV400", "Bolero Neo", "TUV300", "NuvoSport", "XUV 3XO EV", "TUV300 Plus", "Bolero Neo Plus", "Quanto"],
    suv: ["Thar", "Thar Roxx", "Scorpio", "Scorpio N", "Scorpio Classic", "Bolero", "BE 6", "Alturas G4", "Rexton", "Bolero Camper", "Bolero Pickup", "Scorpio Getaway"],
    van: ["XUV700", "XUV 7XO", "XUV500", "XEV 9e", "XEV 9S", "Marazzo", "Xylo"],
  } },
  { make: "Kia", top: ["Seltos", "Sonet", "Carens"], models: {
    "compact-suv": ["Sonet", "Syros", "Syros EV"],
    suv: ["Seltos", "EV6", "EV9", "Sorento"],
    van: ["Carens", "Carens Clavis", "Carnival", "Carens Clavis EV"],
  } },
  { make: "Toyota", top: ["Innova Crysta", "Fortuner", "Innova Hycross", "Hyryder", "Glanza", "Taisor", "Urban Cruiser", "Corolla Altis"], models: {
    hatchback: ["Glanza", "Etios Liva", "Etios Cross"],
    sedan: ["Etios", "Yaris", "Corolla", "Corolla Altis", "Camry"],
    "compact-suv": ["Taisor", "Urban Cruiser Taisor", "Urban Cruiser"],
    suv: ["Fortuner", "Fortuner Legender", "Hyryder", "Urban Cruiser Hyryder", "Land Cruiser", "Prado", "Hilux", "Urban Cruiser Ebella", "Land Cruiser Prado"],
    van: ["Innova", "Innova Crysta", "Innova Hycross", "Rumion", "Vellfire", "Qualis", "Alphard"],
  } },
  { make: "Honda", top: ["City", "Amaze", "Elevate", "Jazz", "WR-V"], models: {
    hatchback: ["Jazz", "Brio"],
    sedan: ["City", "Amaze", "Civic", "Accord", "Accord Hybrid"],
    "compact-suv": ["WR-V"],
    suv: ["Elevate", "BR-V", "CR-V", "ZR-V", "Alpha"],
    van: ["Mobilio"],
  } },
  { make: "Volkswagen", also: ["vw"], top: ["Virtus", "Taigun", "Polo", "Vento", "Tiguan"], models: {
    hatchback: ["Polo", "Polo GT", "Golf GTI", "Cross Polo", "Beetle"],
    sedan: ["Virtus", "Vento", "Ameo", "Jetta", "Passat"],
    suv: ["Taigun", "Tiguan", "Tiguan R-Line", "T-Roc"],
  } },
  { make: "Skoda", top: ["Slavia", "Kushaq", "Kylaq", "Octavia", "Rapid"], models: {
    hatchback: ["Fabia", "Fabia Scout"],
    sedan: ["Slavia", "Rapid", "Octavia", "Superb", "Laura"],
    "compact-suv": ["Kylaq"],
    suv: ["Kushaq", "Kodiaq", "Karoq", "Yeti"],
  } },
  { make: "MG", also: ["mg motor", "morris garages"], top: ["Hector", "Windsor", "Astor", "Comet", "ZS EV"], models: {
    hatchback: ["Comet", "Comet EV"],
    suv: ["Hector", "Astor", "Gloster", "ZS EV", "Windsor", "Windsor EV", "Hector Tomahawk", "Majestor"],
    van: ["Hector Plus", "M9"],
  } },
  { make: "Renault", top: ["Kwid", "Triber", "Kiger", "Duster"], models: {
    hatchback: ["Kwid", "Pulse"],
    sedan: ["Scala", "Fluence"],
    "compact-suv": ["Kiger"],
    suv: ["Duster", "Captur", "Koleos", "Duster Strong Hybrid"],
    van: ["Triber", "Lodgy"],
  } },
  { make: "Nissan", top: ["Magnite", "Kicks", "Terrano"], models: { van: ["Gravite", "Evalia"],
    hatchback: ["Micra", "Micra Active"],
    sedan: ["Sunny", "Teana", "GT-R"],
    "compact-suv": ["Magnite"],
    suv: ["Kicks", "Terrano", "X-Trail", "Kuro"],
  } },
  { make: "Ford", models: {
    hatchback: ["Figo", "Freestyle"],
    sedan: ["Aspire", "Figo Aspire", "Fiesta", "Ikon", "Fiesta Classic", "Mondeo", "Escort", "Fusion", "Mustang"],
    "compact-suv": ["EcoSport"],
    suv: ["Endeavour"],
  } },
  { make: "Jeep", models: { suv: ["Compass", "Wrangler", "Grand Cherokee"], van: ["Meridian"] } },
  { make: "Citroen", also: ["citroën"], models: { hatchback: ["C3", "eC3"], suv: ["Basalt", "C3 Aircross", "Aircross", "C5 Aircross"] } },
  { make: "Chevrolet", also: ["chevy"], models: { hatchback: ["Beat", "Spark", "Sail Hatchback", "Aveo U-VA"], sedan: ["Sail", "Cruze", "Aveo", "Optra", "Optra Magnum"], suv: ["Captiva", "Trailblazer"], van: ["Enjoy", "Tavera"] } },
  { make: "Fiat", models: { van: ["Adventure"], hatchback: ["Punto", "Grande Punto", "Palio", "Punto Evo", "Abarth Punto", "Uno", "Palio Stile"], sedan: ["Linea", "Linea Classic", "Petra"], suv: ["Avventura", "Urban Cross"] } },
  { make: "BYD", models: { sedan: ["Seal"], suv: ["Atto 3", "Sealion 7"], van: ["eMax 7", "e6"] } },
  { make: "Isuzu", models: { suv: ["MU-X", "D-Max V-Cross", "V-Cross", "D-Max", "MU-7"] } },
  { make: "Mercedes-Benz", also: ["mercedes", "merc", "benz"], top: ["C-Class", "E-Class", "GLC", "GLA", "GLE", "A-Class", "S-Class"], models: { hatchback: ["A-Class Hatchback", "B-Class"], sedan: ["A-Class", "C-Class", "E-Class", "S-Class", "CLA", "EQS", "CLS", "AMG GT", "SL", "SLK"], suv: ["GLA", "GLB", "GLC", "GLE", "GLS", "G-Class", "EQB", "EQE SUV", "GL-Class", "M-Class", "EQC", "G 63 AMG"], van: ["V-Class", "R-Class"] } },
  { make: "BMW", top: ["3 Series", "5 Series", "X1", "X3", "X5", "7 Series"], models: { hatchback: ["1 Series"], sedan: ["2 Series", "3 Series", "5 Series", "6 Series", "7 Series", "i4", "i5", "i7", "3 Series GT", "6 Series GT", "M3", "M5", "Z4"], suv: ["X1", "X3", "X5", "X7", "iX1", "iX", "X4", "X6"] } },
  { make: "Audi", top: ["A4", "A6", "Q3", "Q5", "Q7"], models: { sedan: ["A3", "A4", "A6", "A8", "e-tron GT", "A5", "A7", "A8 L", "S4", "RS3", "RS5", "RS7", "R8", "TT"], suv: ["Q3", "Q5", "Q7", "Q8", "Q8 e-tron", "Q2", "e-tron"] } },
  { make: "Volvo", models: { hatchback: ["V40", "V40 Cross Country"], sedan: ["S60", "S90", "S40", "S80", "S60 Cross Country", "V60", "V90"], suv: ["XC40", "XC60", "XC90", "EX30", "EX40"] } },
  { make: "Land Rover", also: ["range rover", "landrover"], models: { suv: ["Defender", "Discovery", "Discovery Sport", "Range Rover", "Range Rover Evoque", "Range Rover Velar", "Range Rover Sport"] } },
  { make: "Jaguar", models: { sedan: ["XE", "XF", "XJ", "F-Type", "XJR"], suv: ["F-Pace", "I-Pace"] } },
  { make: "Mini", also: ["mini cooper"], models: { hatchback: ["Cooper", "Cooper S", "Clubman", "Cooper SE"], suv: ["Countryman"] } },
  { make: "Lexus", models: { sedan: ["ES", "LS", "LC"], suv: ["NX", "RX", "LX"], van: ["LM"] } },
  { make: "Porsche", models: { sedan: ["Panamera", "Taycan", "911", "Boxster", "Cayman"], suv: ["Macan", "Cayenne"] } },
  { make: "Force", also: ["force motors"], models: { suv: ["Gurkha"], van: ["Force One"] } },
  { make: "Datsun", models: { hatchback: ["Go", "Redi-Go"], van: ["Go Plus"] } },
  { make: "Mitsubishi", models: { sedan: ["Lancer", "Cedia"], suv: ["Pajero", "Pajero Sport", "Outlander", "Montero"] } },
  { make: "Ssangyong", models: { suv: ["Rexton"] } },
  { make: "Opel", models: { hatchback: ["Corsa"], sedan: ["Astra"] } },
  { make: "Daewoo", models: { hatchback: ["Matiz"], sedan: ["Cielo", "Nexia"] } },
  { make: "Bentley", models: { sedan: ["Continental", "Flying Spur", "Mulsanne"], suv: ["Bentayga"] } },
  { make: "Maserati", models: { sedan: ["Ghibli", "Quattroporte", "GranTurismo", "GranCabrio"], suv: ["Levante"] } },
  { make: "Lamborghini", models: { sedan: ["Huracan", "Aventador", "Gallardo"], suv: ["Urus"] } },
  { make: "Ferrari", models: { sedan: ["488", "458", "California", "F12"] } },
];

export interface CarModelMatch { make: string; model: string; size: VehicleCategory; sizeKey: SegmentKey; sizeLabel: string }

const FLAT: Array<CarModelMatch & { makeId: string; modelId: string }> = CAR_MAKES.flatMap((m) =>
  (Object.entries(m.models) as Array<[SegmentKey, string[]]>).flatMap(([sizeKey, names]) => {
    const seg = STAFF_SEGMENTS.find((s) => s.key === sizeKey);
    if (!seg) return [];
    return names.map((model) => ({ make: m.make, model, size: seg.value, sizeKey, sizeLabel: seg.label, makeId: squash(m.make), modelId: squash(model) }));
  }));

/** The built-in cars, then the ones the office added. */
function allCars(): typeof FLAT {
  const added = addedCars().flatMap((a) => {
    const seg = STAFF_SEGMENTS.find((s) => s.key === a.sizeKey), makeId = squash(a.make), modelId = squash(a.model);
    if (!seg || FLAT.some((c) => c.makeId === makeId && c.modelId === modelId)) return [];
    return [{ make: a.make, model: a.model, size: seg.value, sizeKey: a.sizeKey as SegmentKey, sizeLabel: seg.label, makeId, modelId }];
  });
  return added.length ? [...FLAT, ...added] : FLAT;
}
const spelt = (m: CarMake, q: string) => squash(m.make) === q || (m.also ?? []).some((a) => squash(a) === q);
function allMakes(): CarMake[] {
  const fresh = new Map<string, CarMake>();
  for (const a of addedCars()) { const id = squash(a.make); if (!CAR_MAKES.some((m) => spelt(m, id))) fresh.set(id, { make: a.make, models: {} }); }
  return fresh.size ? [...CAR_MAKES, ...fresh.values()] : CAR_MAKES;
}

/** The brand a person means by what they typed, or null. A spelling the office put right once is known from then on. */
export function findCarMake(text: string): CarMake | null {
  const q = squash(text);
  if (!q) return null;
  const makes = allMakes(), hit = makes.find((m) => spelt(m, q));
  if (hit) return hit;
  const fixed = addedCars().find((a) => squash(a.typedMake) === q);
  return fixed ? makes.find((m) => spelt(m, squash(fixed.make))) ?? null : null;
}

/**
 * The listed car a brand and model point to, or null. A trim after the model
 * still counts ("Creta SX (O)" is a Creta): the longest listed model whose
 * words open the text wins, so "Thar Roxx AX7L" is a Thar Roxx, not a Thar.
 */
export function findCarModel(make: string, model: string): CarModelMatch | null {
  const fixed = addedCars().find((a) => squash(a.typedMake) === squash(make) && squash(a.typedModel) === squash(model));
  if (fixed && (squash(fixed.make) !== squash(make) || squash(fixed.model) !== squash(model))) return findCarModel(fixed.make, fixed.model);
  const brand = findCarMake(make);
  if (!brand) return null;
  let words = model.trim();
  // "Hyundai Creta" typed into the model box.
  for (const name of [brand.make, ...(brand.also ?? [])]) if (words.toLowerCase().startsWith(`${name.toLowerCase()} `)) { words = words.slice(name.length + 1); break; }
  const parts = words.split(/[\s/(),]+/).filter(Boolean).map(squash);
  const makeId = squash(brand.make), cars = allCars();
  for (let n = parts.length; n > 0; n--) {
    const id = parts.slice(0, n).join("");
    const hit = cars.find((c) => c.makeId === makeId && c.modelId === id);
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
  const q = squash(text), makes = allMakes();
  if (!q) return makes.slice(0, limit).map((m) => m.make);
  const starts = makes.filter((m) => [m.make, ...(m.also ?? [])].some((n) => squash(n).startsWith(q)));
  const holds = makes.filter((m) => !starts.includes(m) && squash(m.make).includes(q));
  return [...starts, ...holds].slice(0, limit).map((m) => m.make);
}

/** Models to offer inside a brand; an empty list when the brand is not known. */
export function suggestCarModels(make: string, text: string, limit = 12): string[] {
  const brand = findCarMake(make);
  if (!brand) return [];
  const makeId = squash(brand.make);
  const q = squash(text);
  const rank = (c: { model: string }) => { const i = (brand.top ?? []).indexOf(c.model); return i < 0 ? 99 : i; };
  const all = allCars().filter((c) => c.makeId === makeId).sort((a, b) => rank(a) - rank(b));
  if (!q) return all.slice(0, limit).map((c) => c.model);
  return [...all.filter((c) => c.modelId.startsWith(q)), ...all.filter((c) => !c.modelId.startsWith(q) && c.modelId.includes(q))].slice(0, limit).map((c) => c.model);
}

/** What a typed car adds to the office's list to check: a car that is not listed, or a colour nobody has named before. */
export function unlistedParts(car: { make: string; model: string; color: string }): Array<{ kind: "car"; make: string; model: string } | { kind: "colour"; make: string; model: string; colour: string }> {
  const listed = findCarModel(car.make, car.model), colour = car.color.trim(), at = { make: listed?.make ?? car.make.trim(), model: listed?.model ?? car.model.trim() };
  return [
    ...(!listed && squash(car.make) && squash(car.model) ? [{ kind: "car" as const, ...at }] : []),
    ...(squash(colour) && colour.toLowerCase() !== "unspecified" && !knownColour(colour) ? [{ kind: "colour" as const, ...at, colour }] : []),
  ];
}
