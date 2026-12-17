import { ADMIN_APPROVAL_REVIEW_ENABLED } from "../lib/backend-features";
import type { IconName } from "@autodeck/ui/theme";
// Admin navigation: one source for the sidebar, phone bottom bar and Menu sheet.
// Sidebar and More sheet: sections ordered by daily use. Studio-role staff only see sections with office:false links.
export type NavLink = { href: string; label: string; office: boolean };
const L = (href: string, label: string, office = true): NavLink => ({ href, label, office });
// Five groups in plain words (owner, 3 Dec 2026): Today, Cars, People, Money, Set up.
export const SECTIONS: { group: string; key: string; label: string; icon: IconName; links: NavLink[] }[] = [
  { group: "Daily", key: "today", label: "Today", icon: "home", links: [L("/dashboard", "Dashboard")] },
  { group: "Daily", key: "floor", label: "Cars", icon: "wrench", links: [L("/coming-in", "Coming in"), L("/jobs", "On the floor", false), L("/bookings", "Bookings", false), L("/garage-prices", "Garage quotes"), L("/service-quotes", "Service quotes"), L("/pickups", "Pickup and drop"), L("/vehicles", "Car records")] },
  { group: "Daily", key: "people", label: "People", icon: "users", links: [L("/customers", "Customers"), L("/staff", "Staff"), L("/messages", "Messages"), L("/attendance", "Attendance", false), L("/papers", "Documents"), ...(ADMIN_APPROVAL_REVIEW_ENABLED ? [L("/office-requests", "Staff requests")] : []), L("/memberships", "Memberships"), L("/reviews", "Reviews")] },
  { group: "Daily", key: "money", label: "Money", icon: "payments", links: [L("/invoices", "Bills"), L("/payments", "Payments"), L("/expenses", "Expenses"), L("/daily-close", "Day close"), L("/reports", "Reports"), L("/price-changes", "Price changes"), L("/store-orders", "Store orders")] },
  { group: "Set up", key: "setup", label: "Set up", icon: "services", links: [L("/services", "Services and prices"), L("/inventory", "Stock"), L("/studio", "Studio setup"), L("/stories", "Stories"), L("/offers", "Offers"), L("/store", "Store"), L("/cars", "Cars for sale"), L("/audit", "Audit log")] },
];

// Phone bottom bar: four groups plus Menu. A group lights up for any page inside it.
const phone = (key: string) => { const s = SECTIONS.find((x) => x.key === key)!; return { key: s.key, label: s.label, icon: s.icon, links: s.links, office: s.links.every((l) => l.office) }; };
export const GROUPS = (["today", "floor", "people", "money"] as const).map(phone);
export const MORE_LINKS = SECTIONS.find((s) => s.key === "setup")!.links.map(({ href, label }) => ({ href, label }));
