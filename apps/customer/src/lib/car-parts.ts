// Where the parts of each car sit on its hero picture, in percent from the left and the top. Written by
// scripts/car-pictures when the pictures are made; Home puts its small signs there.
import type { CarShape } from "@autodeck/core";

export type CarPart = "cabin" | "glass" | "engine" | "paint" | "wheels";
export const CAR_PARTS: Record<CarShape, Record<CarPart, readonly [number, number]>> = {
} as never;
