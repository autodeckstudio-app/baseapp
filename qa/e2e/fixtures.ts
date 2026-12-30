import { test as base, expect, type Page, type BrowserContext } from "@playwright/test";

/** Callables that only read. In live mode every other callable is blocked in the browser. */
const READ_ONLY_CALLABLE = /^(get[A-Z]|list[A-Z]|calculate[A-Z]|resolveClaims$|myPaperEdits$|coordinationRequests$)/;

export type Problems = { console: string[]; network: string[]; blockedWrites: string[] };

function callableName(url: string): string | null {
  // https://asia-south1-<project>.cloudfunctions.net/<name>  or  http://localhost:5001/<project>/asia-south1/<name>
  const m = url.match(/cloudfunctions\.net\/([A-Za-z0-9_.-]+)/) ?? url.match(/\/asia-south1\/([A-Za-z0-9_.-]+)(?:\?|$)/) ?? url.match(/^https:\/\/([a-z0-9-]+)-[a-z0-9]+-el\.a\.run\.app/);
  return m ? m[1]! : null;
}

/** Fail-closed write blocker for live read-only runs. */
export async function blockWrites(context: BrowserContext, problems: Problems) {
  await context.route(/cloudfunctions\.net|\.run\.app|\/asia-south1\//, async (route) => {
    const name = callableName(route.request().url());
    if (route.request().method() === "OPTIONS" || (name && READ_ONLY_CALLABLE.test(name))) return route.continue();
    problems.blockedWrites.push(`${route.request().method()} ${name ?? route.request().url()}`);
    return route.abort("blockedbyclient");
  });
  // Firestore client writes go over the Write channel; reads use Listen.
  await context.route(/firestore\.googleapis\.com\/.*\/Write\//, async (route) => {
    problems.blockedWrites.push("firestore Write channel");
    return route.abort("blockedbyclient");
  });
}

export function watch(page: Page, problems: Problems) {
  page.on("console", (m) => { if (m.type() === "error") problems.console.push(m.text().slice(0, 300)); });
  page.on("pageerror", (e) => problems.console.push(`pageerror: ${e.message.slice(0, 300)}`));
  page.on("requestfailed", (r) => {
    const why = r.failure()?.errorText ?? "";
    // Requests cut off by a page navigation (beacons, chunks, the login video) are not failures.
    if (why.includes("blockedbyclient") || why.includes("ERR_ABORTED") || why.includes("NS_BINDING_ABORTED")) return;
    problems.network.push(`${why} ${r.method()} ${r.url().slice(0, 160)}`);
  });
  page.on("response", (r) => {
    if (r.status() === 403 || r.status() === 401 || r.status() >= 500) {
      if (/cloudfunctions|run\.app|asia-south1|googleapis|storage/.test(r.url())) problems.network.push(`${r.status()} ${r.request().method()} ${r.url().slice(0, 160)}`);
    }
  });
}

/** No spinner or "Loading" text may still be on screen after the wait. Catches endless loading. */
export async function expectSettled(page: Page, ms = 20_000) {
  await page.waitForLoadState("domcontentloaded");
  // Only what is on screen counts: React Native web keeps idle spinners in the page, hidden.
  // A determinate progressbar (the customer's "Step 2 of 4" stage meter) is content, not a spinner.
  const busy = () => page.getByText(/^(Loading|Loading\.\.\.|Loading…|Please wait)/i).or(page.locator('[role="progressbar"]:not([aria-valuenow]):not([aria-label^="Step "])')).filter({ visible: true });
  try {
    // An app that lost a part of itself on the way reloads once by itself. While the page changes, it counts as loading.
    await expect.poll(async () => busy().count().catch(() => 1), { timeout: ms }).toBe(0);
  } catch {
    // Say which spinner never stopped and what it sits next to, so the screen can be named.
    const where = await busy().evaluateAll((els) => els.map((el) => {
      let host: Element | null = el;
      for (let i = 0; i < 4 && host?.parentElement; i++) host = host.parentElement;
      const near = (host as HTMLElement | null)?.innerText?.replace(/\s+/g, " ").slice(0, 160) ?? "";
      return `${el.getAttribute("aria-label") ?? el.tagName} near "${near}"`;
    }));
    throw new Error(`screen still loading after ${ms / 1000}s at ${page.url()}: ${where.join(" | ")}`);
  }
}

