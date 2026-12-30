// Cars and colours the office added to the shared list, on top of the built-in one (owner, 24 Dec 2026: "Other" is typed
// by hand and helps update our lists). The server keeps them; each app and the server load them into this one place, so
// findCarModel, suggestCarModels, coloursFor and carPaint know them everywhere.
import type { CarPaint } from "./car-colours.js";

export type CarAddition =
  | { kind: "car"; make: string; model: string; sizeKey: string; typedMake: string; typedModel: string }
  | { kind: "colour"; make: string; model: string; colour: string; paint: CarPaint }
  /** A customer's studio picture (our plate, no names) the office lets everyone with the same car see. */
  | { kind: "picture"; id: string; make: string; model: string; year: number; paint: CarPaint };

/** A typed car or colour, or a car picture, waiting for the office. `times`: how often it was typed. */
export interface CarRequest { id: string; kind: "car" | "colour" | "picture"; year?: number; make: string; model: string; colour?: string; paint?: CarPaint | null; sizeKey: string | null; times: number; firstSeenAt: string }

export const squashCar = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, "");
/** Close match for a colour the office added: it picks one of the ten car pictures, not a paint code. */
export const PAINT_HEX: Record<CarPaint, string> = {
  white: "#F4F5F6", silver: "#B9BEC5", grey: "#6B7078", black: "#17181B", red: "#A5161C", blue: "#1D3F8C", green: "#2E4B3A", brown: "#5B3A29", orange: "#D9581C", gold: "#B99B62",
};

type AddedCar = Extract<CarAddition, { kind: "car" }>;
type AddedColour = Extract<CarAddition, { kind: "colour" }>;
type AddedPicture = Extract<CarAddition, { kind: "picture" }>;
let cars: readonly AddedCar[] = [];
let colours: readonly AddedColour[] = [];
let pictures: readonly AddedPicture[] = [];

export function setAddedCars(list: readonly CarAddition[]): void {
  cars = list.filter((a): a is AddedCar => a.kind === "car");
  colours = list.filter((a): a is AddedColour => a.kind === "colour");
  pictures = list.filter((a): a is AddedPicture => a.kind === "picture");
}
export const addedCars = (): readonly AddedCar[] => cars;
export const addedColours = (): readonly AddedColour[] => colours;
export const addedPictures = (): readonly AddedPicture[] => pictures;
