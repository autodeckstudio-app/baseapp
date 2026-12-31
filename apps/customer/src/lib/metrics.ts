// One size rulebook for every customer page. Screens import these instead of picking numbers.
// Small to medium, never large (owner, 24 Dec 2026), on steps of 8 (owner, 30 Dec 2026). Panel corner 16, inner corner 12. Section gap 24, inside a section 16.
import type { ViewStyle } from "react-native";
import { stageArt } from "@autodeck/ui/tokens";

export const metrics = {
  sectionGap: 24,
  /** Between sections on the five main tabs. */
  tabGap: 24,
  innerGap: 16,
  identityGap: 8,
  cardPad: 16,
  cardRadius: 16,
  innerRadius: 12,
  rowPadV: 8,
  rowPadH: 16,
  thumb: 40,
  heroTall: 200,
  heroCover: 336,
  heroCompact: 128,
  heroStage: 256,
  story: 56,
} as const;

/** The one light panel every page uses. Rows inside it are split by hairlines. */
export const cardBox = (colors: { surface: string }) => ({ borderRadius: metrics.cardRadius, backgroundColor: colors.surface, ...(typeof document !== "undefined" ? ({ boxShadow: stageArt.panelEdge } as ViewStyle) : {}) });
/** Allowed values on the 8-point grid (12 is only the inner corner); the guard test checks the shared metrics against it. */
export const SCALE = [0, 4, 8, 12, 16, 24, 32, 40, 48, 56, 64, 128, 200, 256, 336] as const;
