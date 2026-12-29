import { expect, test } from "./fixtures";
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
  const calls: string[] = [];
  page.on("request", (request) => { if (/\/(?:getStoreCatalogue|placeStoreOrder)$/.test(request.url())) calls.push(request.url()); });
  await page.goto(URLS.customer, { waitUntil: "domcontentloaded" });
  // This test exercises a signed-in checkout, not the Google popup. Use the app's
  // emulator-only sign-in with a fresh fixture; the auth guard still requires a customer session.
  await page.getByPlaceholder("someone@gmail.com").fill(`zzqa-store-gate-${info.project.name}-${info.retry}@autodeck-qa.test`);
  await page.getByRole("button", { name: "Dev sign-in", exact: true }).click();
  await expect(page).toHaveURL(/\/setup$/, { timeout: 30_000 });
  await page.getByLabel("Your name").fill("ZZ-QA Store Gate");
  await page.getByLabel("Mobile number").fill("9800000077");
  await page.getByTestId("setup-continue").click();
  await expect(page).not.toHaveURL(/\/(?:login|setup)$/, { timeout: 30_000 });
  await page.goto(`${URLS.customer}/store/checkout`, { waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL(/\/store\/checkout$/);
  await expect(page.getByText("Store not open yet", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Place order/ })).toHaveCount(0);
  expect(calls).toEqual([]);
  await info.attach("store-checkout-off.png", { body: await page.screenshot(), contentType: "image/png" });
});
