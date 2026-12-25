// The studio pictures of the customer's own car: its model and its paint, see carLook. They live in public/cars
// and load only when a page asks for them.
import { carPaint, shapeOfLook, type CarLook, type CarPaint } from "@autodeck/core";

export type CarShot = "hero" | "hero-dark" | "side" | "side-dark";
/** The paint for the water and stone demo; a colour we do not know shows in white. */
export const paintOf = (colour: string | null | undefined): CarPaint => carPaint(colour) ?? "white";
export const carShot = (look: CarLook, shot: CarShot): string => `/cars/${look}-${shot}.webp`;
/** The orange cover takes the shape of the car under it. */
export const coveredCar = (look: CarLook): string => `/cars/${shapeOfLook(look)}-covered.webp`;
/** Frames of the cover coming off, side by side and see-through, drawn over the lit car. */
export const coverStrip = (look: CarLook): string => `/cars/${shapeOfLook(look)}-cover.webp`;
/** The same car in another paint, for trying a colour on. */
export const inPaint = (look: CarLook, paint: CarPaint): CarLook => `${shapeOfLook(look)}-${paint}`;
/** The customer's car close up, for the services scenes. The cabin is one picture for every car. */
export const workShot = (look: CarLook, picture: "front" | "paint" | "glass" | "wheel" | "cabin"): string => (picture === "cabin" ? "/services/cabin.webp" : `/services/${look}-${picture}.webp`);
