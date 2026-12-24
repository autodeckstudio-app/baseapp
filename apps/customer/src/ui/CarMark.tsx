// The small picture of a car in a list: the customer's own photo, or the car in the studio in its own colour.
import { createElement } from "react";
import { Platform } from "react-native";
import type { Vehicle } from "@autodeck/core";
import { carShot, paintOf } from "../lib/car-shots";
import { CarThumb } from "./CarThumb";

export function CarMark({ car, width = 64, height = 44 }: { car: Vehicle; width?: number; height?: number }) {
  if (car.photoUrl || Platform.OS !== "web") return <CarThumb car={car} width={width} height={height} radius={12} />;
  return createElement("img", { src: carShot(paintOf(car.color), "side"), alt: "", loading: "lazy", decoding: "async", style: { display: "block", width, height, flexShrink: 0, borderRadius: 12, objectFit: "cover", objectPosition: "50% 44%" } });
}
