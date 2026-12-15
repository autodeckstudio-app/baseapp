import { DUO_VIEWBOX, duotoneInner, iconInner, iconMarkup, type IconName } from "@autodeck/ui/theme";

const oneInk = (svg: string) => svg.replace(/#EC8638|#2E2E33/gi, "currentColor");

export function Icon({ name, size = 20, color = "currentColor", uid = "" }: { name: IconName; size?: number; color?: string; uid?: string }) {
  const inner = (n: IconName) => (uid ? iconInner(n).split(`#m${n}`).join(`#m${n}${uid}`).split(`id="m${n}"`).join(`id="m${n}${uid}"`) : iconInner(n));
  void iconMarkup;
  // One line-icon look (consistency audit, 15 Dec 2026): the two-tone glyphs draw in a single ink, the text colour,
  // so the tab bar, rail and Menu sheet match and nothing reads as an emoji.
  if (duotoneInner(name)) return <svg aria-hidden="true" width={size} height={size} viewBox={DUO_VIEWBOX} style={{ color }} dangerouslySetInnerHTML={{ __html: oneInk(inner(name)) }} />;
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: inner(name) }} />
  );
}
