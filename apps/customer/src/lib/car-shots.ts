// The studio pictures of the car, one set per paint. They live in public/cars and load only when a page asks for them.
import { carPaint, type CarPaint } from "@autodeck/core";

export type CarShot = "hero" | "hero-dark" | "side" | "side-dark";
/** Pictures of the car itself are made per paint; a colour we do not know shows in white. */
export const paintOf = (colour: string | null | undefined): CarPaint => carPaint(colour) ?? "white";
export const carShot = (paint: CarPaint, shot: CarShot): string => `/cars/${paint}-${shot}.webp`;
/** The orange cover is the same over every car. */
export const COVERED_CAR = "/cars/covered.webp";
/** Frames of the cover coming off, side by side in one picture. */
export const coverStrip = (paint: CarPaint): string => `/cars/${paint}-cover.webp`;
/** A real car close up, for the services scenes. The cabin is one picture for every paint. */
export const workShot = (paint: CarPaint, picture: "front" | "paint" | "glass" | "wheel" | "cabin"): string => (picture === "cabin" ? "/services/cabin.webp" : `/services/${paint}-${picture}.webp`);
