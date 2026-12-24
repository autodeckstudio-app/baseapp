// Emits the theme's CSS custom properties from the TS tokens, so the web
// stylesheet and the native primitives read one source of truth.
import { floor, themeStylesheet } from "@autodeck/ui/theme";

/** The staff look (light grey, white cards, black button) is one set of colours for the Team and Office apps. */
const OFFICE = `:root{--of-ground:${floor.ground};--of-card:${floor.card};--of-ink:${floor.ink};--of-on-ink:${floor.onInk};--of-soft:${floor.soft};--of-line:${floor.line};--of-edge:${floor.panelEdge};--of-choice:${floor.choiceEdge};--of-field:${floor.fieldEdge};--of-act:${floor.link};--of-ember:${floor.studio};--of-late:${floor.late};--of-ok:${floor.done};--of-track:${floor.track};--of-sheet:${floor.sheet}}`;

export function ThemeStyle() {
  return <style id="autodeck-theme" dangerouslySetInnerHTML={{ __html: themeStylesheet() + OFFICE }} />;
}
