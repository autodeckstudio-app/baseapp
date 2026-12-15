// Applies the AutoDeck type system on the web build: Montserrat (headings), Inter (body, UI, numbers),
// Noto Sans Gujarati and Devanagari as fallbacks. Native builds bundle fonts with expo-font instead.
import { Platform } from "react-native";

export function installWebFonts(): void {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const doc = (globalThis as any).document;
  if (Platform.OS !== "web" || !doc || doc.getElementById("ad-type")) return;
  // The font files are self-hosted and preloaded by each app's public/index.html (@font-face block "ad-font-faces"),
  // so nothing is fetched from Google and the first paint already knows the faces.
  const st = doc.createElement("style");
  st.id = "ad-type";
  st.textContent = AD_TYPE_CSS;
  doc.head.appendChild(st);
}

const BODY = "Inter,'Noto Sans Gujarati','Noto Sans Devanagari',system-ui,sans-serif";
const HEAD = "Montserrat,Inter,'Noto Sans Gujarati','Noto Sans Devanagari',system-ui,sans-serif";
/**
 * react-native-web gives every <Text> a default `font: 14px System` through a "css-text-…" class, which beats the
 * body font, so plain Text rendered in the phone's system font (consistency audit, 15 Dec 2026). These rules swap that
 * default for Inter, and Montserrat for headers. Text that sets its own fontFamily (an "r-fontFamily-…" class or an
 * inline style) keeps it; nested Text ("css-textHasAncestor-…") inherits from its parent as before.
 */
export const AD_TYPE_CSS =
  `html,body,#root{font-family:${BODY};font-feature-settings:'cv11','ss03';-webkit-font-smoothing:antialiased}` +
  `[class*="css-text-"]:not([class*="r-fontFamily-"]){font-family:${BODY}}` +
  `[class*="css-text-"][role="heading"]:not([class*="r-fontFamily-"]){font-family:${HEAD}}`;
