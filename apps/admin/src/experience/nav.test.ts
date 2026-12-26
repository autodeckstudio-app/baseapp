import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SECTIONS, hrefsOf } from "./nav";
import { existsSync } from "node:fs";

const appDir = join(__dirname, "../app/(admin)");
/** Pages kept in the code but taken off every menu (owner, 20 Oct): Gallery. Quotes is back on the menu (owner, 13 Dec). */
const RETIRED = ["/gallery"];
/** Role-only page: reached through homeFor("accountant"), deliberately on no staff menu. */
const ROLE_ONLY = ["/accountant", "/menu"]; // /menu lists every page; it is the Menu tab itself.
/** Old addresses that only forward to where the page moved. */
const FORWARDS = ["/coming-in", "/attendance", "/messages", "/expenses", "/daily-close", "/inventory", "/store-orders", "/counter-sale", "/stories", "/memberships", "/price-changes", "/service-quotes"];
const routes = readdirSync(appDir).filter((n) => statSync(join(appDir, n)).isDirectory()).map((n) => `/${n}`).filter((r) => !RETIRED.includes(r) && !ROLE_ONLY.includes(r) && !FORWARDS.includes(r));

import { ADMIN_APPROVAL_REVIEW_ENABLED } from "../lib/backend-features";
describe("admin navigation", () => {
  const reachable = new Set([...SECTIONS.flatMap((s) => s.links.flatMap(hrefsOf))]);
  it("every page in the app is reachable from the menu (no URL-only pages)", () => {
    // /office-requests stays off every menu while its backend flag is false (same rule as the accountant page).
    expect(routes.filter((r) => !reachable.has(r) && !(r === "/office-requests" && !ADMIN_APPROVAL_REVIEW_ENABLED))).toEqual([]);
  });
  it("every menu link points at a real page", () => {
    expect([...reachable].filter((h) => !existsSync(join(appDir, h, "page.tsx")))).toEqual([]);
  });
});

describe("retired pages", () => { it("Gallery is on no menu", () => { expect([...SECTIONS.flatMap((s) => s.links.map((l) => l.href))]).not.toContain("/gallery"); }); });

import { readFileSync } from "node:fs";
describe("five icons (owner, 24 Dec 2026)", () => {
  it("are the same five on a computer and on a phone, in this order", () => {
    expect(SECTIONS.map((x) => x.label)).toEqual(["Today", "Cars", "People", "Money", "Shop"]);
  });
  it("a side panel closes when the route changes", () => {
    expect(readFileSync(join(__dirname, "StaffShell.tsx"), "utf8")).toContain("setOpen(null); }, [pathname])");
  });
});

describe("accountant page", () => { it("is on no staff menu", () => { expect([...SECTIONS.flatMap((s) => s.links.map((l) => l.href))]).not.toContain("/accountant"); }); });

describe("compact menu (owner, 23 Dec 2026)", () => {
  it("has 16 items, and each merged page lights up its item", () => {
    expect(SECTIONS.flatMap((s) => s.links)).toHaveLength(16);
    const owner = (h: string) => SECTIONS.flatMap((s) => s.links).find((l) => hrefsOf(l).includes(h))?.label;
    expect(owner("/bookings")).toBe("Bookings");
    expect(owner("/orders")).toBe("Orders");
    expect(owner("/garage-prices")).toBe("Quotes");
    expect(owner("/papers")).toBe("Car records");
    expect(owner("/staff")).toBe("Team");
    expect(owner("/invoices/past")).toBe("Money");
    expect(owner("/reports")).toBe("Money");
    expect(owner("/audit")).toBe("Studio");
    expect(owner("/offers")).toBe("Home and Club");
    expect(owner("/store")).toBe("Store");
  });
});
