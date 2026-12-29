/** Whole journeys, part 3: money after booking. Extra work, paying later, a walk-in with cash, the store. */
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { URLS } from "../playwright.config";
import { billsOf, bookOnline, carArrives, dueNow, finishWork, find, freshServer, giveBack, jobOf, newCustomer, open, openOffice, openTeam, payIn, read, says, seeded, takeCash, tap } from "./journey-kit";

test.skip(!seeded, "needs the emulator and its seed data");

let team: Page, office: Page;
test.beforeAll(async ({ browser }) => {
  await freshServer();
  team = await openTeam(browser);
  office = await openOffice(browser);
});

test("extra work: asked, agreed in the app, done, and on one bill", async ({ browser }) => {
  const c = await newCustomer(browser, "Extra");
  const id = await bookOnline(c, ["svc-wash-regular"], { rupees: 600 });
  await dueNow(id);
  const job = await jobOf(id);
  await carArrives(team, job.id);
  await tap(team, "More");
  await tap(team, /^Found something more/);
  await tap(team, /^Ask the customer/);
  await tap(team, /^Type the work/);
  await team.getByLabel("Line 1 description").filter({ visible: true }).fill("Tar removal");
  await team.getByLabel("Line 1 amount in rupees").filter({ visible: true }).fill("450");
  await team.getByLabel("Why").filter({ visible: true }).fill("Tar on both doors.");
  await tap(team, "Send for a yes");
  await says(team, /Waiting for a yes/);

  await open(c.page, URLS.customer);
  await says(c.page, "We need your yes");
  await tap(c.page, /See it/);
  await tap(c.page, "Approve");
  await tap(c.page, "Yes, do it");
  await says(c.page, "You said yes");

  await open(team, `${URLS.studio}/jobs/${job.id}`);
  await finishWork(team);
  await takeCash(team, 450);
  await giveBack(team);
  expect((await billsOf(job.id)).map((b) => b["total"])).toEqual([105_000]);
  await open(c.page, `${URLS.customer}/bookings/${id}`);
  await says(c.page, "Paid when booking", "₹600", "Paid at the studio", "₹450");
});

test("pays later: the Team asks, Office allows it, the car goes home, the rest is paid in the app", async ({ browser }) => {
  const c = await newCustomer(browser, "Later");
  const id = await bookOnline(c, ["menu-garage-inspection"], { choose: "Reserve with 20%", rupees: 200 });
  await dueNow(id);
  const job = await jobOf(id);
  await carArrives(team, job.id);
  await finishWork(team);
  await tap(team, "Customer pays later");
  await team.getByLabel("When will the customer pay?").filter({ visible: true }).fill("On Friday");
  await tap(team, "Ask the office");
  await says(team, /You asked the office/);

  await open(office, `${URLS.admin}/office-requests`);
  await tap(office, new RegExp(`Can they pay later.*${c.name}`));
  await says(office, c.name);
  await tap(office, "Yes, ₹800 later");
  await expect.poll(async () => (await read(`jobs/${job.id}`))!["payLater"] ?? null, { timeout: 30_000 }).not.toBeNull();

  await open(team, `${URLS.studio}/jobs/${job.id}`);
  await giveBack(team);
  expect((await billsOf(job.id)).map((b) => b["total"])).toEqual([100_000]);
  await open(c.page, `${URLS.customer}/bookings/${id}`);
  await says(c.page, "Still to pay", "₹800");
  await tap(c.page, "Pay balance ₹800");
  await payIn(c.page, 800);
  await says(c.page, "Paid in the app");
  expect(await read(`jobs/${job.id}`)).toMatchObject({ status: "DELIVERED", paymentStatus: "paid" });
  expect(await billsOf(job.id)).toHaveLength(1);
});

test("walk-in: a new car at the door, washed, paid in cash", async () => {
  const n = String(Date.now()).slice(-8), plate = `GJ01ZY${n.slice(-4)}`;
  await open(team, `${URLS.studio}/walkin`);
  const field = (label: string, value: string) => team.getByLabel(label, { exact: true }).filter({ visible: true }).fill(value);
  await field("Number plate", plate);
  await tap(team, "Hyundai");
  await tap(team, "Creta");
  await field("Year", "2022");
  await tap(team, "White");
  await field("Mobile", `98${n}`);
  await field("Name", "ZZ-QA Walkin");
  await tap(team, "Wash");
  await tap(team, /^Regular Wash/);
  await tap(team, "Car is here");
  await tap(team, "No marks");
  await tap(team, "Save");
  await finishWork(team);
  await takeCash(team, 600);
  await giveBack(team);

  const person = (await find("customers", "phone", `+9198${n}`))[0]!;
  const job = (await find("jobs", "customerId", person.id))[0]!;
  expect(job).toMatchObject({ status: "DELIVERED", paymentStatus: "paid" });
  expect((await billsOf(job.id)).map((b) => b["total"])).toEqual([60_000]);
  await open(office, `${URLS.admin}/jobs/${job.id}`);
  await says(office, "Handed over", "₹600", "Paid");
});

test("store: ordered in the app, packed, collected, paid, billed", async ({ browser }) => {
  const item = `ZZ-QA Spray ${String(Date.now()).slice(-5)}`;
  await open(office, `${URLS.admin}/store`);
  await tap(office, "Add an item");
  await office.getByRole("textbox", { name: "Name", exact: true }).fill(item);
  await office.getByLabel(/^Price, ₹/).fill("499");
  await office.getByLabel("About it").fill("A quick shine at home.");
  await office.getByLabel("Name of option 1").fill("250 ml");
  await office.getByLabel("How many of option 1").fill("3");
  await tap(office, "Put on the shelf");
  await expect(office.getByRole("button", { name: new RegExp(`^${item}.*3 left`) })).toBeVisible({ timeout: 30_000 });
  const closed = office.getByRole("button", { name: /^Closed to customers/ });
  if (await closed.count()) {
    await closed.click();
    await tap(office, "Open");
    await tap(office, "Save");
    await expect(office.getByRole("button", { name: /^Open to customers/ })).toBeVisible({ timeout: 30_000 });
  }

  const c = await newCustomer(browser, "Store");
  await open(c.page, `${URLS.customer}/store`);
  await tap(c.page, new RegExp(`^${item}`));
  await tap(c.page, "Add to bag");
  await tap(c.page, "See your bag");
  await tap(c.page, "Place order");
  await says(c.page, "Order placed");
  const order = (await find("storeOrders", "customerId", c.id))[0]!;

  await open(office, `${URLS.admin}/store`);
  await tap(office, new RegExp(`^${c.name} ${item}`));
  const panel = office.getByRole("dialog");
  await panel.getByRole("button", { name: "Mark packed", exact: true }).click();
  await panel.getByRole("button", { name: "Ready to collect", exact: true }).click({ timeout: 30_000 });
  await panel.getByRole("button", { name: "Take ₹499 and finish", exact: true }).click({ timeout: 30_000 });
  await says(office, "Paid and done.");

  await open(c.page, `${URLS.customer}/store/order/${order.id}`);
  await says(c.page, "Collected", "Paid", "₹499", "Bill");
});
