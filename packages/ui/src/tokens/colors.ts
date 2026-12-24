import { floor } from "./floor.js";
import { brand } from "./brand.js";
// AutoDeck colour tokens - light lavender ground, white cards and one orange accent.
// Amber is reserved for primary actions, the active state and price
// emphasis - never used to flood the UI.
//
import { currentMode } from "../theme/autoMode.js";

// Pure values only (no react-native/DOM imports) so this file is safe to
// import from any app, including the web admin.
const dayColors = {
  // Mobile components share the experience palette (theme/colors.ts): the
  // dark studio ground, amber light and champagne reflection. Kept under the
  // legacy role names so every existing screen picks it up.
  // Surfaces
  background: brand.canvas,
  surface: brand.surface,
  surfaceElevated: brand.surfaceElevated,
  surfaceSunken: brand.canvasDeep,

  // Text
  textPrimary: brand.textPrimary,
  textSecondary: brand.textSecondary,
  textMuted: brand.textTertiary,
  textOnAccent: brand.textOnAccent,

  // Structure
  border: brand.borderSubtle,
  borderStrong: brand.borderStrong,
  divider: brand.borderSubtle,

  // Accent - amber, one warm light
  accent: brand.accent,
  accentPressed: brand.accentStrong,
  accentMuted: "rgba(236,134,56,0.14)",

  // Status
  success: "#1F7A4D", // champagne: done, verified
  successMuted: "rgba(31,122,77,0.12)",
  warning: "#8A5A00",
  warningMuted: "rgba(138,90,0,0.12)",
  error: "#B93838",
  errorMuted: "rgba(185,56,56,0.12)",
  info: "#2F5FA3",
  infoMuted: "rgba(47,95,163,0.12)",

  // Fixed
  white: "#FFFFFF",
  black: "#000000",
  overlay: "rgba(29, 27, 38, 0.36)", // modal/sheet backdrop
} as const;

type Palette = { [K in keyof typeof dayColors]: string };

// Night: Coal Mine (#50504D) ground, darker cards, the same orange accent.
const nightPalette: Palette = {
  background: "#50504D",
  surface: "#484845",
  surfaceElevated: "#575752",
  surfaceSunken: "#2E2E2C",
  textPrimary: "#FAF8F5",
  textSecondary: "#F4F2ED",
  textMuted: "#F0EEE8",
  textOnAccent: "#1A1410",
  border: "rgba(255,255,255,0.16)",
  borderStrong: "rgba(255,255,255,0.34)",
  divider: "rgba(255,255,255,0.12)",
  accent: "#EC8638",
  accentPressed: "#F59A4E",
  accentMuted: "rgba(236,134,56,0.22)",
  success: "#7DDBAA",
  successMuted: "rgba(125,219,170,0.16)",
  warning: "#F2B95E",
  warningMuted: "rgba(242,185,94,0.16)",
  error: "#FFBAAD",
  errorMuted: "rgba(255,150,132,0.16)",
  info: "#8DB7F0",
  infoMuted: "rgba(141,183,240,0.16)",
  white: "#1A1410", // only used for text on an accent fill, so it flips to dark ink
  black: "#000000",
  overlay: "rgba(0,0,0,0.55)",
};

/** Day palette (the bright light theme) or night palette, fixed when the app loads; the studio app reloads itself when day flips to night. */
export const colors: Palette = currentMode() === "night" ? nightPalette : dayColors;
export const isNightPalette = colors === nightPalette;

/**
 * Customer app only: one near-black, photo-forward palette with the AutoDeck orange,
 * applied in place to both palettes so it holds whatever the clock or device says.
 * Call once, before any screen module is evaluated.
 */
export function applyCustomerDark(): void {
  const dark: Partial<Palette> = {
    background: "#0B0B0C", surface: "#161618", surfaceElevated: "#202023", surfaceSunken: "#111113",
    textPrimary: "#F5F3EF", textSecondary: "#C4C1BC", textMuted: "#9A9792", textOnAccent: "#1A1410",
    border: "rgba(255,255,255,0.09)", borderStrong: "rgba(255,255,255,0.24)", divider: "rgba(255,255,255,0.07)",
    accent: "#EC8638", accentPressed: "#F59A4E", accentMuted: "rgba(236,134,56,0.20)",
    success: "#7DDBAA", successMuted: "rgba(125,219,170,0.16)", warning: "#F2B95E", warningMuted: "rgba(242,185,94,0.16)",
    error: "#FFBAAD", errorMuted: "rgba(255,150,132,0.16)", info: "#8DB7F0", infoMuted: "rgba(141,183,240,0.16)",
    white: "#1A1410", overlay: "rgba(0,0,0,0.62)",
  };
  Object.assign(nightPalette, dark);
  Object.assign(dayColors as unknown as Palette, dark);
}

/** Text fields are sunken by default. The floor app asks for white fields with a clear edge, easier to see in a bright workshop. */
export const fieldLook = { white: false };

/**
 * Studio floor app only (Studio board, Dec 2026): light grey ground with white cards, so every
 * card on every studio screen stands out without per-screen colours. Call once at app start.
 */
export function applyStudioFloor(): void {
  fieldLook.white = true;
  Object.assign(dayColors as unknown as Palette, {
    background: floor.ground, surface: floor.card, surfaceElevated: floor.card, surfaceSunken: floor.track,
  } satisfies Partial<Palette>);
}

export type ColorToken = keyof Palette;

/** Customer app "Raised" palette for the token colours (same values as the theme roles). */
export function applyCustomerRaised(): void {
  Object.assign(dayColors as unknown as Palette, {
    background: "#E8EAED", surface: "#F3F4F6", surfaceElevated: "#FAFBFC", surfaceSunken: "#E1E4E8",
    textPrimary: "#16181C", textSecondary: "#4B5058", textMuted: "#767C85", textOnAccent: "#1A1410",
    border: "rgba(20,22,26,0.07)", borderStrong: "rgba(20,22,26,0.22)", divider: "rgba(20,22,26,0.07)",
    accent: "#EC8638", accentPressed: "#B8500A", accentMuted: "rgba(236,134,56,0.16)",
    white: "#1A1410", overlay: "rgba(20,22,26,0.40)",
  } satisfies Partial<Palette>);
  Object.assign(nightPalette, {
    background: "#0F1013", surface: "#1A1C20", surfaceElevated: "#24272C", surfaceSunken: "#121316",
    textPrimary: "#F3F1ED", textSecondary: "#BEBCB7", textMuted: "#8F8D89", textOnAccent: "#1A1410",
    border: "rgba(255,255,255,0.07)", borderStrong: "rgba(255,255,255,0.24)", divider: "rgba(255,255,255,0.07)",
    accent: "#EC8638", accentPressed: "#F59A4E", accentMuted: "rgba(236,134,56,0.20)",
    white: "#1A1410", overlay: "rgba(0,0,0,0.62)",
  } satisfies Partial<Palette>);
}

/** A real Indian number plate looks the same in light and dark: white plate, black letters, blue IND strip. */
export const plateColors = { plate: "#FFFFFF", ink: "#16181C", edge: "#16181C", strip: "#1F4FBF", stripInk: "#FFFFFF", hint: "#9AA0A8" } as const;
