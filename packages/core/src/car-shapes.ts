import { CAR_PAINTS, carPaint, type CarPaint } from "./car-colours.js";
import { findCarModel } from "./car-models.js";
import { normalizeSegment } from "./car-segments.js";

/**
 * The cars we have real pictures of. Every other car shows the one here with
 * the same body, in the customer's own colour, until its own picture is made.
 */
export const CAR_SHAPES = ["punch", "swift", "swift22", "city", "creta", "seltos", "scorpio", "roxx", "innova", "fronx"] as const;
export type CarShape = (typeof CAR_SHAPES)[number];
/** A car picture: which car, in which paint. File names start with it. */
export type CarLook = `${CarShape}-${CarPaint}`;

export interface CarLike { make?: string | null | undefined; model?: string | null | undefined; year?: number | null | undefined; category?: unknown; color?: string | null | undefined }

const OWN: Array<[RegExp, CarShape]> = [
  [/^tata punch/, "punch"],
  [/^honda city/, "city"],
  [/^hyundai creta/, "creta"],
  [/^kia seltos/, "seltos"],
  [/^mahindra scorpio/, "scorpio"],
  [/^mahindra thar/, "roxx"],
  [/^toyota innova/, "innova"],
  // Toyota sells the Fronx as the Taisor.
  [/^(maruti suzuki fronx|toyota (urban cruiser )?taisor)/, "fronx"],
  // Upright off-roaders look like the Thar, not like a Creta.
  [/^(maruti suzuki (jimny|gypsy)|force gurkha|jeep wrangler|land rover defender)/, "roxx"],
  [/^mahindra bolero/, "scorpio"],
];
const BY_SIZE: Record<string, CarShape> = { hatchback: "swift", sedan: "city", "compact-suv": "punch", suv: "creta", van: "innova", commercial: "innova" };
/** The Swift changed shape in 2024. */
const NEW_SWIFT = 2024;

export function carShape(car: CarLike | null | undefined): CarShape {
  const make = car?.make?.trim() ?? "", model = car?.model?.trim() ?? "";
  const known = findCarModel(make, model);
  const name = `${known?.make ?? make} ${known?.model ?? model}`.toLowerCase();
  if (name === "maruti suzuki swift") return car?.year && car.year < NEW_SWIFT ? "swift22" : "swift";
  const own = OWN.find(([is]) => is.test(name));
  if (own) return own[1];
  return BY_SIZE[known?.sizeKey ?? normalizeSegment(car?.category) ?? ""] ?? "punch";
}

/** The picture for a car. It is white while its colour is not known. */
export function carLook(car: CarLike | null | undefined): CarLook {
  return `${carShape(car)}-${carPaint(car?.color) ?? "white"}`;
}

export const shapeOfLook = (look: CarLook): CarShape => look.slice(0, look.indexOf("-")) as CarShape;
export const paintOfLook = (look: CarLook): CarPaint => look.slice(look.indexOf("-") + 1) as CarPaint;
export const CAR_LOOKS: CarLook[] = CAR_SHAPES.flatMap((s) => CAR_PAINTS.map((p): CarLook => `${s}-${p}`));
