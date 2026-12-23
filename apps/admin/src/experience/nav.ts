import { ADMIN_APPROVAL_REVIEW_ENABLED } from "../lib/backend-features";
import type { IconName } from "@autodeck/ui/theme";
// Admin navigation: one source for the sidebar, phone bottom bar and Menu sheet.
// Sidebar and More sheet: sections ordered by daily use. Studio-role staff only see sections with office:false links.
export type NavView = { href: string; label: string };
/** One menu item. `views` are pages merged into it (owner, 23 Dec 2026): they show as a small switch at the top of the page, and every old address still opens. */
export type NavLink = { href: string; label: string; office: boolean; views?: NavView[] };
const L = (href: string, label: string, office = true, views?: NavView[]): NavLink => ({ href, label, office, ...(views ? { views } : {}) });
const V = (href: string, label: string): NavView => ({ href, label });
// Five groups in plain words (owner, 3 Dec 2026): Today, Cars, People, Money, Set up.
// Compacted 23 Dec 2026 (owner approved): 31 menu items became 22.
export const SECTIONS: { group: string; key: string; label: string; icon: IconName; links: NavLink[] }[] = [
  { group: "Daily", key: "today", label: "Today", icon: "home", links: [L("/dashboard", "Dashboard", true, ADMIN_APPROVAL_REVIEW_ENABLED ? [V("/dashboard", "Today"), V("/office-requests", "Staff requests")] : undefined)] },
  { group: "Daily", key: "floor", label: "Cars", icon: "wrench", links: [L("/coming-in", "Bookings", true, [V("/coming-in", "Coming in"), V("/bookings", "All bookings")]), L("/jobs", "On the floor", false), L("/garage-prices", "Quotes", true, [V("/garage-prices", "Garage"), V("/service-quotes", "Service")]), L("/pickups", "Pickup and drop"), L("/vehicles", "Car records", true, [V("/vehicles", "Cars"), V("/papers", "Documents")])] },
  { group: "Daily", key: "people", label: "People", icon: "users", links: [L("/customers", "Customers"), L("/staff", "Staff", true, [V("/staff", "Team"), V("/attendance", "Attendance")]), L("/messages", "Messages"), L("/memberships", "Memberships"), L("/reviews", "Reviews")] },
  { group: "Daily", key: "money", label: "Money", icon: "payments", links: [L("/invoices", "Bills", true, [V("/invoices", "Bills"), V("/invoices/past", "Past bills")]), L("/payments", "Payments"), L("/expenses", "Expenses"), L("/daily-close", "Reports", true, [V("/daily-close", "Day"), V("/reports", "Month")])] },
  { group: "Set up", key: "setup", label: "Set up", icon: "services", links: [L("/services", "Services and prices"), L("/inventory", "Stock"), L("/studio", "Studio setup"), L("/offers", "Promotions", true, [V("/offers", "Offers"), V("/stories", "Stories")]), L("/store", "Store", true, [V("/store", "Products"), V("/store-orders", "Orders"), V("/counter-sale", "Sell")]), L("/cars", "Cars for sale"), L("/audit", "Audit log", true, [V("/audit", "All changes"), V("/price-changes", "Price changes")])] },
];

/** Every address a menu item covers: its own and its merged views. */
export const hrefsOf = (l: NavLink): string[] => [l.href, ...(l.views ?? []).map((v) => v.href)];

// Phone bottom bar: four groups plus Menu. A group lights up for any page inside it.
const phone = (key: string) => { const s = SECTIONS.find((x) => x.key === key)!; return { key: s.key, label: s.label, icon: s.icon, links: s.links, office: s.links.every((l) => l.office) }; };
export const GROUPS = (["today", "floor", "people", "money"] as const).map(phone);
export const MORE_LINKS = SECTIONS.find((s) => s.key === "setup")!.links.map(({ href, label }) => ({ href, label }));
