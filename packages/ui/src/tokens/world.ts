// The customer app's one look since the studio world: daylight, white panes, black words and one black button
// (owner's video, 1 Jan 2027). Used only by the customer app. Names are the shared ones: on a bright page "night" is
// what stands on the black button, and "onNight" is the black itself.

export const worldStage = {
  night: "#FFFFFF", onNight: "#14171C", softOnNight: "#454C57", dimOnNight: "#5A616D", chip: "rgba(255,255,255,.78)", chipEdge: "rgba(20,23,28,.1)", tubeOnNight: "rgba(20,23,28,.13)",
  silver: "#DCE3EC", panel: "rgba(252,253,255,.95)", field: "#FFFFFF", fieldEdge: "#B4BDCA", line: "rgba(20,23,28,.09)", ink: "#14171C", soft: "#555D69",
  word: "#9C4004", tube: "#D2DAE4", danger: "#A8201A", done: "#1C6B36", noticeBg: "#FFF1E1", noticeInk: "#7A3503", plain: "#D6DEE8", sunk: "#DFE2E7",
} as const;
export const worldArt = {
  floor: "none", floorEdge: "none", page: "none", panelEdge: "inset 0 1px 0 #FFF, 0 0 0 .5px rgba(30,45,70,.08), 0 10px 26px -14px rgba(30,45,70,.22)", fill: "linear-gradient(90deg, #14171C, #14171C 78%, #F08A2A)", fillOnNight: "linear-gradient(90deg, #14171C, #14171C 78%, #F08A2A)", fillGlow: "none",
  tileEdge: "inset 0 1px 0 #FFF, 0 0 0 .5px rgba(30,45,70,.08), 0 10px 24px -14px rgba(30,45,70,.28)", lowShade: "linear-gradient(#E6ECF4, rgba(230,236,244,.86) 24%, rgba(230,236,244,0) 46%, rgba(230,236,244,0) 74%, #E6ECF4)",
  ticket: "linear-gradient(140deg, #FFFFFF, #EDF2F8)", ticketEdge: "inset 0 0 0 1px rgba(20,23,28,.08), 0 18px 26px -18px rgba(30,45,70,.4)",
  // One white tile for each kind of care, with only a breath of its colour; the object on it says the rest.
  water: "linear-gradient(140deg, #FFFFFF 30%, #DCEAF3)", lacquer: "linear-gradient(140deg, #FFFFFF 30%, #DEE5F6)", foam: "linear-gradient(140deg, #FFFFFF 30%, #F8E7D8)", steel: "linear-gradient(140deg, #FFFFFF 30%, #E1E6EC)", film: "linear-gradient(140deg, #FFFFFF 30%, #F4E0E4)",
} as const;
/** The bright room behind a small picture of a car. */
export const worldRoom = { wall: "#F4F7FB", light: "#FFFFFF", pool: "rgba(96,108,126,.3)", clear: "rgba(240,244,249,0)", back: "#E9EEF5", ground: "#DCE3EC" } as const;
/** Before the world is drawn, and the mist that everything fades into. */
export const worldHall = { canvas: "#E6ECF4", deep: "#DCE3EC", dim: "#E6ECF4", white: "#FFFFFF", before: "linear-gradient(#DCE7F5,#EDF1F6 34%,#E6ECF4 60%)" } as const;
