import type { CarLook } from "../../../../packages/core/src/car-shapes";
import type { ServicePicture } from "../../../../packages/core/src/service-words";

/** The studio with the lights on or off: wide for a computer, tall for a phone. */
export const studioPicture = (look: CarLook, wide: boolean, dark = false): string => (wide ? `/pictures/wide/${look}${dark ? "-dark" : ""}.webp` : `/pictures/cars/${look}-hero${dark ? "-dark" : ""}.webp`);
/** A part of the car from close by, or "hero": the whole car, large. */
export type CarView = ServicePicture | "hero";
export const closeUp = (look: CarLook, part: CarView): string => (part === "hero" ? studioPicture(look, false) : part === "cabin" ? "/pictures/parts/cabin.webp" : `/pictures/parts/${look}-${part}.webp`);
export const sidePicture = (look: CarLook): string => `/pictures/side/${look}-side.webp`;
export const WIDE = "(min-width: 1000px) and (min-aspect-ratio: 5/4)";

/** Shows a picture only once it is ready to draw, so a car never appears in pieces. A newer request wins. */
const turns = new WeakMap<HTMLImageElement, number>();
export async function showPicture(img: HTMLImageElement, src: string): Promise<boolean> {
  const turn = (turns.get(img) ?? 0) + 1;
  turns.set(img, turn);
  if (img.getAttribute("src") === src) return true;
  const next = new Image();
  next.src = src;
  try { await next.decode(); } catch { return false; }
  if (turns.get(img) !== turn) return false;
  img.src = src;
  return true;
}
