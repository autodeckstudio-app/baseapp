// Option counts and lowest real prices for the Services landing. Pure, so it can be tested without the web view.
import type { Home, MenuService } from "./model";

const rupees = (s: string) => { const n = Number(s.replace(/[^0-9]/g, "")); return /₹/.test(s) && n > 0 ? n : null; };

/** Count of bookable options in an area and the lowest real price. Quotes never count as a price. */
export function homeSummary(services: MenuService[], price: (s: MenuService) => string, home: Home): { count: number; from: string | null } {
  const list = services.filter((s) => s.active && s.customerMenu.home === home);
  let best: { n: number; text: string } | null = null;
  for (const s of list) { const t = price(s); const n = rupees(t); if (n !== null && (!best || n < best.n)) best = { n, text: t.replace(/^From /i, "") }; }
  return { count: list.length, from: best ? best.text : null };
}
export function summaryLine(s: { count: number; from: string | null }): string {
  if (!s.count) return "Ask us";
  const options = `${s.count} option${s.count === 1 ? "" : "s"}`;
  return s.from ? `${options} · from ${s.from}` : `${options} · priced after a look`;
}
