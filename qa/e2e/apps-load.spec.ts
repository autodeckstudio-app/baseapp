/**
 * Emulator mode: every app's entry screens load fully at phone and desktop
 * width, settle (no endless loading), keep the copy rules and log no errors.
 * The sign-in screens are the dark cinematic login on purpose, so the white
 * theme check runs on the signed-in Studio and Admin screens instead
 * (cross-app-job.spec.ts).
 */
import { test, expect, expectSettled, expectCleanCopy } from "./fixtures";
import { URLS } from "../playwright.config";

const SCREENS: Array<[string, string]> = [
  ["Customer sign-in", `${URLS.customer}/`],
  ["Customer services (signed out)", `${URLS.customer}/services`],
  ["Studio sign-in", `${URLS.studio}/`],
  ["Admin sign-in", `${URLS.admin}/login`],
];

for (const [name, url] of SCREENS) {
  test(`${name} loads and settles`, async ({ page, problems }) => {
    await page.goto(url);
    await expectSettled(page);
    await expectCleanCopy(page);
    expect(problems.console, "console errors").toEqual([]);
    expect(problems.network, "failed backend calls").toEqual([]);
  });
}
