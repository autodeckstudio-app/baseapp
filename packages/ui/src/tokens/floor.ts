// Studio floor app day look (Studio board, Dec 2026): light grey ground, white cards,
// one black main button, orange for the studio team and for selected, grey for the garage team.
export const floor = {
  ground: "#ECEFF3",
  card: "#FCFDFE",
  ink: "#17191D",
  onInk: "#FFFFFF",
  track: "#DDE2E8",
  studio: "#E5640F",
  studioTagBg: "#FDEFE4",
  studioTagInk: "#B4500B",
  garage: "#4B525D",
  garageTagBg: "#DFE3E9",
  garageTagInk: "#3A3A3C",
  done: "#1C6B36",
  late: "#B3261E",
  soft: "#59606B",
  link: "#B34A06",
  line: "#D8DCE2",
  edge: "#CBD1DA",
  panelEdge: "#DFE3E9",
  choiceEdge: "#CFD5DD",
  fieldEdge: "#BCC2CB",
  sheet: "#F4F6F8",
  pastBar: "#B9C0CA",
  tubeOff: "#C6CCD5",
  barOff: "#BFC6D0",
  garageDeep: "#3F4650",
  addEdge: "#AEB6C1",
} as const;

/** The big bold titles. */
export const floorHeading = { fontFamily: "Montserrat, Inter, system-ui, sans-serif", fontWeight: "800", letterSpacing: -0.5 } as const;

/** Light and metal of the bright studio drawn behind the cars. */
export const floorArt = {
  hall: "linear-gradient(#FBFCFD 0, #F1F3F6 46%, #D9DEE5 64%, #E9ECF0 100%)",
  hallLow: `linear-gradient(#FDFEFE, ${floor.ground})`,
  tubeGlow: "0 0 0 1px #DFE5EE, 0 0 22px 8px #FFF",
  tubeGlowLow: "0 0 0 1px #DFE5EE",
  studioFill: "linear-gradient(90deg, #F3B27C, #E5640F)",
  garageFill: "linear-gradient(90deg, #A9B0BA, #3F4650)",
  studioDot: "radial-gradient(circle, #FFF 24%, #E5640F 46%, rgba(229,100,15,0) 74%)",
  garageDot: "radial-gradient(circle, #FFF 24%, #3F4650 46%, rgba(63,70,80,0) 74%)",
  bay: "linear-gradient(#F7F9FB, #D9DEE5)",
  bayEdge: "inset 0 0 0 1px #CBD1DA, inset 0 10px 18px -8px #FFF",
  bayLamp: "0 0 14px 5px #FFF",
  bayPicked: "linear-gradient(#FFF, #FFE9D6)",
  dockEdge: "0 -1px 0 #FFF, 0 -14px 24px -14px rgba(43,51,66,.3)",
} as const;
