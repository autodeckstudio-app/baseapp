// The customer's own car, in its own colour: three-quarter for the top of a page, side for lists, from above for a bay.
import { createElement, useState } from "react";
import { Image, Platform } from "react-native";
import type { CarLook } from "@autodeck/core";
import { installFloorMotion } from "./floor-motion";

installFloorMotion();
const SIZE = { three: [760, 404], side: [420, 150], top: [190, 380] } as const;
export type CarView = keyof typeof SIZE;

/** `width` or `height` sets the size; the other follows the artwork. Always decorative: the car's name sits beside it. */
export function CarPicture({ look, view, width, height, move, style }: { look: CarLook; view: CarView; width?: number | string; height?: number; move?: "roll" | "drive"; style?: object }) {
  const src = `/cars/${look}-${view}.webp`;
  const [loaded, setLoaded] = useState<string | null>(null);
  const [w, h] = SIZE[view];
  const box = { width: width ?? "auto", height: height ?? "auto", aspectRatio: `${w} / ${h}` };
  if (Platform.OS !== "web") return <Image source={{ uri: src }} accessibilityElementsHidden resizeMode="contain" style={{ aspectRatio: w / h, ...(typeof width === "number" ? { width } : {}), ...(height ? { height } : {}) }} />;
  // Movement starts only once the picture is there, so it never slides in half drawn.
  return createElement("img", {
    key: src, src, alt: "", width: w, height: h, decoding: "async", draggable: false,
    onLoad: () => setLoaded(src),
    className: move ? (loaded === src ? `ad-${move}` : "ad-wait") : undefined,
    style: { display: "block", flexShrink: 0, maxWidth: "100%", ...box, ...style },
  });
}
