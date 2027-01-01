// Customer app look (Customer design, Dec 2026): a dark studio on top of every page, a silver floor under it,
// light panels on the floor. White is the main action on the dark part, black on the floor. Orange marks what can be pressed.
export const stage = {
  night: "#15171B",
  deep: "#08090B",
  black: "#0C0D0F",
  onNight: "#FFFFFF",
  softOnNight: "rgba(255,255,255,.82)",
  dimOnNight: "rgba(255,255,255,.62)",
  chip: "rgba(255,255,255,.12)",
  chipEdge: "rgba(255,255,255,.22)",
  tubeOnNight: "rgba(255,255,255,.17)",
  silver: "#E8EAEE",
  panel: "#FBFCFD",
  field: "#FFFFFF",
  fieldEdge: "#BCC2CB",
  line: "#D3D7DD",
  ink: "#17191D",
  soft: "#59606B",
  ember: "#E5640F",
  word: "#A44305",
  tube: "#CDD2D9",
  danger: "#A8201A",
  done: "#1C6B36",
  noticeBg: "#FFF3E4",
  noticeInk: "#7A3503",
  plain: "#D3D8DE",
  /** The floor at its darkest. */
  sunk: "#DFE2E7",
} as const;

/** The studio behind a cut-out car, as parts, so a picture drawn on a canvas gets the same room. */
export const cutRoom = { wall: "#0C0D10", light: "#3A3E46", pool: "rgba(58,62,70,.62)", clear: "rgba(20,22,26,0)" } as const;

/** The light, shadows and materials that make the flat colours above look like a real studio. */
export const stageArt = {
  floor: "linear-gradient(#F3F5F7, #DFE2E7 520px, #E8EAEE)",
  floorEdge: "0 -1px 0 #FFF, 0 -18px 34px rgba(0,0,0,.2)",
  panelEdge: "inset 0 1px 0 #FFF, 0 0 0 .5px #CDD2D9",
  page: "linear-gradient(#15171B 50%, #E8EAEE 50%)",
  showShade: "linear-gradient(rgba(8,9,11,.5), rgba(8,9,11,0) 18%, rgba(8,9,11,0) 58%, rgba(8,9,11,.72) 82%, #08090B)",
  lowShade: "linear-gradient(rgba(12,13,15,.6), rgba(12,13,15,0) 24%, rgba(12,13,15,0) 46%, rgba(12,13,15,.82) 78%, #0C0D0F)",
  tubeGlow: "0 0 14px 3px #DFE9FF",
  fillOnNight: "linear-gradient(90deg, #FFD9B4, #FFF 60%, #FFB473)",
  fill: "linear-gradient(90deg, #F3B27C, #E5640F)",
  fillGlow: "0 0 10px 1px rgba(255,176,105,.6)",
  bead: "radial-gradient(#FFF 20%, #FF9A4A 45%, rgba(255,154,74,0) 72%)",
  beam: "linear-gradient(rgba(255,255,255,0), #FFCF9F 30%, #FFCF9F 70%, rgba(255,255,255,0))",
  /** Under a side picture that ends above the floor. */
  /** The studio behind a cut-out car: soft light on the wall, a lighter pool where it stands, ground at so many per cent. */
  floorLight: (ground: number) => `radial-gradient(62% 17% at 50% ${ground + 4}%, ${cutRoom.pool}, ${cutRoom.clear} 100%), radial-gradient(72% 34% at 50% ${ground - 18}%, ${cutRoom.light}, ${cutRoom.clear} 100%), linear-gradient(${cutRoom.wall}, #121418 ${ground - 4}%, #0B0C0F ${ground + 1}%, #0B0C0F)`,
  sideFade: "linear-gradient(rgba(8,9,11,0), #08090B 68%)",
  beamGlow: "0 0 18px 3px rgba(255,154,74,.3)",
  ticket: "linear-gradient(140deg, #24262B, #0F1012)",
  ticketEdge: "inset 0 0 0 1px rgba(255,255,255,.14), 0 18px 26px -18px rgba(0,0,0,.66)",
  tileEdge: "inset 0 1px 0 rgba(255,255,255,.44), 0 12px 18px -12px rgba(26,34,48,.66)",
  /** One real material for each kind of care. */
  water: "radial-gradient(circle at 20% 15%, #A9C7DA, #4F7892 46%, #23404F)",
  lacquer: "linear-gradient(118deg, #0B2360 20%, #2C5FCB 46%, #0D2C78 54%, #071A4A)",
  foam: "radial-gradient(rgba(255,255,255,.12) 1px, transparent 1.6px) 0 0/7px 7px, linear-gradient(140deg, #F08336, #B34703)",
  steel: "repeating-linear-gradient(96deg, rgba(255,255,255,.07) 0 1px, transparent 1px 4px), linear-gradient(130deg, #8F98A4, #4A515B 60%, #6A727E)",
  film: "linear-gradient(108deg, #4C0918 10%, #B22A4C 42%, #6D1026 52%, #3B0512)",
  /** Club plans as metal plates, from the first plan to the biggest. */
  planSilver: "linear-gradient(125deg, #5B626C, #969DA7 45%, #5A616B)",
  planGold: "linear-gradient(125deg, #6E420F, #B57A2C 45%, #6D410E)",
  planNight: "linear-gradient(125deg, #17191D, #3F444C 45%, #131519)",
  shelf: "linear-gradient(transparent 118px, #9AA1AB 118px, #C5CAD1 121px, #AAB0BA 128px, transparent 129px)",
} as const;

/** The big words on the dark part. */
export const stageHeading = { fontFamily: "Montserrat, Inter, system-ui, sans-serif", fontWeight: "700", letterSpacing: -0.4 } as const;

/** Customer bootstrap only. Other surfaces keep the base palette. */
export function applyOwnerSurfaces() {
  Object.assign(stage, {
    silver: "#F8F5F1", sunk: "#F0ECE7", panel: "#FFFDFA", field: "#FFFFFF",
    line: "#DDD8D1", ink: "#1D1D1F", soft: "#585552", word: "#944006", ember: "#EC8638",
  });
  Object.assign(stageArt, {
    floor: "linear-gradient(180deg,rgba(252,249,244,.87),#F8F5F1 110px,#F0ECE7)",
    floorEdge: "inset 0 1px 0 rgba(255,255,255,.95), 0 -8px 26px rgba(22,18,13,.08)",
    panelEdge: "inset 0 1px 0 white, inset 0 0 0 1px rgba(90,67,48,.06), 0 5px 16px -8px rgba(75,59,43,.24)",
    page: "linear-gradient(#171716 38%,#F8F5F1 45%)",
  });
}
