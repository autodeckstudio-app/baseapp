import { createElement } from "react";
import { Image, Platform } from "react-native";
import { logoDataUri, monogramSvg, MONOGRAM_RATIO } from "../theme/logo.js";

/** The official AD monogram: the home icon in every navigation bar. White unless the bar gives its own ink; the orange never changes. */
export function Monogram({ ink = "#FFFFFF", width = 28 }: { ink?: string; width?: number }) {
  const height = Math.round(width * MONOGRAM_RATIO);
  if (Platform.OS === "web") {
    return createElement("span", { "aria-hidden": true, style: { display: "block", width, height, lineHeight: 0 }, dangerouslySetInnerHTML: { __html: monogramSvg(ink, width) } });
  }
  return <Image accessibilityElementsHidden source={{ uri: logoDataUri(monogramSvg(ink, width)) }} style={{ width, height }} />;
}
