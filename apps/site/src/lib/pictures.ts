import type { CarLook } from "../../../../packages/core/src/car-shapes";

export const sidePicture = (look: CarLook): string => `/pictures/side/${look}-side.webp`;

/** Shows a picture only once it is ready to draw, so a car never appears in pieces. A newer request wins. */
const turns = new WeakMap<HTMLImageElement, number>();
export async function showPicture(img: HTMLImageElement, src: string): Promise<boolean> {
  const turn = (turns.get(img) ?? 0) + 1;
  turns.set(img, turn);
  if (img.getAttribute("src") === src) return false;
  const next = new Image();
  next.src = src;
  try { await next.decode(); } catch { return false; }
  if (turns.get(img) !== turn) return false;
  img.src = src;
  return true;
}
