// The one AutoDeck brand palette (owner decision 13 Dec 2026, docs/30):
// white surfaces, cool grey ink, the one AutoDeck orange. Every app reads it:
// customer and studio through theme/colors lightColors and tokens/colors,
// admin through the CSS variables built from the same object (theme/css.ts).
// Values are the customer day palette approved on 19 Nov 2026
// ("white for the daytime ... unified across everywhere").
export const brand = {
  canvas: "#FFFFFF",
  canvasDeep: "#F0F1F3",
  surface: "#F7F9FB",
  surfaceElevated: "#FFFFFF",
  borderSubtle: "rgba(113,133,155,0.12)",
  borderStrong: "rgba(74,94,116,0.27)",
  textPrimary: "#252C32",
  textSecondary: "#596979",
  textTertiary: "#5E6C7B",
  textOnAccent: "#1A1410", // dark ink on orange: 7:1, white is only 2.6:1
  accent: "#EC8638",
  accentStrong: "#9E531A",
  accentHaze: "rgba(218,228,240,0.8)",
  ink: "#252C32",
  onInk: "#FFFFFF",
} as const;
