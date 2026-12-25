// Where the parts of each car sit on its hero picture, in percent from the left and the top. Written by
// scripts/car-pictures when the pictures are made; Home puts its small signs there.
import type { CarShape } from "./car-shapes.js";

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

/** The same parts on the wide studio picture the website shows on a computer. */
export const CAR_PARTS_WIDE: Record<CarShape, Record<CarPart, readonly [number, number]>> = {
  punch: { cabin: [47.5, 29.7], glass: [68.4, 28.2], engine: [79.9, 40.5], paint: [52.3, 47.6], wheels: [58.5, 64.6] },
  swift: { cabin: [48.0, 34.4], glass: [68.9, 33.1], engine: [80.0, 44.4], paint: [52.7, 50.7], wheels: [58.7, 66.3] },
  swift22: { cabin: [48.3, 34.6], glass: [68.8, 33.4], engine: [80.5, 44.6], paint: [53.2, 50.7], wheels: [59.6, 66.1] },
  city: { cabin: [47.1, 41.7], glass: [68.0, 40.9], engine: [79.9, 50.3], paint: [51.9, 55.0], wheels: [58.8, 68.2] },
  creta: { cabin: [45.4, 35.3], glass: [68.4, 34.3], engine: [82.6, 45.7], paint: [51.2, 51.3], wheels: [59.4, 67.1] },
  seltos: { cabin: [47.3, 37.7], glass: [68.0, 36.7], engine: [79.8, 47.0], paint: [52.1, 52.5], wheels: [58.8, 66.9] },
  scorpio: { cabin: [46.0, 34.1], glass: [67.3, 32.7], engine: [79.1, 43.7], paint: [50.7, 49.9], wheels: [57.4, 65.5] },
  roxx: { cabin: [48.4, 35.7], glass: [67.4, 34.3], engine: [78.6, 45.0], paint: [52.9, 51.0], wheels: [59.3, 65.8] },
  innova: { cabin: [47.7, 38.0], glass: [67.9, 36.8], engine: [79.7, 47.0], paint: [52.4, 52.5], wheels: [59.3, 66.9] },
  fronx: { cabin: [47.4, 44.0], glass: [68.4, 43.0], engine: [80.1, 53.5], paint: [52.3, 59.0], wheels: [58.7, 73.4] },
};
