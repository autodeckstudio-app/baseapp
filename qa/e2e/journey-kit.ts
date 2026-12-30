/**
 * Pieces shared by the whole journeys (journeys-*.spec.ts). Emulator only.
 *
 * Every journey makes its own customer and car, so it can run alone, in any order, and again after a
 * failure. Screens are used the way a person uses them. Only two things are done behind the screens:
 *   - a car is saved on the new customer, as adding one has its own tests;
 *   - a visit is moved closer or into the past, because a test cannot wait for tomorrow.
 *
 * Paying runs our real code on both sides. Razorpay's window is replaced by a small one with a Pay
 * button (payWindow), and its server by scripts/lib/razorpay-stand-in.cjs.
 */
import { spawnSync } from "node:child_process";
import { createHmac } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import type { Browser, BrowserContext, Locator, Page } from "@playwright/test";
import { expect, expectSettled, signInStudioPin } from "./fixtures";
import { URLS } from "../playwright.config";
import { EMULATOR_PORTS, LOCAL_PROJECT_ID, PAY_WINDOW_SECRET, serverEmulatorEnv } from "../../scripts/lib/local-emulator-env.mjs";

type Seed = { users: Record<"admin", { uid: string; email: string; name: string }>; staffPin: { phone: string; pin: string } };
const SEED_FILE = process.env["QA_SEED_FILE"] ?? "qa/.seed.json";
export const seeded = existsSync(SEED_FILE);
const seed = (): Seed => JSON.parse(readFileSync(SEED_FILE, "utf8")) as Seed;

// ---- the test database ------------------------------------------------------------------------
const DOCS = `http://127.0.0.1:${EMULATOR_PORTS.firestore}/v1/projects/${LOCAL_PROJECT_ID}/databases/(default)/documents`;
const OWNER = { Authorization: "Bearer owner", "Content-Type": "application/json" };
type Raw = Record<string, unknown>;
export type Doc = Record<string, unknown> & { id: string };

function toRaw(v: unknown): Raw {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === "string") return { stringValue: v };
  if (typeof v === "boolean") return { booleanValue: v };
  if (typeof v === "number") return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(toRaw) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(v as Raw).map(([k, x]) => [k, toRaw(x)])) } };
}
function fromRaw(v: Raw): unknown {
  if ("integerValue" in v || "doubleValue" in v) return Number(v["integerValue"] ?? v["doubleValue"]);
  if ("mapValue" in v) return plain((v["mapValue"] as { fields?: Record<string, Raw> }).fields ?? {});
  if ("arrayValue" in v) return ((v["arrayValue"] as { values?: Raw[] }).values ?? []).map(fromRaw);
  return "nullValue" in v ? null : Object.values(v)[0];
}
const plain = (fields: Record<string, Raw>): Raw => Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, fromRaw(v)]));
type RawDoc = { name: string; fields?: Record<string, Raw> };
const toDoc = (d: RawDoc): Doc => ({ ...plain(d.fields ?? {}), id: d.name.split("/").pop()! });

export async function read(path: string): Promise<Doc | null> {
  const r = await fetch(`${DOCS}/${path}`, { headers: OWNER });
  return r.status === 404 ? null : toDoc((await r.json()) as RawDoc);
}
export async function find(collection: string, field: string, value: unknown): Promise<Doc[]> {
  const r = await fetch(`${DOCS}:runQuery`, { method: "POST", headers: OWNER, body: JSON.stringify({ structuredQuery: { from: [{ collectionId: collection }], where: { fieldFilter: { field: { fieldPath: field }, op: "EQUAL", value: toRaw(value) } } } }) });
  return ((await r.json()) as Array<{ document?: RawDoc }>).flatMap((x) => (x.document ? [toDoc(x.document)] : []));
}
export async function write(path: string, fields: Raw): Promise<void> {
  const mask = Object.keys(fields).map((k) => `updateMask.fieldPaths=${k}`).join("&");
  const r = await fetch(`${DOCS}/${path}?${mask}`, { method: "PATCH", headers: OWNER, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, toRaw(v)])) }) });
  if (!r.ok) throw new Error(`write ${path}: ${r.status} ${await r.text()}`);
}

