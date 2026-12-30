// The small picture of a car in a list: the customer's own photo, or the same car in the studio in its own colour.
import { createElement } from "react";
import { Platform } from "react-native";
import { carLook, realCar, sharedPicture, type Vehicle } from "@autodeck/core";
import { stageArt } from "@autodeck/ui/tokens";
import { carShot } from "../lib/car-shots";
import { CarThumb } from "./CarThumb";
import { useCut, useSharedPictures } from "./car-cut";

export function CarMark({ car, width = 64, height = 44 }: { car: Vehicle; width?: number; height?: number }) {
  useSharedPictures([car]);
  const id = car.photoUrl || realCar(car) ? null : sharedPicture(car), shared = useCut(id ? { shared: id } : null);
  if (car.photoUrl || Platform.OS !== "web") return <CarThumb car={car} width={width} height={height} radius={12} />;
  const real = realCar(car), box = { display: "block", width, height, flexShrink: 0, borderRadius: 12 } as const;
  const src = real ? `/cars/real/${real}-s.webp` : shared.src;
  if (src) return createElement("img", { src, alt: "", loading: "lazy", decoding: "async", style: { ...box, objectFit: "contain", background: stageArt.floorLight(66) } });
  return createElement("img", { src: carShot(carLook(car), "side"), alt: "", loading: "lazy", decoding: "async", style: { ...box, objectFit: "cover", objectPosition: "50% 44%" } });
}
