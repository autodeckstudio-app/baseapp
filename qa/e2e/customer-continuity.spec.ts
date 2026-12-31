import { existsSync, readFileSync } from "node:fs";
import { test, expect, signInEmulatorGoogle } from "./fixtures";
import { URLS } from "../playwright.config";

const file = process.env["QA_SEED_FILE"] ?? "qa/.seed.json";
test.skip(!existsSync(file), "requires a seeded local emulator");
test.skip(({ isMobile }) => !isMobile, "phone only");
test.use({ viewport: { width: 360, height: 780 }, hasTouch: true });

test("customer keeps the open car, nested tab and document across warm navigation", async ({ page, context }, info) => {
  const seed = JSON.parse(readFileSync(file, "utf8"));
  const user = seed.users.customerA;
  await page.goto(URLS.customer);
  await signInEmulatorGoogle(page, () => page.getByRole("button", { name: /google/i }).first().click(), user.email, user.name);
  await page.waitForURL(u => !u.pathname.startsWith("/login"), { timeout: 30_000 });
  await page.goto(URLS.customer + "/garage/zzqa-car-a");
  const subtab = page.locator("[data-tabs] [aria-current]:visible").filter({ hasText: /^Protection$/ });
  await page.locator("[data-tabs]").getByText("Protection", { exact: true }).first().click();
  await expect(subtab).toBeVisible();
  const documentStart = await page.evaluate(() => performance.timeOrigin);
  const profile = page.getByLabel("You", { exact: true }).last();
  const garage = page.getByLabel("My cars", { exact: true }).last();
  const profileRow = page.getByTestId("you-settings");
  await profile.click();
  await expect(profileRow).toBeVisible();
  await garage.click();
  await expect(subtab).toBeVisible();
  await expect(page).toHaveURL(/\/garage\/zzqa-car-a(?:[?#]|$)/);
  await info.attach("customer-car-360", { body: await page.screenshot(), contentType: "image/png" });

  // A conservative time from click dispatch through the visible assertion to
  // the next frame, including test driver overhead. Never send customer info.
  const samples: number[] = [];
  for (let i = 0; i < 5; i++) {
    for (const [button, destination] of [[profile, profileRow], [garage, subtab]] as const) {
      await button.evaluate(node => node.addEventListener("click", () => performance.mark("ad-tap"), { capture: true, once: true }));
      await button.click();
      await expect(destination).toBeVisible();
      samples.push(await page.evaluate(() => new Promise<number>(resolve => requestAnimationFrame(() => {
        const mark = performance.getEntriesByName("ad-tap").at(-1);
        resolve(mark ? Math.round(performance.now() - mark.startTime) : -1);
      }))));
    }
  }
  expect(samples.every(ms => ms >= 0)).toBe(true);
  console.log("CUSTOMER-WARM-MS (includes test-driver assertion overhead)", JSON.stringify(samples));
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(documentStart);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(361);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator('[data-mv="page"]:visible').first()).toHaveCSS("animation-name", "none");
  try {
    await context.setOffline(true);
    await expect(page.getByText(/No internet\. New changes/).first()).toBeVisible();
    await info.attach("customer-offline-360", { body: await page.screenshot(), contentType: "image/png" });
  } finally {
    await context.setOffline(false);
  }
  await expect(page.getByText(/No internet\. New changes/).first()).toBeHidden();
  await expect(subtab).toBeVisible();
});