// ---- the pretend payment window ---------------------------------------------------------------
/** Tapping Pay signs the order exactly as Razorpay would, so our server's own check still decides. */
export async function payWindow(context: BrowserContext): Promise<void> {
  await context.exposeFunction("zzqaSign", (order: string, payment: string) => createHmac("sha256", PAY_WINDOW_SECRET).update(`${order}|${payment}`).digest("hex"));
  await context.route("https://checkout.razorpay.com/**", (route) => route.fulfill({
    contentType: "application/javascript",
    body: `window.Razorpay = function (o) {
      const box = document.createElement("div");
      box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "Pretend payment window");
      box.style.cssText = "position:fixed;inset:0;z-index:99999;background:#fff;display:flex;flex-direction:column;gap:16px;padding:40px";
      const button = (text, go) => { const b = document.createElement("button"); b.textContent = text; b.onclick = () => { box.remove(); go(); }; box.append(b); };
      button("Test pay " + o.amount, async () => {
        const pay = "pay_" + o.order_id.slice(6);
        o.handler({ razorpay_order_id: o.order_id, razorpay_payment_id: pay, razorpay_signature: await window.zzqaSign(o.order_id, pay) });
      });
      button("Close without paying", () => o.modal && o.modal.ondismiss && o.modal.ondismiss());
      this.on = () => {}; this.close = () => box.remove(); this.open = () => document.body.append(box);
    };`,
  }));
  // A part payment (20%, or half for an order) opens Razorpay's own page instead. That page tells our server itself.
  await context.exposeFunction("zzqaPaidByLink", async (reference: string, amount: number) => {
    const body = { id: `evt_${reference}`, event: "payment_link.paid", payload: { payment: { entity: { id: `pay_${reference}`, amount, currency: "INR" } }, payment_link: { entity: { id: `mock_plink_${reference}` } } } };
    const r = await fetch(`http://127.0.0.1:${EMULATOR_PORTS.functions}/${LOCAL_PROJECT_ID}/asia-south1/razorpayWebhook`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error(`the server did not take the payment: ${r.status}`);
  });
  await context.route("https://mock.rzp.io/**", (route) => {
    const url = new URL(route.request().url()), amount = Number(url.searchParams.get("amount")), reference = url.pathname.split("/").pop()!;
    return route.fulfill({ contentType: "text/html", body: `<button onclick='zzqaPaidByLink(${JSON.stringify(reference)}, ${amount}).then(() => { this.textContent = "Paid"; })'>Test pay ${amount}</button>` });
  });
}
/** Pays in the pretend window, after checking that the amount asked for is the expected one. */
export async function payIn(page: Page, rupeesDue: number): Promise<void> {
  await page.getByRole("button", { name: `Test pay ${rupeesDue * 100}`, exact: true }).click();
}

/** Pays on Razorpay's own page, then goes back to the app the way a person does. */
export async function payOnPage(page: Page, rupeesDue: number): Promise<void> {
  await expect(page).toHaveURL(/mock\.rzp\.io/, { timeout: 30_000 });
  await payIn(page, rupeesDue);
  await expect(page.getByRole("button", { name: "Paid", exact: true })).toBeVisible();
  await page.goBack();
}

/** The Club pays on Razorpay's page in a tab of its own. */
export async function payInTab(page: Page, open: () => Promise<void>, rupeesDue: number): Promise<void> {
  const opened = page.context().waitForEvent("page");
  await open();
  const tab = await opened;
  await payIn(tab, rupeesDue);
  await expect(tab.getByRole("button", { name: "Paid", exact: true })).toBeVisible();
  await tab.close();
}

// ---- people ------------------------------------------------------------------------------------
export type Car = { id: string; plate: string };
export type Customer = { page: Page; id: string; name: string; phone: string; car: Car };
const PHONE = { timezoneId: "Asia/Kolkata", viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true };
let made = 0;

/** A new customer with one white Creta, signed in on Home. */
export async function newCustomer(browser: Browser, who: string): Promise<Customer> {
  const context = await browser.newContext(PHONE);
  await payWindow(context);
  const page = await context.newPage();
  const tag = `${Date.now().toString(36)}${made++}`;
  const email = `zzqa-${tag}@autodeck-qa.test`;
  const phone = `98${String(Date.now() + made).slice(-8)}`;
  // A name of its own, so a second run never opens the first run's customer.
  const name = `ZZ-QA ${who} ${phone.slice(-4)}`;
  await page.goto(URLS.customer, { waitUntil: "domcontentloaded" });
  await page.getByPlaceholder("someone@gmail.com").fill(email);
  await page.getByRole("button", { name: "Dev sign-in", exact: true }).click();
  await expect(page).toHaveURL(/\/setup$/, { timeout: 30_000 });
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Mobile number").fill(phone);
  await page.getByTestId("setup-continue").click();
  await expect(page).not.toHaveURL(/\/(?:login|setup)$/, { timeout: 30_000 });
  const customer = (await find("customers", "email", email))[0]!;
  const car = { id: `zzqa-car-${tag}`, plate: `GJ01ZZ${phone.slice(-4)}` };
  const now = new Date().toISOString();
  await write(`vehicles/${car.id}`, { id: car.id, tenantId: customer["tenantId"], ownerId: customer.id, registrationNumber: car.plate, make: "Hyundai", model: "Creta", year: 2023, color: "White", category: "suv", photoUrl: null, odometer: null, createdAt: now, updatedAt: now, deletedAt: null });
  return { page, id: customer.id, name, phone, car };
}

/** The Team app, signed in with the test PIN. */
export async function openTeam(browser: Browser): Promise<Page> {
  const page = await (await browser.newContext(PHONE)).newPage();
  await page.goto(URLS.studio);
  await signInStudioPin(page, seed().staffPin.phone, seed().staffPin.pin);
  await expectSettled(page);
  return page;
}

/**
 * Office, signed in as the owner. The session is put in place directly: Google's own window is covered
 * by cross-app-job.spec.ts, and it needs an address the local test machine cannot always reach.
 */
export async function openOffice(browser: Browser): Promise<Page> {
  const page = await (await browser.newContext(PHONE)).newPage();
  await page.goto(`${URLS.admin}/login`);
  const { uid, email, name } = seed().users.admin;
  const idToken = JSON.stringify({ sub: `google-${uid}`, email, email_verified: true, name });
  const answer = await fetch(`http://127.0.0.1:${EMULATOR_PORTS.auth}/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=demo-key`, { method: "POST", headers: OWNER, body: JSON.stringify({ postBody: `id_token=${encodeURIComponent(idToken)}&providerId=google.com`, requestUri: "http://localhost", returnSecureToken: true, returnIdpCredential: true }) });
  const session = (await answer.json()) as Record<string, string>;
  await page.evaluate(async (s) => {
    const db = await new Promise<IDBDatabase>((ok, no) => {
      const open = indexedDB.open("firebaseLocalStorageDb", 1);
      open.onupgradeneeded = () => open.result.createObjectStore("firebaseLocalStorage", { keyPath: "fbase_key" });
      open.onsuccess = () => ok(open.result);
      open.onerror = () => no(open.error);
    });
    const person = { uid: s["localId"], displayName: s["displayName"], email: s["email"], phoneNumber: null, photoURL: null };
    const tx = db.transaction("firebaseLocalStorage", "readwrite");
    tx.objectStore("firebaseLocalStorage").put({ fbase_key: "firebase:authUser:demo-key:[DEFAULT]", value: { ...person, emailVerified: true, isAnonymous: false, providerData: [{ ...person, providerId: "google.com" }], stsTokenManager: { refreshToken: s["refreshToken"], accessToken: s["idToken"], expirationTime: Date.now() + 3_500_000 }, createdAt: String(Date.now()), lastLoginAt: String(Date.now()), apiKey: "demo-key", appName: "[DEFAULT]" } });
    await new Promise((ok) => { tx.oncomplete = ok; });
    db.close();
  }, session);
  await page.goto(`${URLS.admin}/dashboard`);
  // Signed in for real only once Today itself shows.
  await expect(page.getByRole("heading", { name: "Needs you" })).toBeVisible({ timeout: 30_000 });
  return page;
}

/**
 * The functions emulator keeps a program running for every function ever called, and a file of journeys calls
 * dozens. Building again makes it start over, so one file's programs are gone before the next file begins.
 */
export async function freshServer(): Promise<void> {
  const r = spawnSync("pnpm", ["--filter", "@autodeck/functions", "build"], { encoding: "utf8", timeout: 60_000 });
  if (r.status !== 0) throw new Error(`functions did not build: ${r.stderr}`);
  await new Promise((ok) => setTimeout(ok, 8_000));
}

/** The bills of one visit that still count. A replaced bill is void. */
export const billsOf = async (jobId: string): Promise<Doc[]> => (await find("invoices", "jobId", jobId)).filter((i) => i["status"] !== "void");

/** Waits until this much money has really gone back for a booking. */
export async function sentBack(bookingId: string, rupees: number): Promise<void> {
  await expect.poll(async () => { const b = await read(`bookings/${bookingId}`); return [b!["refundStatus"], b!["refundedPaise"]]; }, { timeout: 30_000 }).toEqual(["processed", rupees * 100]);
}

// ---- the clock ---------------------------------------------------------------------------------
const india = (iso: string) => {
  const at = new Date(Date.parse(iso) + 5.5 * 3_600_000).toISOString();
  return { date: at.slice(0, 10), time: at.slice(11, 16) };
};
/** Moves a visit so it starts this many hours from now (a minus number is the past). Bays move with it. */
export async function moveVisit(bookingId: string, hours: number): Promise<void> {
  const booking = (await read(`bookings/${bookingId}`))!;
  const by = Date.now() + hours * 3_600_000 - Date.parse(String(booking["scheduledAt"]));
  const shifted = (d: Doc, keys: string[]) => Object.fromEntries(keys.flatMap((k) => (typeof d[k] === "string" ? [[k, new Date(Date.parse(String(d[k])) + by).toISOString()]] : [])));
  const visit = (d: Doc) => {
    const at = shifted(d, ["scheduledAt", "estimatedEndAt"]) as Record<string, string>;
    const start = india(at["scheduledAt"]!), end = at["estimatedEndAt"] ? india(at["estimatedEndAt"]) : null;
    return { ...at, scheduledDate: start.date, ...("scheduledTime" in d ? { scheduledTime: start.time } : {}), ...(end ? { estimatedEndDate: end.date, ...("estimatedEndTime" in d ? { estimatedEndTime: end.time } : {}) } : {}) };
  };
  for (const r of await find("bayReservations", "bookingId", bookingId)) await write(`bayReservations/${r.id}`, shifted(r, ["startAt", "endAt", "blockedUntil"]));
  for (const j of await find("jobs", "bookingId", bookingId)) {
    const plan = Array.isArray(j["bayPlan"]) ? { bayPlan: (j["bayPlan"] as Doc[]).map((p) => ({ ...p, ...shifted(p, ["startAt", "endAt"]) })) } : {};
    await write(`jobs/${j.id}`, { ...visit(j), ...plan });
  }
  await write(`bookings/${bookingId}`, visit(booking));
}

/** Moves a visit to this moment, never across midnight: a car that comes a day early gets other questions. */
export async function dueNow(bookingId: string): Promise<void> {
  const soon = new Date(Date.now() + 360_000).toISOString(), now = new Date().toISOString();
  await moveVisit(bookingId, india(soon).date === india(now).date ? 0.1 : -0.1);
}

/** What the server does at closing time: visits nobody came to are kept for a new time, or end. */
export function closingTime(): void {
  const r = spawnSync("pnpm", ["--filter", "@autodeck/functions", "exec", "tsx", "src/test/qa/qa-closing-time.ts"], { env: { ...process.env, ...serverEmulatorEnv(LOCAL_PROJECT_ID) }, encoding: "utf8", timeout: 60_000 });
  if (r.status !== 0) throw new Error(`closing time did not run: ${r.stderr}`);
}

// ---- what people do ----------------------------------------------------------------------------
/** Taps a button, or one choice of several, by the words on it. */
export async function tap(page: Page, name: string | RegExp): Promise<void> {
  const words = { name, ...(typeof name === "string" ? { exact: true } : {}) };
  const button = page.getByRole("button", words).or(page.getByRole("radio", words)).filter({ visible: true }).last();
  await expect(button).toBeEnabled();
  await still(button);
  await button.click();
}
/** A person taps once the page has stopped moving: details that arrive a moment later push the buttons down. */
async function still(button: Locator): Promise<void> {
  let was = "", since = Date.now();
  for (const start = since; Date.now() - start < 15_000 && Date.now() - since < 300; await button.page().waitForTimeout(50)) {
    const now = JSON.stringify(await button.boundingBox({ timeout: 5_000 }));
    if (now !== was) { was = now; since = Date.now(); }
  }
}

/** Every one of these words is on the screen, somewhere a person can see it. */
export async function says(page: Page, ...words: Array<string | RegExp>): Promise<void> {
  for (const w of words) await expect(page.getByText(w).filter({ visible: true }).first()).toBeVisible({ timeout: 30_000 });
}

/** Opens a page of the customer app or Office and waits until it has settled. */
export async function open(page: Page, url: string): Promise<void> {
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await expectSettled(page);
}

/** Presses a "Hold to ..." button until it goes through. */
export async function hold(page: Page, name: string): Promise<void> {
  const button = page.getByRole("button", { name }).filter({ visible: true }).last();
  await button.scrollIntoViewIfNeeded();
  await button.click({ delay: 2_500 });
}

/** The day after tomorrow at 11. */
export async function pickTime(page: Page): Promise<void> {
  await page.getByRole("button", { name: /^Choose \d{4}-/ }).nth(1).click();
  await tap(page, "Time 11:00 am");
}

/** Services, the day after tomorrow at 11, pay, booked. Returns the booking's id. */
export async function bookOnline(c: Customer, serviceIds: string[], pay: { choose?: "Pay in full" | "Reserve with 20%"; rupees: number }): Promise<string> {
  const [first, ...more] = serviceIds;
  await c.page.goto(`${URLS.customer}/book/${first}?vehicleId=${c.car.id}${more.length ? `&extras=${more.join(",")}` : ""}`);
  await pickTime(c.page);
  await tap(c.page, "Continue");
  if (pay.choose) await c.page.getByText(pay.choose, { exact: true }).click();
  const amount = `₹${pay.rupees.toLocaleString("en-IN")}`;
  await tap(c.page, `Pay ${amount} now`);
  await tap(c.page, `Pay ${amount}`);
  // A part payment goes through the booking page to Razorpay's own page.
  if (pay.choose === "Reserve with 20%") {
    await expect(c.page.getByText("Pay to keep your time", { exact: true }).filter({ visible: true }).last()).toBeVisible({ timeout: 30_000 });
    await tap(c.page, `Pay ${amount}`);
    await payOnPage(c.page, pay.rupees);
    await expect(c.page.getByText(/^See you /).filter({ visible: true }).last()).toBeVisible({ timeout: 30_000 });
  } else {
    await payIn(c.page, pay.rupees);
    await expect(c.page).toHaveURL(/\/bookings\/[^/?]+.*pay=paid/, { timeout: 30_000 });
  }
  return /\/bookings\/([^/?]+)/.exec(c.page.url())![1]!;
}
export const jobOf = async (bookingId: string): Promise<Doc> => (await find("jobs", "bookingId", bookingId))[0]!;

/** Team: the car comes in without marks, and the work starts. */
export async function carArrives(team: Page, jobId: string): Promise<void> {
  await team.goto(`${URLS.studio}/jobs/${jobId}`);
  await tap(team, "Car is here");
  await tap(team, "No marks");
  await tap(team, "Car is here");
  await tap(team, "Start work");
}
const HOME = /give car back|take payment/i;
/** Team: ticks every step of whatever work this is, up to a car that can go home. */
export async function finishWork(team: Page): Promise<void> {
  const next = team.getByTestId("step-dock").getByRole("button").filter({ visible: true }).last();
  for (let step = 0; step < 8; step++) {
    // The last button stays locked while money is owed, so only its words matter there. "Done", or a spinner without words, shows for a moment between steps.
    let label = "";
    await expect(async () => { label = await next.innerText({ timeout: 500 }); expect(HOME.test(label) || (label.trim() !== "" && !/^Done(,|$)/.test(label) && (await next.isEnabled()))).toBe(true); }).toPass({ timeout: 45_000 });
    if (HOME.test(label)) return;
    const open = team.getByRole("checkbox", { checked: false }).filter({ visible: true });
    // The last tick of one piece of work opens the next piece, so look at the first open tick each time.
    while (await open.count()) {
      const words = (await open.first().innerText({ timeout: 1_000 }).catch(() => "")).split("\n")[0];
      if (!words) continue;
      // The card can move on by itself between reading and tapping; then there is nothing left to tap.
      if (!(await open.filter({ hasText: words }).first().click({ timeout: 2_000 }).then(() => true, () => false))) continue;
      await expect(open.filter({ hasText: words })).toHaveCount(0);
    }
    // Only the button that was read: when the card has moved on by itself, its next button is not this step's to tap.
    if (!(await next.filter({ hasText: label }).click({ timeout: 5_000 }).then(() => true, () => false))) continue;
    // Film and coatings ask what was really used, for the warranty card.
    const used = team.getByRole("button", { name: /^Yes, this was/ }).filter({ visible: true });
    await expect(async () => { if (await used.count()) await used.click({ timeout: 1_000 }).catch(() => undefined); await expect(next).not.toHaveText(label, { timeout: 500 }); }).toPass({ timeout: 45_000 });
  }
  throw new Error("the work never reached a car that can go home");
}
/** Team: takes what is left in cash. The amount is already filled in, and must be the expected one. */
export async function takeCash(team: Page, rupees: number): Promise<void> {
  const amount = `₹${rupees.toLocaleString("en-IN")}`;
  // Something already paid: one tap on what is left. Nothing paid yet: the bill opens and asks for a tick first.
  const first = team.getByRole("button", { name: "Take payment", exact: true }).filter({ visible: true });
  const rest = team.getByRole("button", { name: `${amount} cash received`, exact: true }).filter({ visible: true });
  await expect(first.or(rest).first()).toBeVisible();
  if (await rest.count()) return tap(team, `${amount} cash received`);
  await first.click();
  await team.getByRole("checkbox", { name: `I have ${amount} in cash` }).filter({ visible: true }).click();
  await tap(team, `Save ${amount} cash`);
}
export async function giveBack(team: Page): Promise<void> {
  await tap(team, "Give car back");
  await tap(team, "Give the car back");
  await expect(team.getByText("Handed over", { exact: true }).filter({ visible: true }).first()).toBeVisible();
}
