// One size rulebook for every customer page. Screens import these instead of picking numbers.
// Scale: 4 8 12 16 20. Card corner 16, inner corner 12. Section gap 20, inside a section 12.
export const metrics = {
  sectionGap: 20,
  /** Between sections on the five main tabs. */
  tabGap: 24,
  innerGap: 12,
  identityGap: 8,
  cardPad: 14,
  cardRadius: 16,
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

/** The one card every page uses: a thin line, soft corners and the surface colour. Rows inside it are split by hairlines. */
export const cardBox = (colors: { surface: string; borderSubtle: string }) => ({ borderRadius: metrics.cardRadius, borderWidth: 1, borderColor: colors.borderSubtle, backgroundColor: colors.surface });
/** A card that holds rows: the rows bring their own height, so it only adds the sides. */
export const listBox = (colors: { surface: string; borderSubtle: string }) => ({ ...cardBox(colors), paddingHorizontal: metrics.cardPad, paddingVertical: 4 });

/** Allowed values on the 4-point scale; the guard test checks the shared metrics against it. */
export const SCALE = [0, 4, 8, 12, 14, 16, 20, 24, 32, 44, 56, 64, 128, 200, 260, 340] as const;