/** Owner copy rule: no em dashes and no emoji on screen. */
export async function expectCleanCopy(page: Page) {
  const text = await page.locator("body").innerText();
  expect(text, "em dash on screen").not.toMatch(/—/);
  expect(text, "emoji on screen").not.toMatch(/[\u{1F000}-\u{1FAFF}]/u);
}

/** White theme check: the first painted background behind the middle of the screen is white or near white. */
export async function expectWhiteTheme(page: Page) {
  const bg = await page.evaluate(() => {
    let el: Element | null = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2);
    while (el) {
      const c = getComputedStyle(el).backgroundColor;
      if (c && c !== "transparent" && !/rgba\(\s*0,\s*0,\s*0,\s*0\s*\)/.test(c)) return c;
      el = el.parentElement;
    }
    return getComputedStyle(document.documentElement).backgroundColor || "rgb(255, 255, 255)";
  });
  const n = bg.match(/\d+/g)?.map(Number) ?? [];
  expect(n.length >= 3 && n[0]! >= 235 && n[1]! >= 235 && n[2]! >= 235, `background behind the screen centre is ${bg}`).toBe(true);
}

/**
 * Sign in through the Auth emulator's Google page (emulator mode only).
 * All three web apps are Google-only; the emulator stands in for Google.
 */
export async function signInEmulatorGoogle(page: Page, trigger: () => Promise<void>, email: string, name: string) {
  const popupPromise = page.context().waitForEvent("page", { timeout: 10_000 }).catch(() => null);
  await trigger();
  const popup = (await popupPromise) ?? page; // redirect flows reuse the same tab
  await popup.waitForURL(/emulator\/auth\/handler|__\/auth\/handler/, { timeout: 20_000 });
  const existing = popup.getByText(email, { exact: false });
  if (await existing.count()) {
    await existing.first().click();
  } else {
    await popup.getByRole("button", { name: /add new account/i }).click();
    await popup.locator("#email-input").fill(email);
    await popup.locator("#display-name-input").fill(name);
    await popup.getByRole("button", { name: /sign in with google\.com/i }).click();
  }
  // The popup closes once the app has the account; navigating before then drops the sign-in.
  if (popup !== page) await popup.waitForEvent("close", { timeout: 20_000 }).catch(() => undefined);
}

/**
 * Studio staff sign in with mobile number + 4-digit PIN (no Google).
 * The ZZ-QA seed gives the test staff member an emulator-only PIN.
 */
export async function signInStudioPin(page: Page, phone: string, pin: string) {
  await page.getByLabel("Mobile number").fill(phone);
  // A full mobile number moves on by itself; the fourth digit signs in.
  await page.getByTestId("studio-pin").waitFor();
  for (const digit of pin) await page.getByRole("button", { name: digit, exact: true }).click();
  await page.waitForURL((u) => !/\/login/.test(u.pathname), { timeout: 30_000 });
}

export const test = base.extend<{ problems: Problems }>({
  problems: [async ({ page, context }, use, info) => {
    const problems: Problems = { console: [], network: [], blockedWrites: [] };
    if (process.env["QA_TARGET"] === "live") await blockWrites(context, problems);
    watch(page, problems);
    await use(problems);
    await info.attach("problems.json", { body: JSON.stringify(problems, null, 2), contentType: "application/json" });
    if (info.status !== info.expectedStatus) {
      // Printed to the CI log too, so a failure can be read without downloading the report.
      const text = await page.locator("body").innerText().catch(() => "(no page text)");
      console.log(`\n--- page at failure: ${page.url()}\n${text.slice(0, 1500)}\n--- problems: ${JSON.stringify(problems).slice(0, 800)}\n`);
    }
  }, { auto: true }],
});
export { expect };
