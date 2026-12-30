import {colors,isNightPalette,stage} from '@autodeck/ui/tokens';
import {lightColors,nightColors,darkColors} from '@autodeck/ui/theme';
import { customerSurface } from './customer-surface';
/** Approved customer palette only. Staff applications never import this module. */
export function applyCustomerGlacier(){
 // One look at every hour (Customer design, Dec 2026): white floor, white panels, near-black words, orange for what can be pressed.
 Object.assign(lightColors,{canvas:customerSurface.canvas,canvasDeep:customerSurface.deep,surface:customerSurface.panel,surfaceElevated:stage.field,borderSubtle:stage.line,borderStrong:stage.fieldEdge,textPrimary:stage.ink,textSecondary:stage.soft,textTertiary:stage.soft,textOnAccent:stage.onNight,accent:stage.ember,accentStrong:stage.word,accentHaze:stage.noticeBg,danger:stage.danger,ink:stage.ink,onInk:stage.onNight});
 const night={canvas:'#1c2229',canvasDeep:'#171d24',surface:'#252d37',surfaceElevated:'#303c4b',borderSubtle:'rgba(221,232,244,.08)',borderStrong:'rgba(221,232,244,.24)',textPrimary:'#ecf1f7',textSecondary:'#bdc9d6',textTertiary:'#b6c3d1',textOnAccent:'#ffffff',accent:'#EC8638',accentStrong:'#f4a76c',accentHaze:'rgba(57,75,96,.8)',ink:'#ecf1f7',onInk:'#202831'};
 Object.assign(nightColors,night);Object.assign(darkColors,night);
 const c=isNightPalette?night:lightColors;
 Object.assign(colors,{background:c.canvas,surface:c.surface,surfaceElevated:c.surfaceElevated,surfaceSunken:c.canvasDeep,textPrimary:c.textPrimary,textSecondary:c.textSecondary,textMuted:c.textTertiary,border:c.borderSubtle,borderStrong:c.borderStrong,divider:c.borderSubtle,accent:c.accent,accentPressed:c.accentStrong,accentMuted:c.accentHaze});
}
export const glacierGround=(night:boolean)=>night?'radial-gradient(ellipse at 15% 10%,#252e39 0%,transparent 50%),linear-gradient(135deg,#1c2229,#171d24)':`linear-gradient(${customerSurface.canvas},${customerSurface.canvas})`;
