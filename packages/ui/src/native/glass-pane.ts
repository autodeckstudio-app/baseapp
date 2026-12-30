import { Platform } from "react-native";
import { paneGlass } from "../tokens/glass.js";

/** Fill, blur and thin edge of anything over a page. Where the browser cannot blur, the fill alone still reads. */
export function glassPane(dark = false): object {
  const g = dark ? paneGlass.dark : paneGlass.light;
  return { backgroundColor: g.fill, borderWidth: 1, borderColor: g.edge, ...(Platform.OS === "web" ? { backdropFilter: paneGlass.blur, WebkitBackdropFilter: paneGlass.blur } : {}) };
}
