// One size rulebook for every customer page. Screens import these instead of picking numbers.
// Scale: 4 8 12 16 20. Panel corner 18, inner corner 12. Section gap 24, inside a section 12.
import type { ViewStyle } from "react-native";
import { stageArt } from "@autodeck/ui/tokens";

export const metrics = {
  sectionGap: 24,
  /** Between sections on the five main tabs. */
  tabGap: 28,
  innerGap: 12,
  identityGap: 8,
  cardPad: 14,
  cardRadius: 18,
  innerRadius: 12,
  rowPadV: 12,
  rowPadH: 16,
  thumb: 44,
  heroTall: 200,
  heroCover: 340,
  heroCompact: 128,
  heroStage: 260,
  story: 56,
} as const;

/** The one light panel every page uses. Rows inside it are split by hairlines. */
export const cardBox = (colors: { surface: string }) => ({ borderRadius: metrics.cardRadius, backgroundColor: colors.surface, ...(typeof document !== "undefined" ? ({ boxShadow: stageArt.panelEdge } as ViewStyle) : {}) });
/** A panel that holds rows: the rows bring their own height, so it only adds the sides. */
export const listBox = (colors: { surface: string }) => ({ ...cardBox(colors), paddingHorizontal: metrics.cardPad, paddingVertical: 2 });

/** Allowed values on the 4-point scale; the guard test checks the shared metrics against it. */
export const SCALE = [0, 4, 8, 12, 14, 16, 18, 20, 24, 28, 32, 44, 56, 64, 128, 200, 260, 340] as const;
