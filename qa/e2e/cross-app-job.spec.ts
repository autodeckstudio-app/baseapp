/**
 * Emulator mode: the seeded scenarios (functions/src/test/qa/qa-seed-e2e.ts)
 * must look the same in all three apps.
 *
 *   A  admin booked a wash for customer A, staff started work and edited the price.
 *      Studio shows the car on Today with the new total; Admin shows the booking and
 *      a Price changes row; the customer sees "Working on it" and the same total, and
 *      a "Price updated" notice.
 *   B  quote-on-request garage walk-in for customer B, quote sent.
 *      Studio shows the car; the customer sees the quote to approve.
 *
 * Sign-in goes through the Auth emulator's Google page, the same path as live.
 */
import { existsSync, readFileSync } from "node:fs";
import { test, expect, expectSettled, expectWhiteTheme, expectCleanCopy, signInEmulatorGoogle, signInStudioPin } from "./fixtures";
import { URLS } from "../playwright.config";

type Seed = {
  users: Record<"admin" | "staff" | "customerA" | "customerB", { email: string; name: string }>;
  staffPin: { phone: string; pin: string };
  scenarioA: { reg: string; totalPaise: number };
  scenarioB: { reg: string };
};
const SEED_FILE = process.env["QA_SEED_FILE"] ?? "qa/.seed.json";
const seed: Seed = existsSync(SEED_FILE) ? JSON.parse(readFileSync(SEED_FILE, "utf8")) : ({ users: {}, scenarioA: {}, scenarioB: {} } as unknown as Seed);
test.skip(!existsSync(SEED_FILE), "no ZZ-QA seed: run through pnpm qa so the emulators are seeded first");
const rupees = (p: number) => new RegExp(`(₹|Rs\\.?)\\s?${Math.round(p / 100).toLocaleString("en-IN").replace(/,/g, ",?")}(\\.00)?\\b`);

// The seed books the visit for later today, or, once no wash slot is left today, seeds a
// car already in the bay dated today (functions/src/test/qa/qa-seed-scenario-a.ts). Either
// way the car is on Studio Today whenever this runs.
test.describe("Scenario A: admin booking, staff price edit", () => {
  test("Studio Today shows the car with the edited total", async ({ page }) => {
    await page.goto(URLS.studio);
    await signInStudioPin(page, seed.staffPin.phone, seed.staffPin.pin);
    await expectSettled(page);
    await expectWhiteTheme(page);
    await expectCleanCopy(page);
    await expect(page.getByText(seed.scenarioA.reg).first()).toBeVisible();
    await page.getByText(seed.scenarioA.reg).first().click();
    await expectSettled(page);
    await expect(page.getByText(/Working on it/i).first()).toBeVisible();
    await expect(page.getByText(rupees(seed.scenarioA.totalPaise)).filter({ visible: true }).first()).toBeVisible();
  });

  test("Admin shows the Price changes row for that job", async ({ page }) => {
    await page.goto(`${URLS.admin}/login`);
    await signInEmulatorGoogle(page, () => page.getByRole("button", { name: /google/i }).first().click(), seed.users.admin.email, seed.users.admin.name);
    await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30_000 });
    await expectSettled(page);
    await page.goto(`${URLS.admin}/price-changes`);
    await expect(page).toHaveURL(/audit\?show=prices/);
    await expectSettled(page);
    await expectWhiteTheme(page);
    await expectCleanCopy(page);
    await expect(page.getByText(/ZZ-QA extra pre-wash/).first()).toBeVisible();
  });

  test("Customer A sees Working on it, the same total and a Price updated notice", async ({ page }) => {
    await page.goto(URLS.customer);
    await signInEmulatorGoogle(page, () => page.getByRole("button", { name: /google/i }).first().click(), seed.users.customerA.email, seed.users.customerA.name);
    await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30_000 });
    await page.goto(`${URLS.customer}/bookings`);
    await expectSettled(page);
    // The headline is "Working on it", or the minutes left once the car is under two hours from ready.
    await expect(page.getByRole("progressbar", { name: "Step 2 of 4, Working" }).filter({ visible: true }).first()).toBeVisible();
    await expect(page.getByText(/Working on it|min to go/i).filter({ visible: true }).first()).toBeVisible();
    await page.getByRole("button", { name: "Watch it", exact: true }).first().click();
    await expectSettled(page);
    await expect(page.getByText(rupees(seed.scenarioA.totalPaise)).filter({ visible: true }).first()).toBeVisible();
    await page.goto(`${URLS.customer}/notifications`);
    await expectSettled(page);
    await expect(page.getByText("Price updated").first()).toBeVisible();
    // Nothing internal reaches the customer.
    await expect(page.getByText(/ZZ-QA extra pre-wash/)).toHaveCount(0);
  });
});

test.describe("Scenario B: quote on request", () => {
  test("Customer B finds the waiting quote from Your quotes and Bookings, and sees it to approve with no false delay", async ({ page }) => {
    await page.goto(URLS.customer);
    await signInEmulatorGoogle(page, () => page.getByRole("button", { name: /google/i }).first().click(), seed.users.customerB.email, seed.users.customerB.name);
    // QA-11: "Your quotes" lists the studio quote waiting for approval, linking to its booking.
    await page.goto(`${URLS.customer}/quotes`);
    await expectSettled(page);
    await expect(page.getByText("Waiting for your yes", { exact: true }).first()).toBeVisible();
    await expect(page.getByRole("button", { name: /^Review quote: / }).first()).toBeVisible();
    // Bookings says the price is ready, and its button opens the booking's quote.
    await page.goto(`${URLS.customer}/bookings`);
    await expectSettled(page);
    await expect(page.getByText("Your price is ready", { exact: true }).first()).toBeVisible();
    await expect(page.getByText(/will start shortly/)).toHaveCount(0);
    await page.getByText("See it", { exact: true }).first().click();
    await expectSettled(page);
    await expect(page.getByText(/^(Garage|Studio) quote$/).first()).toBeVisible();
    await expect(page.getByText(/ZZ-QA brake pads/).first()).toBeVisible();
    await expect(page.getByText(/^Approve ₹/).first()).toBeVisible();
    // QA-10: no work can start before approval, so no false delay; the line says who the quote waits on.
    await expect(page.getByText(/Taking longer than planned/)).toHaveCount(0);
    await expect(page.getByText("We start only after your yes.", { exact: true }).first()).toBeVisible();
  });
});
