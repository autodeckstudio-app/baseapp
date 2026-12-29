/**
 * AutoDeck QA: browser tests for Admin, Studio and Customer.
 *
 * Two modes, picked by QA_TARGET:
 *   emulator (default)  the three apps run locally against the Firebase
 *                       emulators with ZZ-QA seed data (scripts/qa.mjs starts
 *                       everything). Nothing can reach live.
 *   live                read-only checks on the live apps (live-readonly.spec.ts).
 *                       Any request that would change data is blocked in the
 *                       browser before it leaves (see fixtures.ts).
 *
 * Every test runs at phone width (390x844) and desktop width; the journeys on a phone only. Failures keep a
 * screenshot, a video and a trace. The HTML report lands in qa/report.
 */
import { defineConfig, devices } from "@playwright/test";

const live = process.env["QA_TARGET"] === "live";
/** The whole-journey tests have a run of their own (pnpm qa:journeys), with the store open. */
const journeys = process.env["QA_RUN"] === "journeys";

export const URLS = live
  ? {
      customer: process.env["QA_LIVE_CUSTOMER_URL"] ?? "https://app.autodeck.in",
      studio: process.env["QA_LIVE_STUDIO_URL"] ?? "",
      admin: process.env["QA_LIVE_ADMIN_URL"] ?? "https://admin.autodeck.in",
      site: process.env["QA_LIVE_SITE_URL"] ?? "https://autodeck.in",
    }
  : { customer: "http://localhost:8081", studio: "http://localhost:8082", admin: "http://localhost:3001", site: "" };

export default defineConfig({
  testDir: "./e2e",
  testMatch: live ? /live-[^/]*\.spec\.ts$/ : journeys ? /journeys-[^/]*\.spec\.ts$/ : /\.spec\.ts$/,
  testIgnore: live || journeys ? [] : [/live-[^/]*\.spec\.ts$/, /journeys-[^/]*\.spec\.ts$/],
  outputDir: "./test-results",
  timeout: journeys ? 360_000 : 90_000,
  expect: { timeout: journeys ? 30_000 : 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env["CI"] ? 1 : 0,
  reporter: [["list"], ["html", { outputFolder: "./report", open: "never" }], ["json", { outputFile: "./report/results.json" }]],
  use: {
    screenshot: "only-on-failure",
    video: "retain-on-failure",
    trace: "retain-on-failure",
    ...(process.env["QA_CHROME_CHANNEL"] ? { channel: process.env["QA_CHROME_CHANNEL"] } : {}),
    ...(process.env["QA_CHROME_PATH"] ? { launchOptions: { executablePath: process.env["QA_CHROME_PATH"] } } : {}),
  },
  projects: [
    { name: "phone", use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
    ...(journeys ? [] : [{ name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 900 } } }]),
  ],
});
