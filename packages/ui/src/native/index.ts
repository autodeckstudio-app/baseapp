// Experience primitives for the AutoDeck mobile app (spec §4). Web
// equivalents live in apps/admin/src/experience.
export { ExperienceThemeProvider, AutoExperienceThemeProvider, useAutoThemeName, useExperienceTheme, type ExperienceTheme } from "./ThemeContext.js";
export { Glass, type GlassProps, type GlassTone } from "./Glass.js";
export { Ambient } from "./Ambient.js";
export { Icon } from "./Icon.js";
export { PillTabBar } from "./PillTabBar.js";
export { Logo } from "./Logo.js";
export { Monogram } from "./Monogram.js";
export { AuthCard, AuthButton } from "./AuthCard.js";
export { installWebFonts } from "./webFonts.js";

export { FadeImage } from "./FadeImage.js";
export { FadeUp } from "./FadeUp.js";
export { onTabPressed, emitTabPressed } from "./tabBus.js";

export {LiquidGlass,useReduceTransparency} from "./LiquidGlass.js";
export {LiquidAmbient} from "./LiquidAmbient.js";
export { OfflineBanner, useOnline } from "./OfflineBanner.js";
export { PickRow, type PickOption } from "./PickRow.js";
export { glassPane } from "./glass-pane.js";
export { NavLamp, NAV_BAR, navGlass } from "./NavLamp.js";
export { WarrantyCard, type WarrantyCardProps } from "./WarrantyCard.js";
