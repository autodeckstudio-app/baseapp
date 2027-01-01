// The app's one look since the studio world (owner, 1 Jan 2027): pages are panes of dark glass over the live hall.
// The shared stage colours keep their names, so every page follows: `ink` is the colour of words on a pane, `panel` the
// pane itself. Words on something white use `stage.night`. Staff applications never import this module.
import { colors, paneGlass, stage, stageArt, worldArt, worldHall, worldStage } from "@autodeck/ui/tokens";
import { darkColors, lightColors, nightColors } from "@autodeck/ui/theme";

export function applyCustomerWorld(): void {
  Object.assign(stage, worldStage); Object.assign(stageArt, worldArt); Object.assign(paneGlass.light, paneGlass.dark);
  const s = worldStage, night = { canvas: worldHall.canvas, canvasDeep: worldHall.deep, surface: s.panel, surfaceElevated: s.field, borderSubtle: "rgba(255,255,255,.14)", borderStrong: s.fieldEdge, textPrimary: s.ink, textSecondary: s.soft, textTertiary: s.soft, textOnAccent: worldHall.white, accent: stage.ember, accentStrong: s.word, accentHaze: s.noticeBg, danger: s.danger, ink: s.ink, onInk: stage.night };
  for (const c of [lightColors, nightColors, darkColors]) Object.assign(c, night);
  Object.assign(colors, { background: night.canvas, surface: night.surface, surfaceElevated: night.surfaceElevated, surfaceSunken: night.canvasDeep, textPrimary: night.textPrimary, textSecondary: night.textSecondary, textMuted: night.textTertiary, border: night.borderSubtle, borderStrong: night.borderStrong, divider: night.borderSubtle, accent: night.accent, accentPressed: night.accentStrong, accentMuted: night.accentHaze });
}
