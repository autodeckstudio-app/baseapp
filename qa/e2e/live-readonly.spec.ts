/**
 * Live, read-only: QA_TARGET=live pnpm qa:live
 *
 * Opens every screen of the live apps and checks it settles (no endless
 * loading), shows no console errors, and gets no 401/403/5xx or CORS failure
 * from Cloud Functions or Storage. This is the only place IAM and CORS bugs can
 * show, because the emulators have neither.
 *
 * Nothing is changed on live: fixtures.ts blocks, in the browser, every Cloud
 * Function call that is not a read (get*, list*, calculate*) and every Firestore
 * write, and the test fails if the page tried one.
 *
 * Signed-in screens need a saved login per role, made once by a person
 * (see docs/qa/README.md, "Live logins"). Without it those tests are skipped and
 * reported as not run.
 */
import { existsSync } from "node:fs";
import { test, expect, expectSettled, expectCleanCopy } from "./fixtures";
import { URLS } from "../playwright.config";

const STATE = {
  customer: process.env["QA_LIVE_STATE_CUSTOMER"] ?? "qa/.auth/customer.json",
  studio: process.env["QA_LIVE_STATE_STUDIO"] ?? "qa/.auth/studio.json",
  admin: process.env["QA_LIVE_STATE_ADMIN"] ?? "qa/.auth/admin.json",
};

const SIGNED_OUT: Array<[string, string]> = [
  ["Public site", URLS.site],
  ["Customer sign-in", URLS.customer],
  ["Customer services", `${URLS.customer}/services`],
  ["Admin sign-in", `${URLS.admin}/login`],
  ...(URLS.studio ? [["Studio sign-in", URLS.studio] as [string, string]] : []),
];

const CUSTOMER = ["/", "/services", "/bookings", "/garage", "/cars", "/quotes", "/notifications", "/membership", "/profile", "/help"];
const STUDIO = ["/", "/jobs", "/bays", "/calendar", "/pickups", "/lookup", "/walkin", "/service-quotes", "/memberships", "/expected", "/account"];
const ADMIN = ["/dashboard", "/bookings", "/jobs", "/studio", "/payments", "/customers", "/memberships", "/services", "/garage-prices", "/menu", "/inventory", "/reports", "/daily-close", "/staff", "/price-changes", "/service-quotes", "/pickups", "/invoices", "/attendance", "/audit", "/coming-in", "/office-requests", "/papers", "/expenses", "/offers", "/reviews", "/vehicles", "/cars", "/gallery", "/stories", "/accountant"];

function screenTest(name: string, url: string) {
  test(name, async ({ page, problems }) => {
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await expectSettled(page, 25_000);
    await expectCleanCopy(page);
    expect(problems.blockedWrites, "the page tried to change live data").toEqual([]);
    expect(problems.network, "backend calls failed (IAM, CORS or server error)").toEqual([]);
    expect(problems.console, "console errors").toEqual([]);
  });
}

test.describe("live, signed out", () => {
  for (const [name, url] of SIGNED_OUT) if (url) screenTest(`${name} loads`, url);
});

for (const [role, base, paths] of [["customer", URLS.customer, CUSTOMER], ["studio", URLS.studio, STUDIO], ["admin", URLS.admin, ADMIN]] as const) {
  test.describe(`live, signed in as ${role}`, () => {
    test.skip(!base || !existsSync(STATE[role]), `no saved ${role} login (${STATE[role]})`);
    test.use({ storageState: existsSync(STATE[role]) ? STATE[role] : undefined });
    for (const p of paths) screenTest(`${role} ${p}`, `${base}${p}`);
  });
}
