// The public website (owner's choice, 28 Dec 2026): one dark, slowly moving surface behind every page, with photos
// dissolving into it. White is the one main action, orange only marks what is open or chosen.
export const site = {
  floor: "#1A1F23",
  ink: "#F3F4F5",
  soft: "#BCC1C7",
  coal: "#0B0B0C",
  line: "rgba(255,255,255,.13)",
  mist: "rgba(255,255,255,.09)",
  edgeInk: "#555B62",
  frame: "#1B1D20",
  glass: "rgba(30,33,37,.62)",
  glassLow: "rgba(24,27,31,.8)",
  sheet: "#22272C",
  orange: "#EC8638",
  phone: "#000000",
  screen: "#FFFFFF",
  onScreen: "#62666C",
  screenLine: "#E3E5E8",
  /** The lime tape from the workshop, marked by hand. */
  tape: "linear-gradient(90deg, rgba(255,255,255,.16), rgba(255,255,255,0) 14%, rgba(0,0,0,.05) 52%, rgba(255,255,255,.1) 78%, rgba(0,0,0,.04)), #CDD05A",
  onTape: "#1C1D12",
} as const;

export type SiteTone = "graphite" | "night" | "midnight" | "steel" | "warm" | "dusk";
/** The background's colours: deep, body, light. Each part of a page names its own, matched to its photo. */
export const siteTones: Readonly<Record<SiteTone, readonly [string, string, string]>> = {
  graphite: ["#0E1113", "#23292E", "#434C54"],
  night: ["#0B0F11", "#1B2326", "#3A4748"],
  midnight: ["#070D1C", "#13264F", "#29488A"],
  steel: ["#0B1318", "#1B303C", "#38586A"],
  warm: ["#120F0E", "#2D2623", "#544840"],
  dusk: ["#070B14", "#111C33", "#26395D"],
};
