/**
 * Launch step 1.7: the full walk at 360px.
 *
 * Signs in as a customer, a floor staff member and the office, opens every screen
 * that needs no extra input, and records per screen: console errors, failed
 * backend calls, endless loading and sideways scroll. All problems are listed in
 * one failure, so a single run names every screen that needs a fix.
 */
import { existsSync, readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { test, expect, expectSettled, signInEmulatorGoogle, type Problems } from "./fixtures";
import { URLS } from "../playwright.config";

type Seed = {
  users: Record<"admin" | "staff" | "customerA", { email: string; name: string }>;
  scenarioA: { bookingId: string; jobId: string };
};
const SEED_FILE = process.env["QA_SEED_FILE"] ?? "qa/.seed.json";
const seed: Seed = existsSync(SEED_FILE) ? JSON.parse(readFileSync(SEED_FILE, "utf8")) : ({ users: {}, scenarioA: {} } as unknown as Seed);

test.skip(!existsSync(SEED_FILE), "no ZZ-QA seed: run through pnpm qa so the emulators are seeded first");
test.use({ viewport: { width: 360, height: 780 } });

export const CUSTOMER_SCREENS = [
  "/", "/bookings", "/garage", "/cars", "/catalogue", "/profile", "/settings", "/notifications", "/messages",
  "/offers", "/search", "/help", "/studio", "/gifts", "/membership", "/membership/current", "/membership/history",
  "/membership/usage", "/quotes", "/repairs", "/checkup", "/garage/history", "/garage/add", "/visit",
  "/quote-request", "/store", "/store/bag", "/store/orders", "/services", "/shop", "/sell",
];
export const STUDIO_SCREENS = [
  "/", "/bays", "/walkin", "/lookup", "/account", "/alerts", "/calendar", "/estimates", "/expected",
  "/gift-check", "/memberships", "/pickups", "/service-quotes", "/store-orders",
];
export const ADMIN_SCREENS = [
  "/dashboard", "/menu", "/bookings", "/jobs", "/coming-in", "/customers", "/cars", "/vehicles", "/payments",
  "/invoices", "/invoices/past", "/daily-close", "/expenses", "/reports", "/memberships", "/offers", "/services",
  "/garage-prices", "/price-changes", "/service-quotes", "/office-requests", "/papers", "/messages", "/reviews",
  "/pickups", "/inventory", "/store", "/store-orders", "/stories", "/studio", "/staff", "/attendance", "/audit",
];

/** Opens each screen and returns one line per problem found. */
async function walk(page: Page, problems: Problems, base: string, paths: string[]): Promise<string[]> {
  const found: string[] = [];
  // Each line is printed as found, so the CI log names every screen even if the job is cut off before the report.
  const note = (line: string) => {
    found.push(line);
    console.log(`WALK-PROBLEM ${base}${line}`);
  };
  // A browser "Failed to load resource" line has no address: keep the failing address beside it.
  const bad: string[] = [];
  page.on("response", (r) => {
    if (r.status() >= 400) bad.push(`${r.status()} ${r.request().method()} ${r.url().replace(/\?.*$/, "")}`);
  });
  // Warm-up: the first screen after sign-in opens the page's first database connection, and on a busy CI
  // runner that first attempt to the emulator can time out once and log "Could not reach Cloud Firestore
  // backend" before the SDK reconnects. Open the first screen once untimed, then walk every screen from
  // the start; a connection that stays down still fails the walk on the second visit.
  if (paths[0]) {
    await page.goto(`${base}${paths[0]}`);
    await expectSettled(page, 15_000).catch(() => {});
    await page.waitForTimeout(1_000);
  }
  for (const path of paths) {
    bad.length = 0;
    problems.console.length = 0;
    problems.network.length = 0;
    await page.goto(`${base}${path}`);
    try {
      await expectSettled(page, 15_000);
    } catch (e) {
      note(`${path}: still loading (${String((e as Error).message).slice(0, 160)})`);
    }
    await page.waitForTimeout(400);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth);
    if (wide > 361) note(`${path}: page is ${wide}px wide at 360px (sideways scroll)`);
    // ERR_TUNNEL_CONNECTION_FAILED comes only from a sandbox proxy that blocks a host (it cannot happen on a phone or in CI).
    const real = (line: string) => !line.includes("ERR_TUNNEL_CONNECTION_FAILED");
    for (const c of problems.console.filter(real)) note(`${path}: console: ${c}`);
    for (const n of problems.network.filter(real)) note(`${path}: network: ${n}`);
    for (const b of bad.filter(real)) note(`${path}: response: ${b}`);
  }
  return found;
}

test.describe("360px walk", () => {
  test.skip(({ isMobile }) => !isMobile, "phone project only");
  // A walk failure is a real finding, not a flake: no retry, and a cap that keeps the CI job well inside its limit.
  test.describe.configure({ retries: 0 });
  test.setTimeout(6 * 60_000);

  test("Customer: every screen is clean at 360px", async ({ page, problems }) => {
    await page.goto(URLS.customer);
    await signInEmulatorGoogle(page, () => page.getByRole("button", { name: /google/i }).first().click(), seed.users.customerA.email, seed.users.customerA.name);
    await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30_000 });
    const found = await walk(page, problems, URLS.customer, [...CUSTOMER_SCREENS, `/bookings/${seed.scenarioA.bookingId}`]);
    expect(found, found.join("\n")).toEqual([]);
  });

  test("Studio: every screen is clean at 360px", async ({ page, problems }) => {
    await page.goto(URLS.studio);
    await signInEmulatorGoogle(page, () => page.getByRole("button", { name: /google/i }).first().click(), seed.users.staff.email, seed.users.staff.name);
    await page.waitForTimeout(2_000);
    const found = await walk(page, problems, URLS.studio, [...STUDIO_SCREENS, `/jobs/${seed.scenarioA.jobId}`]);
    expect(found, found.join("\n")).toEqual([]);
  });

  test("Admin: every screen is clean at 360px", async ({ page, problems }) => {
    await page.goto(`${URLS.admin}/login`);
    await signInEmulatorGoogle(page, () => page.getByRole("button", { name: /google/i }).first().click(), seed.users.admin.email, seed.users.admin.name);
    await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30_000 });
    const found = await walk(page, problems, URLS.admin, [...ADMIN_SCREENS, `/jobs/${seed.scenarioA.jobId}`, `/bookings/${seed.scenarioA.bookingId}`]);
    expect(found, found.join("\n")).toEqual([]);
  });
});
