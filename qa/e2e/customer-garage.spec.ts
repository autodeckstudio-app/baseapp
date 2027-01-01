import { existsSync, readFileSync } from "node:fs";
import { test, expect, signInEmulatorGoogle, expectSettled } from "./fixtures";
import { URLS } from "../playwright.config";

const file = process.env["QA_SEED_FILE"] ?? "qa/.seed.json";
test.skip(!existsSync(file), "requires seeded customer data");
test.skip(({ isMobile }) => !isMobile, "phone only");

test("customer garage layout and service artwork across phone sizes", async ({ page }, info) => {
  test.setTimeout(140_000);
  const user = JSON.parse(readFileSync(file, "utf8")).users.customerA;
  await page.goto(URLS.customer);
  await signInEmulatorGoogle(page, () => page.getByRole("button", { name: /google/i }).first().click(), user.email, user.name);
  await page.waitForURL(u => !u.pathname.startsWith("/login"), { timeout: 30_000 });
  const capture = async (name: string) => {
    await page.evaluate(() => document.fonts.ready.then(() => true));
    await info.attach(name, { body: await page.screenshot({ animations: "disabled" }), contentType: "image/png" });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  };
  await page.goto(URLS.customer + "/");
  const home = page.getByTestId("home-scene");
  await expect(home).toBeVisible();
  const art = page.getByTestId("home-service-shortcuts").locator("img");
  await expect.poll(() => art.count()).toBeGreaterThanOrEqual(5);
  await expect.poll(() => art.evaluateAll(images => images.every(img => (img as HTMLImageElement).naturalWidth > 0))).toBe(true);
  for (const width of [360,390,430]) {
    await page.setViewportSize({ width, height: Math.round(width * 2.16) });
    await page.waitForTimeout(500);
    expect((await home.boundingBox())!.height).toBeLessThanOrEqual(width + 2);
    await capture("home-" + width);
  }
  await page.getByTestId("home-services").evaluate(n => n.scrollIntoView({ block: "center" }));
  await capture("service-list");
  for (const path of ["catalogue", "garage", "bookings", "profile", "garage/zzqa-car-a"]) {
    await page.goto(URLS.customer + "/" + path);
    await expect(page.getByLabel("My cars", { exact: true }).last()).toBeVisible();
    await expectSettled(page, 20000);
    await page.waitForTimeout(800);
    await capture(path.replace("/", "-"));
    if (path === "catalogue") {
      await page.getByTestId("care-washing").click();
      await expect(page.getByRole("tab", { name: "Wash", exact: true })).toBeVisible();
    }
  }
});
