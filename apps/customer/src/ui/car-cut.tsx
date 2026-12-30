// The customer's car as a real photo: cut out, with the AutoDeck plate, standing on a studio floor the browser paints.
// It is their own photo when they gave one, otherwise a photo of the same model in the same paint. Null: use the studio picture.
import { createElement, useState } from "react";
import { Platform } from "react-native";
import { isCutPhoto, realCar, type Vehicle } from "@autodeck/core";
import { stageArt } from "@autodeck/ui/tokens";
import { useVehiclePhotoUri } from "./car-photo-uri";

export type CarCut = { own: Pick<Vehicle, "photoUrl" | "category"> & { updatedAt?: string } } | { src: string };
type CutCar = { photoUrl?: string | null | undefined; category?: Vehicle["category"] | undefined; updatedAt?: string | undefined; make?: string | null | undefined; model?: string | null | undefined; year?: string | number | null | undefined; color?: string | null | undefined };

/** Said wherever a customer adds a photo. */
export const PHOTO_HINT = "Show the whole car. We place it in our studio, with an AutoDeck plate.";

export function carCut(car: CutCar | null | undefined): CarCut | null {
  if (Platform.OS !== "web" || !car) return null;
  if (isCutPhoto(car.photoUrl)) return { own: { photoUrl: car.photoUrl, category: car.category as Vehicle["category"], ...(car.updatedAt ? { updatedAt: car.updatedAt } : {}) } };
  const id = realCar(car);
  return id ? { src: `/cars/real/${id}.webp` } : null;
}

/** `waiting`: their photo is on its way, so show the empty floor rather than some other car. */
export function useCut(cut: CarCut | null | undefined): { src: string | null; waiting: boolean } {
  const own = cut && "own" in cut ? cut.own : null, { uri, failed } = useVehiclePhotoUri(own);
  if (cut && "src" in cut) return { src: cut.src, waiting: false };
  return { src: uri, waiting: !!own && !uri && !failed };
}

/** Every cut-out has the same frame (1200 x 900) with the wheels at 700, so any car stands on the same line. */
const GROUND = 700 / 900;

export function CutFloor({ ground = 62 }: { ground?: number }) {
  return createElement("div", { "aria-hidden": true, style: { position: "absolute", inset: 0, background: stageArt.floorLight(ground) } });
}

export function CutCarImage({ src, ground = 62, dim = false, motion, onHere, mask }: { src: string; ground?: number; dim?: boolean; motion?: string | undefined; onHere?: (() => void) | undefined; mask?: string | undefined }) {
  return createElement("div", { "aria-hidden": true, className: motion, style: { position: "absolute", inset: 0, ...(mask ? { maskImage: mask, WebkitMaskImage: mask } : {}) } },
    createElement("img", { src, alt: "", decoding: "async", draggable: false, fetchPriority: "high", onLoad: onHere, style: { position: "absolute", left: "50%", top: `${ground}%`, width: "96%", maxWidth: 580, height: "auto", aspectRatio: "4 / 3", transform: `translate(-50%, ${-GROUND * 100}%)`, ...(dim ? { filter: "brightness(.3)" } : {}) } }));
}

/** One still scene: the floor and the car on it. */
export function CutScene({ src, ground = 62, dim = false }: { src: string | null; ground?: number; dim?: boolean }) {
  const [here, setHere] = useState<string | null>(null);
  return <><CutFloor ground={ground} />{src ? <CutCarImage key={src} src={src} ground={ground} dim={dim} motion={here === src ? "st-rise" : "st-off"} onHere={() => setHere(src)} /> : null}</>;
}
