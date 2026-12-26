// Search (phase 6 design): one box for services, store items and the app's own pages.
// Runs on the phone over lists the app already loads; nothing extra is sent anywhere.
import { correctedQuery } from "@autodeck/core";

export type SearchKind = "service" | "store" | "page";
export interface SearchItem { kind: SearchKind; id: string; title: string; detail: string; words: string; href: string }

/** App pages people look for by name. */
export const APP_PAGES: SearchItem[] = [
  { kind: "page", id: "bookings", title: "Bookings", detail: "Visits, bills and history", words: "visit bill invoice receipt history booking", href: "/(tabs)/bookings" },
  { kind: "page", id: "quotes", title: "Your quotes", detail: "Garage quotes to answer", words: "quote estimate garage repair approve", href: "/(tabs)/quotes" },
  { kind: "page", id: "club", title: "Club", detail: "Wash plans", words: "club membership plan washes subscription", href: "/(tabs)/membership" },
  { kind: "page", id: "gifts", title: "Gifts and offers", detail: "Give a service, or see what is on", words: "gift voucher code present offer deal discount promo", href: "/(tabs)/gifts" },
  { kind: "page", id: "store", title: "Store", detail: "Scents, tees and mods", words: "store shop buy merch scent tee mod", href: "/(tabs)/store" },
  { kind: "page", id: "store-orders", title: "Store orders", detail: "Track and collect", words: "order store collect delivery", href: "/(tabs)/store/orders" },
  { kind: "page", id: "cars", title: "My cars", detail: "Your cars and papers", words: "car vehicle papers insurance puc rc", href: "/(tabs)/garage" },
  { kind: "page", id: "garage", title: "Repair", detail: "Tell us what feels wrong", words: "garage repair check-up inspection mechanic brakes service", href: "/(tabs)/repairs" },
  { kind: "page", id: "messages", title: "Messages", detail: "Talk to the office", words: "message chat office contact talk", href: "/(tabs)/messages" },
  { kind: "page", id: "help", title: "Help", detail: "Call, WhatsApp or ask", words: "help call whatsapp support problem", href: "/(tabs)/help" },
  { kind: "page", id: "settings", title: "Settings", detail: "Alerts, sign out", words: "settings notifications alerts sign out logout delete account", href: "/(tabs)/settings" },
  { kind: "page", id: "licence", title: "Driving licence", detail: "Your private photo", words: "driving licence license dl photo document", href: "/(tabs)/licence" },
  { kind: "page", id: "you", title: "You", detail: "Your name, photo and bills", words: "profile account name photo you", href: "/(tabs)/profile" },
  { kind: "page", id: "studio", title: "The studio", detail: "Where we are and opening hours", words: "studio address location map hours timing", href: "/(tabs)/studio" },
];

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();

/** Every word typed must appear; titles that start with the query rank first. At most 30 results. */
export function searchItems(items: SearchItem[], query: string): SearchItem[] {
  const q = norm(query);
  if (q.length < 2) return [];
  const words = q.split(" ");
  const scored: { item: SearchItem; score: number }[] = [];
  for (const item of items) {
    const title = norm(item.title);
    const hay = `${title} ${norm(item.detail)} ${norm(item.words)}`;
    if (!words.every((w) => hay.includes(w))) continue;
    const score = title.startsWith(q) ? 0 : title.includes(q) ? 1 : words.every((w) => title.includes(w)) ? 2 : 3;
    scored.push({ item, score });
  }
  const order: Record<SearchKind, number> = { service: 0, store: 1, page: 2 };
  return scored.sort((a, b) => a.score - b.score || order[a.item.kind] - order[b.item.kind] || a.item.title.localeCompare(b.item.title)).slice(0, 30).map((s) => s.item);
}

/** The same search, but when nothing matches a small spelling mistake is corrected and `showing` says which words were used. */
export function forgivingSearch(items: SearchItem[], query: string): { results: SearchItem[]; showing: string | null } {
  const results = searchItems(items, query);
  if (results.length || norm(query).length < 2) return { results, showing: null };
  const fixed = correctedQuery(query, items.flatMap((i) => [i.title, i.detail, i.words]));
  if (!fixed) return { results, showing: null };
  const again = searchItems(items, fixed);
  return again.length ? { results: again, showing: fixed } : { results, showing: null };
}
