/**
 * Fingers on a phone, with real touch events at 360px: the navigation is always there, a side swipe opens the
 * tab beside it, a pop-up closes when dragged down, and pulling down at the top loads the page again.
 */
import { existsSync, readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { test, expect, signInEmulatorGoogle, signInStudioPin } from "./fixtures";
import { URLS } from "../playwright.config";

type Seed = { users: Record<"admin" | "customerA", { email: string; name: string }>; staffPin: { phone: string; pin: string }; scenarioA: { jobId: string } };
const SEED_FILE = process.env["QA_SEED_FILE"] ?? "qa/.seed.json";
const seed = (existsSync(SEED_FILE) ? JSON.parse(readFileSync(SEED_FILE, "utf8")) : { users: {}, staffPin: {}, scenarioA: {} }) as Seed;

test.skip(!existsSync(SEED_FILE), "no ZZ-QA seed: run through pnpm qa so the emulators are seeded first");
test.skip(({ isMobile }) => !isMobile, "touch is a phone matter");
test.use({ viewport: { width: 360, height: 740 }, hasTouch: true });

type Point = readonly [x: number, y: number];
async function drag(page: Page, from: Point, to: Point, midway?: () => Promise<unknown>): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  const send = (type: "touchStart" | "touchMove" | "touchEnd", at?: Point) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: at ? [{ x: at[0], y: at[1] }] : [] });
  await send("touchStart", from);
  for (let i = 1; i <= 10; i++) {
    await send("touchMove", [from[0] + ((to[0] - from[0]) * i) / 10, from[1] + ((to[1] - from[1]) * i) / 10]);
    await page.waitForTimeout(16);
    if (i === 4) await midway?.();
  }
  await send("touchEnd");
  await cdp.detach();
}
const LEFT = [[300, 560], [80, 565]] as const, RIGHT = [[80, 560], [300, 565]] as const;
const chosen = (page: Page, name: string) => expect(page.locator("[data-tabs] [aria-current]:visible").filter({ hasText: new RegExp(`^${name}$`) })).toBeVisible();
/** One pull reloads the page once, also when what is under the finger is replaced meanwhile, as when a list arrives. */
async function pullReloads(page: Page, replaced = false): Promise<void> {
  const again = page.waitForEvent("load", { timeout: 20_000 });
  await drag(page, [180, 250], [180, 420], replaced ? () => page.evaluate(() => {
    const old = document.elementFromPoint(180, 250);
    old?.replaceWith(old.cloneNode(true));
  }) : undefined);
  await again;
}

test("Customer: the navigation stays, and tabs move with a swipe", async ({ page }) => {
  await page.goto(`${URLS.customer}/`);
  await signInEmulatorGoogle(page, () => page.getByRole("button", { name: /google/i }).first().click(), seed.users.customerA.email, seed.users.customerA.name);
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30_000 });
  const nav = page.getByLabel("My cars", { exact: true }).last();
  await page.goto(`${URLS.customer}/garage/zzqa-car-a`);
  await chosen(page, "Overview");
  await expect(nav).toBeVisible();
  await drag(page, ...LEFT);
  await chosen(page, "Protection");
  await drag(page, ...RIGHT);
  await chosen(page, "Overview");
  // A car's own button bar once kept the navigation away on every page after it.
  await page.getByRole("button", { name: /^Book for this/ }).first().click();
  await chosen(page, "Protect");
  await expect(nav).toBeVisible();
  for (const path of ["/catalogue/menu-wash-exterior", "/cars", "/messages"]) {
    await page.goto(`${URLS.customer}${path}`);
    await expect(nav, path).toBeVisible();
  }
  await page.goto(`${URLS.customer}/bookings`);
  await expect(nav).toBeVisible();
  await pullReloads(page);
});

test("Team: the navigation stays on a car's page, tabs swipe, pop-ups drag closed", async ({ page }) => {
  await page.goto(`${URLS.studio}/login`);
  await signInStudioPin(page, seed.staffPin.phone, seed.staffPin.pin);
  const nav = page.getByLabel("Floor", { exact: true }).last();
  await page.goto(`${URLS.studio}/bays`);
  await chosen(page, "Now");
  await drag(page, ...LEFT);
  await chosen(page, "Tomorrow");
  await page.goto(`${URLS.studio}/jobs/${seed.scenarioA.jobId}`);
  await expect(nav).toBeVisible();
  await page.goto(`${URLS.studio}/account`);
  await page.getByText("Something is broken").first().click();
  const sheet = page.locator(".ad-sheet");
  await expect(sheet).toBeVisible();
  await page.waitForTimeout(400);
  const top = Math.round((await sheet.boundingBox())?.y ?? 0) + 30;
  await drag(page, [180, top], [182, top + 40]);
  await page.waitForTimeout(400);
  await expect(sheet).toBeVisible();
  await drag(page, [180, top], [182, top + 300]);
  await expect(sheet).toHaveCount(0);
  await page.goto(`${URLS.studio}/bays`);
  await chosen(page, "Now");
  await pullReloads(page, true);
});

test("Office on a phone: pages swipe and the side panel drags closed", async ({ page }) => {
  await page.goto(`${URLS.admin}/login`);
  await signInEmulatorGoogle(page, () => page.getByRole("button", { name: /google/i }).first().click(), seed.users.admin.email, seed.users.admin.name);
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30_000 });
  await page.goto(`${URLS.admin}/bookings`);
  await chosen(page, "Bookings");
  await drag(page, ...LEFT);
  await page.waitForURL(/garage-prices/);
  await expect(page.locator(".of-nav")).toBeVisible();
  await page.getByRole("button", { name: "Add something new" }).click();
  const panel = page.locator(".of-panel");
  await expect(panel).toBeVisible();
  await page.waitForTimeout(400);
  await drag(page, [180, 120], [185, 420]);
  await expect(panel).toHaveCount(0);
});
