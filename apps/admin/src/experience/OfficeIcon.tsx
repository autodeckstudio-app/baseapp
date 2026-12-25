import { monogramSvg } from "@autodeck/ui/theme";

// The page icons and the few signs of the Office frame: one line weight, drawn for this app. Today carries our own monogram.
const PATHS = {
  cars: '<path d="M4 17.5v-5l2.2-4.6A2 2 0 0 1 8 6.8h8a2 2 0 0 1 1.8 1.1L20 12.5v5a1 1 0 0 1-1 1h-1.5a1 1 0 0 1-1-1V17h-9v.5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM4 12.5h16M7.5 14.8h.01M16.5 14.8h.01"/>',
  people: '<circle cx="9" cy="8.5" r="3.5"/><path d="M2.8 19.5a6.2 6.2 0 0 1 12.4 0M16 5.3a3.5 3.5 0 0 1 0 6.4M18 14.3a6 6 0 0 1 3.2 5.2"/>',
  money: '<path d="M7 4.5h10M7 9h10M8 4.5c6 0 7 9 0 9H7l7.5 6.5"/>',
  shop: '<path d="M4 9.5 5.5 4h13L20 9.5M5 11.5V20h14v-8.5M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0M9.5 20v-5h5v5"/>',
  find: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  back: '<path d="m15 5-7 7 7 7"/>',
  next: '<path d="m9 5 7 7-7 7"/>',
  star: '<path d="m12 4 2.4 5.1 5.6.7-4.1 3.8 1.1 5.6-5-2.8-5 2.8 1.1-5.6L4 9.8l5.6-.7z" fill="currentColor"/>',
  you: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>',
} as const;
export type OfficeIconName = keyof typeof PATHS | "monogram";

export function OfficeIcon({ name, size = 24 }: { name: OfficeIconName; size?: number }) {
  if (name === "monogram") return <span aria-hidden="true" className="of-mono" dangerouslySetInnerHTML={{ __html: monogramSvg("currentColor", 28) }} />;
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: PATHS[name] }} />;
}
