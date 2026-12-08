// Save a live login for the read-only live checks. Run on your own computer:
//   node qa/save-live-login.mjs admin https://admin.autodeck.in
//   node qa/save-live-login.mjs studio <studio url>
//   node qa/save-live-login.mjs customer https://app.autodeck.in
// A browser opens; sign in with the ZZ-QA test Google account for that role,
// wait until the home screen shows, then press Enter in this terminal.
// The login is saved to qa/.auth/<role>.json (git-ignored). Treat that file like a
// password: anyone with it is signed in as that test account until it expires.
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { createInterface } from "node:readline/promises";

const [role, url] = process.argv.slice(2);
if (!["admin", "studio", "customer"].includes(role ?? "") || !url) {
  console.error("Usage: node qa/save-live-login.mjs <admin|studio|customer> <url>");
  process.exit(1);
}
const browser = await chromium.launch({ headless: false });
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await context.newPage();
await page.goto(url);
const rl = createInterface({ input: process.stdin, output: process.stdout });
await rl.question(`Sign in as the ZZ-QA ${role} test account, then press Enter here... `);
rl.close();
mkdirSync("qa/.auth", { recursive: true });
await context.storageState({ path: `qa/.auth/${role}.json`, indexedDB: true });
console.log(`Saved qa/.auth/${role}.json`);
await browser.close();
