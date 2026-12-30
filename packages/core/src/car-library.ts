import { carPaint, type CarPaint } from "./car-colours.js";

/** Real photos of cars, each in the one paint it was photographed in. A photo is shown only for that model, those years
 *  and that paint, so nobody sees their car in a colour it is not. Files: public/cars/real/<id>.webp and <id>-s.webp.
 *  Every picture comes out of functions-pictures, the same maker that turns a customer's own photo into one. */
type RealCar = { id: string; make: RegExp; model: RegExp; paint: CarPaint; from: number; to?: number };
type Asked = { make?: string | null | undefined; model?: string | null | undefined; year?: string | number | null | undefined; color?: string | null | undefined };

export const REAL_CARS: readonly RealCar[] = [
  { id: "mahindra-thar-red", make: /^mahindra/i, model: /^thar$/i, paint: "red", from: 2020 },
  { id: "mahindra-scorpio-n-white", make: /^mahindra/i, model: /^scorpio n$/i, paint: "white", from: 2022 },
  { id: "toyota-fortuner-white", make: /^toyota/i, model: /^fortuner$/i, paint: "white", from: 2016, to: 2020 },
  { id: "hyundai-verna-white", make: /^hyundai/i, model: /^verna$/i, paint: "white", from: 2020, to: 2022 },
  { id: "hyundai-tucson-red", make: /^hyundai/i, model: /^tucson$/i, paint: "red", from: 2022 },
  { id: "kia-carnival-black", make: /^kia/i, model: /^carnival$/i, paint: "black", from: 2024 },
  { id: "skoda-superb-grey", make: /^skoda/i, model: /^superb$/i, paint: "grey", from: 2020, to: 2023 },
  { id: "land-rover-defender-grey", make: /^land rover/i, model: /^defender/i, paint: "grey", from: 2020 },
  { id: "range-rover-evoque-red", make: /^land rover/i, model: /evoque$/i, paint: "red", from: 2011, to: 2015 },
  { id: "bmw-3-series-blue", make: /^bmw/i, model: /^3 series$/i, paint: "blue", from: 2019, to: 2022 },
  { id: "bmw-x5-black", make: /^bmw/i, model: /^x5$/i, paint: "black", from: 2019, to: 2023 },
  { id: "mercedes-e-class-grey", make: /^mercedes/i, model: /^e-class$/i, paint: "grey", from: 2024 },
  { id: "audi-q3-silver", make: /^audi/i, model: /^q3$/i, paint: "silver", from: 2015, to: 2019 },
  { id: "audi-a5-white", make: /^audi/i, model: /^a5$/i, paint: "white", from: 2017, to: 2020 },
  ...(["white", "silver", "grey", "black", "red", "blue"] as const).map((paint) => ({ id: `kia-seltos-${paint}`, make: /^kia/i, model: /^seltos$/i, paint, from: 2023 })),
];

/** The id of the real photo of this very car, or null. A new shape is a different car, so the year has to be known. */
export function realCar(car: Asked | null | undefined): string | null {
  if (!car?.make || !car.model) return null;
  const paint = carPaint(car.color), year = Number(car.year), make = car.make, model = car.model.trim();
  if (!paint || !year) return null;
  return REAL_CARS.find((r) => r.paint === paint && r.make.test(make) && r.model.test(model)
    && year >= r.from && year <= (r.to ?? 9999))?.id ?? null;
}

/** True for a customer's photo that has been turned into the studio picture: see-through around the car. */
export const isCutPhoto = (path: string | null | undefined): path is string => /\/cover\.cut\.[\w-]+\.webp$/.test(path ?? "");
