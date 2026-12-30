import { addedPictures, squashCar } from "./car-additions.js";
import { carPaint, type CarPaint } from "./car-colours.js";
import { library } from "./car-library-list.js";
import { findCarModel } from "./car-models.js";

/** Real photos of cars. A picture is shown only for that model, those years and that paint, so nobody sees their car in a
 *  shape or colour it is not. Each photo was taken in one paint; the others are the same photo repainted.
 *  Files: public/cars/real/<id>-<paint>.webp and <id>-<paint>-s.webp. How they are made: functions-pictures/library/README.md. */
type RealCar = { id: string; make: string; models: readonly string[]; from: number; to?: number; paints: readonly CarPaint[] };
type Asked = { make?: string | null | undefined; model?: string | null | undefined; year?: string | number | null | undefined; color?: string | null | undefined };

export const REAL_CARS: readonly RealCar[] = library.map(([id, make, models, from, to, paints]) => ({
  id, make, models: models.split("|"), from, ...(to ? { to } : {}), paints: paints.split(" ") as CarPaint[],
}));

/** The name of the real picture of this very car, or null. A new shape is a different car, so the year has to be known. */
export function realCar(car: Asked | null | undefined): string | null {
  const is = pictureOf(car);
  if (!is) return null;
  const known = findCarModel(is.make, is.model);
  if (!known) return null;
  const hit = REAL_CARS.find((r) => r.make === known.make && r.models.includes(known.model) && r.paints.includes(is.paint) && is.year >= r.from && is.year <= (r.to ?? 9999));
  return hit ? `${hit.id}-${is.paint}` : null;
}

/** What a picture of this car is a picture of. Null when anything about it is not known: then it may not stand for another car. */
export function pictureOf(car: Asked | null | undefined): { make: string; model: string; year: number; paint: CarPaint } | null {
  const paint = carPaint(car?.color), year = Number(car?.year), make = car?.make?.trim(), model = car?.model?.trim();
  return make && model && paint && year ? { make, model, year, paint } : null;
}

/** The id of a picture the office lets everyone see, for the same model and paint. A year either side is the same shape. */
export function sharedPicture(car: Asked | null | undefined): string | null {
  const is = pictureOf(car);
  if (!is) return null;
  const same = addedPictures().filter((p) => p.paint === is.paint && Math.abs(p.year - is.year) <= 1 && squashCar(p.make) === squashCar(is.make) && squashCar(p.model) === squashCar(is.model));
  return same.sort((a, b) => Math.abs(a.year - is.year) - Math.abs(b.year - is.year))[0]?.id ?? null;
}

/** True for a customer's photo that has been turned into the studio picture: see-through around the car. */
export const isCutPhoto = (path: string | null | undefined): path is string => /\/cover\.cut\.[\w-]+\.webp$/.test(path ?? "");
