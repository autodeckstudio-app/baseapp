// The customer app's one look since the studio world: panes of dark glass over the live hall. Used only by the customer app.
import { stageArt } from "./stage.js";

export const worldStage = {
  silver: "#262A31", panel: "rgba(21,24,29,.93)", field: "#1C2026", fieldEdge: "rgba(255,255,255,.24)", line: "rgba(255,255,255,.1)", ink: "#F4F6F9", soft: "#AEB6C1",
  word: "#FFA869", tube: "rgba(255,255,255,.16)", danger: "#FF9F95", done: "#82DBA3", noticeBg: "rgba(229,100,15,.18)", noticeInk: "#FFCBA3", plain: "#1D2126", sunk: "#0F1114",
} as const;
export const worldArt = {
  floor: "none", floorEdge: "none", page: "none", panelEdge: "inset 0 1px 0 rgba(255,255,255,.1), 0 0 0 .5px rgba(255,255,255,.14)", fill: stageArt.fillOnNight, tileEdge: "inset 0 1px 0 rgba(255,255,255,.3), 0 12px 18px -12px rgba(0,0,0,.66)",
} as const;
/** The hall before its picture is in: page colour, its deep end, the back wall's glow, and the dark that dims it. */
export const worldHall = { canvas: "#0C0D10", deep: "#08090B", dim: "#0B0C0F", white: "#FFFFFF", before: "radial-gradient(70% 30% at 50% 44%,#2A2E36,rgba(18,20,24,0)),linear-gradient(#0A0B0E,#14161A 52%,#0B0C0F)" } as const;
