// Where the parts of each car sit on its hero picture, in percent from the left and the top. Written by
// scripts/car-pictures when the pictures are made; Home puts its small signs there.
import type { CarShape } from "@autodeck/core";

export type CarPart = "cabin" | "glass" | "engine" | "paint" | "wheels";
export const CAR_PARTS: Record<CarShape, Record<CarPart, readonly [number, number]>> = {
  punch: { cabin: [18.2, 22.1], glass: [54.1, 21.1], engine: [73.9, 30.0], paint: [26.4, 35.2], wheels: [37.1, 47.5] },
  swift: { cabin: [19.1, 25.6], glass: [54.9, 24.7], engine: [74.2, 32.8], paint: [27.0, 37.4], wheels: [37.4, 48.7] },
  swift22: { cabin: [19.6, 25.7], glass: [54.8, 24.9], engine: [74.9, 33.0], paint: [28.0, 37.4], wheels: [39.0, 48.6] },
  city: { cabin: [17.6, 30.9], glass: [53.4, 30.3], engine: [73.9, 37.1], paint: [25.8, 40.5], wheels: [37.6, 50.1] },
  creta: { cabin: [14.5, 26.2], glass: [54.2, 25.6], engine: [78.6, 33.8], paint: [24.6, 37.9], wheels: [38.7, 49.3] },
  seltos: { cabin: [17.8, 28.0], glass: [53.4, 27.3], engine: [73.7, 34.7], paint: [26.1, 38.7], wheels: [37.6, 49.1] },
  scorpio: { cabin: [15.6, 25.3], glass: [52.2, 24.4], engine: [72.5, 32.3], paint: [23.6, 36.9], wheels: [35.2, 48.1] },
  roxx: { cabin: [19.6, 26.5], glass: [52.5, 25.5], engine: [71.7, 33.3], paint: [27.4, 37.6], wheels: [38.5, 48.4] },
  innova: { cabin: [18.6, 28.2], glass: [53.2, 27.3], engine: [73.5, 34.7], paint: [26.7, 38.7], wheels: [38.5, 49.1] },
  fronx: { cabin: [18.1, 32.6], glass: [54.0, 31.9], engine: [74.2, 39.4], paint: [26.4, 43.4], wheels: [37.5, 53.9] },
};
