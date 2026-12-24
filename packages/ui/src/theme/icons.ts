// Rounded line icon set (24x24, 2 stroke, Lucide-style geometry). Active icons get a soft tinted fill. Pure strings so web and native share it.
// `filled` variants are used for the active tab.
export type IconName =
  | "home" | "services" | "bookings" | "garage" | "profile" | "wash" | "ceramic" | "coating" | "ppf" | "tint" | "inspect"
  | "search" | "wrench" | "check" | "star" | "pin" | "club" | "bell" | "users" | "plus" | "calendar" | "car" | "tools" | "shield" | "dot" | "close"
  | "bay" | "break" | "check-in" | "check-out" | "detailing" | "invoice" | "membership" | "notifications" | "payments" | "photos" | "pickup" | "ppf-film" | "settings" | "walk-in" | "window-tint" | "phone" | "chat" | "menu" | "gift" | "sun" | "moon"
  | "today" | "floor" | "find" | "me" | "more" | "back" | "message";

import { DUOTONE, DUOTONE_ALIAS } from "./glyphs.js";

const P: Partial<Record<IconName, string>> = {
  today: '<path d="M4 6.5h2M10 6.5h10M4 12h2M10 12h10M4 17.5h2M10 17.5h10"/>',
  floor: '<rect x="3.5" y="4" width="17" height="16" rx="2.5"/><path d="M9.2 4v9M14.8 4v9M3.5 16.5h17"/>',
  find: '<path d="M4 8.5V6a2 2 0 0 1 2-2h2.5M15.5 4H18a2 2 0 0 1 2 2v2.5M20 15.5V18a2 2 0 0 1-2 2h-2.5M8.5 20H6a2 2 0 0 1-2-2v-2.5"/><circle cx="11.5" cy="11.5" r="3"/><path d="m14 14 2.2 2.2"/>',
  me: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>',
  more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>',
  back: '<path d="m14 6-6 6 6 6"/>',
  message: '<path d="M4 5.5h16v11H10l-4.5 3.5v-3.5H4z"/>',
  phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.58 2.81.7A2 2 0 0 1 22 16.92z"/>',
  chat: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22z"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h10"/>',
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8s1-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  home: '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  services: '<rect x="4" y="4" width="6" height="6" rx="1.5"/><rect x="14" y="4" width="6" height="6" rx="1.5"/><rect x="4" y="14" width="6" height="6" rx="1.5"/><rect x="14" y="14" width="6" height="6" rx="1.5"/>',
  bookings: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="m9 16 2 2 4-4"/>',
  garage: '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>',
  profile: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  wash: '<path d="M12 3.5s6 6.2 6 10.5a6 6 0 0 1-12 0c0-4.3 6-10.5 6-10.5z"/><path d="M9.5 14.5a2.5 2.5 0 0 0 2.5 2.5"/>',
  ceramic: '<path d="M12 3l7.5 3v5.5c0 4.5-3.2 8-7.5 9.5-4.3-1.5-7.5-5-7.5-9.5V6z"/><path d="M9 12l2 2 4-4"/>',
  coating: '<path d="M12 3l7.5 3v5.5c0 4.5-3.2 8-7.5 9.5-4.3-1.5-7.5-5-7.5-9.5V6z"/><path d="M9 12l2 2 4-4"/>',
  ppf: '<rect x="3" y="6" width="18" height="12" rx="2.5"/><path d="M7 10h6M7 14h10"/>',
  tint: '<rect x="4" y="3" width="16" height="18" rx="2.5"/><path d="M4 12h16M9 3l-3 9M14 3l-3 9"/>',
  inspect: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/><path d="M8 10.5l2 2 3-3.5"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/>',
  wrench: '<path d="M14.5 6.5a4 4 0 0 0 4.8 5.2L10 21a2.1 2.1 0 0 1-3-3l9.3-9.3"/><path d="M14.5 6.5 17 4"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.8 2.8L16 9.5"/>',
  star: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8 6.8 19.6l1-5.8L3.5 9.7l5.9-.8z"/>',
  pin: '<path d="M12 21s7-6.1 7-11.5A7 7 0 0 0 5 9.5C5 14.9 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  club: '<path d="M7 4h10l4 5-9 11L3 9z"/><path d="M3 9h18M9.5 4 12 9l2.5-5M12 9v11"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  users: '<circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 20c.6-3.5 3.2-5.5 6.5-5.5s5.9 2 6.5 5.5"/><path d="M16 5.2a3.5 3.5 0 0 1 0 6.6M18 14.8c1.9.8 3.1 2.6 3.5 5.2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  calendar: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
  car: '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>',
  tools: '<path d="M14.5 6.5a4 4 0 0 0 4.8 5.2L10 21a2.1 2.1 0 0 1-3-3l9.3-9.3"/>',
  shield: '<path d="M12 3l7.5 3v5.5c0 4.5-3.2 8-7.5 9.5-4.3-1.5-7.5-5-7.5-9.5V6z"/>',
  dot: '<circle cx="12" cy="12" r="4"/>',
};

const FILLABLE: IconName[] = ["home", "services", "bookings", "garage", "profile", "star", "calendar", "car", "users", "bell", "club", "tools", "wrench", "shield", "pin", "check", "search"];

export const DUO_VIEWBOX = "2 2 60 60";
/** Duotone glyph markup for a name, or null when the name only has a line icon. */
export function duotoneInner(name: IconName): string | null {
  return DUOTONE[name] ?? DUOTONE[DUOTONE_ALIAS[name] ?? ""] ?? null;
}
export function iconInner(name: IconName): string { return duotoneInner(name) ?? P[name] ?? ""; }
export function iconMarkup(name: IconName, color: string, size = 24, filled = false): string {
  const duo = duotoneInner(name);
  if (duo) return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${DUO_VIEWBOX}">${duo}</svg>`;
  const fill = filled && FILLABLE.includes(name) ? color : "none";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill}" fill-opacity="${fill === "none" ? 0 : 0.22}" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${P[name] ?? ""}</svg>`;
}
export function iconDataUri(name: IconName, color: string, size = 24, filled = false): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(iconMarkup(name, color, size, filled))}`;
}
export function isFillable(name: IconName): boolean { return FILLABLE.includes(name); }

/** Draws a two-tone glyph in one ink, the current text colour (consistency audit, 15 Dec 2026: one line-icon look). */
export function oneInkGlyph(svg: string): string { return svg.replace(/#EC8638|#2E2E33/gi, "currentColor"); }
