import { ADMIN_APPROVAL_REVIEW_ENABLED } from "../lib/backend-features";
import type { OfficeIconName } from "./OfficeIcon";
// Office navigation: five icons, the same on a computer and on a phone (owner, 24 Dec 2026).
// Every page sits under one of them, and Find lists them all.
export type NavView = { href: string; label: string };
/** One menu item. `views` are pages merged into it (owner, 23 Dec 2026): they show as a small switch at the top of the page, and every old address still opens. */
export type NavLink = { href: string; label: string; office: boolean; views?: NavView[] };
const L = (href: string, label: string, office = true, views?: NavView[]): NavLink => ({ href, label, office, ...(views ? { views } : {}) });
const V = (href: string, label: string): NavView => ({ href, label });
// Today, Cars, People, Money and Shop. Shop holds what customers see and how the studio is set up.
export const SECTIONS: { key: string; label: string; icon: OfficeIconName; links: NavLink[] }[] = [
  { key: "today", label: "Today", icon: "today", links: [L("/dashboard", "Dashboard", true, ADMIN_APPROVAL_REVIEW_ENABLED ? [V("/dashboard", "Today"), V("/office-requests", "Staff requests")] : undefined)] },
  { key: "floor", label: "Cars", icon: "cars", links: [L("/coming-in", "Bookings", true, [V("/coming-in", "Coming in"), V("/bookings", "All bookings")]), L("/jobs", "On the floor", false), L("/garage-prices", "Quotes", true, [V("/garage-prices", "Garage"), V("/service-quotes", "Service")]), L("/pickups", "Pickup and drop"), L("/vehicles", "Car records", true, [V("/vehicles", "Cars"), V("/papers", "Documents")])] },
  { key: "people", label: "People", icon: "people", links: [L("/customers", "Customers"), L("/staff", "Staff", true, [V("/staff", "Team"), V("/attendance", "Attendance")]), L("/messages", "Messages"), L("/memberships", "Memberships"), L("/reviews", "Reviews")] },
  { key: "money", label: "Money", icon: "money", links: [L("/invoices", "Bills", true, [V("/invoices", "Bills"), V("/invoices/past", "Past bills")]), L("/payments", "Payments"), L("/expenses", "Expenses"), L("/daily-close", "Reports", true, [V("/daily-close", "Day"), V("/reports", "Month")])] },
  { key: "shop", label: "Shop", icon: "shop", links: [L("/services", "Services and prices"), L("/inventory", "Stock"), L("/studio", "Studio setup"), L("/offers", "Promotions", true, [V("/offers", "Offers"), V("/stories", "Stories")]), L("/store", "Store", true, [V("/store", "Products"), V("/store-orders", "Orders"), V("/counter-sale", "Sell")]), L("/cars", "Cars for sale"), L("/audit", "Audit log", true, [V("/audit", "All changes"), V("/price-changes", "Price changes")])] },
];

/** Every address a menu item covers: its own and its merged views. */
export const hrefsOf = (l: NavLink): string[] => [l.href, ...(l.views ?? []).map((v) => v.href)];

const covers = (pathname: string, href: string): boolean => pathname === href || pathname.startsWith(`${href}/`);
/** A menu item is open on its own page and on any page merged into it. */
export const itemActive = (pathname: string, l: NavLink): boolean => hrefsOf(l).some((h) => covers(pathname, h));
/** The merged view showing now: the longest matching address wins (/invoices/past over /invoices). */
export const activeView = (pathname: string, l: NavLink): string | undefined =>
  (l.views ?? []).filter((v) => covers(pathname, v.href)).sort((a, b) => b.href.length - a.href.length)[0]?.href;
