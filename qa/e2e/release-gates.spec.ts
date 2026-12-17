import { readFileSync } from "node:fs";
import { expect, signInEmulatorGoogle, test } from "./fixtures";
import { URLS } from "../playwright.config";

test("an unsigned visitor opening a car report URL sees no report and sends no report request", async ({ page }, info) => {
  if (info.project.name === "phone") await page.setViewportSize({ width: 360, height: 844 });
  const calls: string[] = [];
  page.on("request", (request) => { if (request.url().endsWith("/getCarReport")) calls.push(request.url()); });
  await page.goto(`${URLS.customer}/report/${"a".repeat(43)}`);
  await expect(page.getByText("Report not available", { exact: true })).toBeVisible();
  await expect(page.getByText("Verified by AutoDeck", { exact: true })).toHaveCount(0);
  expect(calls).toEqual([]);
  await info.attach("car-report-off.png", { body: await page.screenshot(), contentType: "image/png" });
});

test("a signed-in customer opening checkout directly cannot enter the store", async ({ page }, info) => {
  if (info.project.name === "phone") await page.setViewportSize({ width: 360, height: 844 });
  const seedFile = process.env["QA_SEED_FILE"] ?? "qa/.seed.json";
  const seed = JSON.parse(readFileSync(seedFile, "utf8")) as { users: { customerA: { email: string; name: string } } };
  const { email, name } = seed.users.customerA;
  const calls: string[] = [];
  page.on("request", (request) => { if (/\/(?:getStoreCatalogue|placeStoreOrder)$/.test(request.url())) calls.push(request.url()); });
  await page.goto(URLS.customer);
  await signInEmulatorGoogle(page, () => page.getByRole("button", { name: /google/i }).first().click(), email, name);
  await page.goto(`${URLS.customer}/store/checkout`);
  await expect(page).toHaveURL(/\/store\/checkout$/);
  await expect(page.getByText("Store not open yet", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Place order/ })).toHaveCount(0);
  expect(calls).toEqual([]);
  await info.attach("store-checkout-off.png", { body: await page.screenshot(), contentType: "image/png" });
});
