import {colors,isNightPalette,stage,applyCustomerGarage} from '@autodeck/ui/tokens';
import {lightColors,nightColors,darkColors} from '@autodeck/ui/theme';
/** Shared customer surfaces. Studio, website and Admin keep their own tokens. */
export function applyCustomerGlacier() {
  applyCustomerGarage();
  const palette = {
    canvas: stage.silver, canvasDeep: stage.sunk, surface: stage.panel,
    surfaceElevated: stage.field, borderSubtle: stage.line, borderStrong: stage.fieldEdge,
    textPrimary: stage.ink, textSecondary: stage.soft, textTertiary: stage.soft,
    textOnAccent: stage.black, accent: stage.ember, accentStrong: stage.word,
    accentHaze: stage.noticeBg, danger: stage.danger, ink: stage.ink, onInk: stage.black,
    premium: stage.noticeInk, premiumHaze: stage.noticeBg, inactive: stage.soft,
  };
  for (const theme of [lightColors, nightColors, darkColors]) Object.assign(theme, palette);
  const c = isNightPalette ? nightColors : lightColors;
  Object.assign(colors, { background:c.canvas, surface:c.surface, surfaceElevated:c.surfaceElevated,
    surfaceSunken:c.canvasDeep, textPrimary:c.textPrimary, textSecondary:c.textSecondary,
    textMuted:c.textTertiary, border:c.borderSubtle, borderStrong:c.borderStrong,
    divider:c.borderSubtle, accent:c.accent, accentPressed:c.accentStrong, accentMuted:c.accentHaze,
    textOnAccent:c.textOnAccent });
}
export const glacierGround = (_night: boolean) => `linear-gradient(${stage.night},${stage.sunk})`;
