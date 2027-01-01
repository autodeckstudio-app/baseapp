// The app's one look since the studio world: white panes over a bright live hall (owner's video, 1 Jan 2027).
// The shared stage colours keep their names, so every page follows: `ink` is the colour of words on a pane, `panel` the
// pane itself. Words on a photo or a dark plate use `stage.onPicture`. Staff applications never import this module.
import { colors, cutRoom, paneGlass, stage, stageArt, worldArt, worldHall, worldRoom, worldStage } from "@autodeck/ui/tokens";
import { darkColors, lightColors, nightColors } from "@autodeck/ui/theme";

export function applyCustomerWorld(): void {
  Object.assign(stage, worldStage); Object.assign(stageArt, worldArt); Object.assign(cutRoom, worldRoom); Object.assign(paneGlass.dark, paneGlass.light);
  const s = worldStage, day = { canvas: worldHall.canvas, canvasDeep: worldHall.deep, surface: s.panel, surfaceElevated: s.field, borderSubtle: "rgba(20,23,28,.1)", borderStrong: s.fieldEdge, textPrimary: s.ink, textSecondary: s.soft, textTertiary: s.soft, textOnAccent: worldHall.white, accent: stage.ember, accentStrong: s.word, accentHaze: s.noticeBg, danger: s.danger, ink: s.ink, onInk: stage.night };
  for (const c of [lightColors, nightColors, darkColors]) Object.assign(c, day);
  Object.assign(colors, { background: day.canvas, surface: day.surface, surfaceElevated: day.surfaceElevated, surfaceSunken: day.canvasDeep, textPrimary: day.textPrimary, textSecondary: day.textSecondary, textMuted: day.textTertiary, border: day.borderSubtle, borderStrong: day.borderStrong, divider: day.borderSubtle, accent: day.accent, accentPressed: day.accentStrong, accentMuted: day.accentHaze });
}
