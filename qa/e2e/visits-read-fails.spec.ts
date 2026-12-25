/**
 * A stalled or failed visits read must never look like "Nothing booked".
 *
 * Customer A's car is in the studio (seeded Scenario A). With getCustomerJobs
 * stalled in the browser, Bookings must say "Can't load your visits" within
 * about 10s (8s call timeout) and never show the empty state. Once the network
 * is back, Try again brings the Watch it button back without a page reload.
 * Emulator only: nothing here reaches live, and nothing is created.
 */
import { existsSync, readFileSync } from "node:fs";
import { test, expect, expectCleanCopy, signInEmulatorGoogle } from "./fixtures";
import { URLS } from "../playwright.config";

type Seed = { users: Record<"customerA", { email: string; name: string }> };
const SEED_FILE = process.env["QA_SEED_FILE"] ?? "qa/.seed.json";
const seed: Seed = existsSync(SEED_FILE) ? JSON.parse(readFileSync(SEED_FILE, "utf8")) : ({ users: {} } as unknown as Seed);
test.skip(!existsSync(SEED_FILE), "no ZZ-QA seed: run through pnpm qa so the emulators are seeded first");

const JOBS_READ = /\/getCustomerJobs(?:\?|$)/;

test("a stalled visits read shows Can't load your visits, never Nothing booked, and Try again recovers", async ({ page, isMobile }, info) => {
  // The owner's phone bar: 360px wide.
  if (isMobile) await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(URLS.customer);
  await signInEmulatorGoogle(page, () => page.getByRole("button", { name: /google/i }).first().click(), seed.users.customerA.email, seed.users.customerA.name);

  // Stall every jobs read: the request is held and never answered.
  let stalled = true;
  await page.route(JOBS_READ, async (route) => { if (!stalled) return route.continue(); await new Promise(() => {}); });
  const opened = Date.now();
  await page.goto(`${URLS.customer}/bookings`);
  // Watch the whole unresolved window, not just the end of it.
  let sawEmpty = false;
  const empty = page.getByText(/^Nothing (booked|active)$/).filter({ visible: true });
  const watcher = setInterval(() => { void empty.count().then((n) => { if (n) sawEmpty = true; }, () => undefined); }, 250);
  await expect(page.getByText("Can't load your visits").first()).toBeVisible({ timeout: 12_000 });
  expect(Date.now() - opened, "error shown within about 10s").toBeLessThan(12_000);
  await page.waitForTimeout(2_000);
  clearInterval(watcher);
  expect(sawEmpty, "Nothing booked or Nothing active shown while the read was unresolved").toBe(false);
  await expectCleanCopy(page);
  await page.screenshot({ path: info.outputPath("visits-read-stalled.png") });

  // Network back: Try again reads at once and the car in the studio is followable again.
  stalled = false;
  await page.getByText("Try again", { exact: true }).filter({ visible: true }).last().click();
  await expect(page.getByRole("button", { name: "Watch it", exact: true }).first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Can't load your visits")).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("visits-read-recovered.png") });
});
