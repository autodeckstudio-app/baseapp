/** Whole journeys, part 2: film we order, a garage price, and several services in one visit. */
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { URLS } from "../playwright.config";
import { billsOf, bookOnline, carArrives, dueNow, finishWork, find, freshServer, giveBack, jobOf, newCustomer, open, openOffice, openTeam, payOnPage, pickTime, read, says, seeded, takeCash, tap, write } from "./journey-kit";

test.skip(!seeded, "needs the emulator and its seed data");

let team: Page, office: Page;
test.beforeAll(async ({ browser }) => {
  await freshServer();
  team = await openTeam(browser);
  office = await openOffice(browser);
});

test("film we order: half now, ordered, arrived, time picked, fitted, warranty card", async ({ browser }) => {
  // None on the shelf, so this film is ordered for the car.
  await open(office, `${URLS.admin}/orders`);
  await tap(office, "Stock");
  await tap(office, /^Garware Plus/);
  const shelf = office.getByLabel("On the shelf, cars");
  await expect(shelf).toBeVisible();
  await shelf.fill("0");
  const count = office.getByRole("button", { name: "Start counting", exact: true });
  if (await count.count()) { await count.click(); await expect(count).toHaveCount(0); }

  const c = await newCustomer(browser, "Film");
  await open(c.page, `${URLS.customer}/book/svc-ppf-garware-plus?vehicleId=${c.car.id}`);
  await says(c.page, "We order this for you", "₹95,000", "₹47,500");
  await tap(c.page, "Pay 50% now");
  await tap(c.page, "Pay ₹47,500");
  await payOnPage(c.page, 47_500);
  await says(c.page, "We are ordering it");
  const id = /\/bookings\/([^/?]+)/.exec(c.page.url())![1]!;

  await open(office, `${URLS.admin}/orders`);
  await tap(office, new RegExp(`^Garware Plus.*${c.name}`));
  await tap(office, "Ordered");
  await tap(office, "Product received");

  await open(c.page, `${URLS.customer}/bookings/${id}`);
  await says(c.page, "It is here");
  await tap(c.page, "Pick a time");
  await pickTime(c.page);
  await tap(c.page, "Confirm this time");
  await says(c.page, "Your time is set");

  await dueNow(id);
  const job = await jobOf(id);
  await carArrives(team, job.id);
  await finishWork(team);
  await takeCash(team, 47_500);
  await giveBack(team);

  const bills = await billsOf(job.id);
  expect(bills).toHaveLength(1);
  expect(bills[0]!["total"]).toBe(9_500_000);
  await open(c.page, `${URLS.customer}/bookings/${id}`);
  await says(c.page, "All done", "Your warranty card", /5 years/);
});

test("garage: inspected, priced, agreed in the app, repaired, paid", async ({ browser }) => {
  const c = await newCustomer(browser, "Garage");
  await open(c.page, `${URLS.customer}/visit?services=menu-garage-repairs`);
  await c.page.getByRole("button", { name: /^Choose \d{4}-/ }).nth(1).click();
  await c.page.getByRole("button", { name: /^(Morning|Afternoon|Evening),/, disabled: false }).or(c.page.getByRole("radio", { name: /^(Morning|Afternoon|Evening),/, disabled: false })).first().click();
  await tap(c.page, "Book free inspection");
  await says(c.page, "Visit booked");
  // The day has come.
  const visit = (await find("visitRequests", "customerId", c.id))[0]!;
  await write(`visitRequests/${visit.id}`, { day: new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10), window: "evening" });

  await open(team, URLS.studio);
  await team.getByText(new RegExp(c.car.plate.slice(-4))).filter({ visible: true }).first().click();
  await tap(team, "Car is here");
  await expect(team).toHaveURL(/\/walkin/);
  await tap(team, "Car is here");
  await tap(team, "No marks");
  await tap(team, "Save");
  await tap(team, "Write price");
  await team.getByRole("textbox", { name: "What we found" }).filter({ visible: true }).fill("Front brake pads are worn.");
  await team.getByLabel("Line 1 description").filter({ visible: true }).fill("Front brake pads");
  await team.getByLabel("Line 1 amount in rupees").filter({ visible: true }).fill("2400");
  await tap(team, "Add labour");
  await team.getByLabel("Line 2 description").filter({ visible: true }).fill("Fitting");
  await team.getByLabel("Line 2 amount in rupees").filter({ visible: true }).fill("600");
  await tap(team, "Send to office");
  await says(team, "The office is checking the price");
  await expect.poll(async () => (await find("jobs", "customerId", c.id)).length).toBe(1);
  const look = (await find("jobs", "customerId", c.id))[0]!;

  await open(office, `${URLS.admin}/garage-prices`);
  await tap(office, new RegExp(c.name));
  await office.getByLabel("How long").selectOption({ label: "2 hours" });
  await tap(office, "Send to the customer");
  await says(office, "Sent. They answer in the app");

  await open(c.page, URLS.customer);
  await says(c.page, "Your price is ready");
  await c.page.getByText("Your price is ready").filter({ visible: true }).first().click();
  await tap(c.page, "Accept this quote");
  await tap(c.page, /^Pick a time/);
  await tap(c.page, "Time 11:00 am");
  await c.page.getByRole("checkbox", { name: /I agree/ }).filter({ visible: true }).click();
  await tap(c.page, "Book this time");
  await expect(c.page).toHaveURL(/\/bookings\/[^/?]+/, { timeout: 30_000 });
  await says(c.page, "₹3,000");
  const id = /\/bookings\/([^/?]+)/.exec(c.page.url())![1]!;

  // The car went home after the free look, and comes back for the work.
  await open(team, `${URLS.studio}/jobs/${look.id}`);
  await tap(team, "Car collected");
  await tap(team, "Yes, car collected");
  await expect.poll(async () => (await read(`jobs/${look.id}`))!["status"]).toBe("CANCELLED");
  await dueNow(id);
  const job = await jobOf(id);
  await carArrives(team, job.id);
  await finishWork(team);
  await takeCash(team, 3_000);
  await giveBack(team);

  const bills = await billsOf(job.id);
  expect(bills.map((b) => b["total"])).toEqual([300_000]);
  await open(c.page, `${URLS.customer}/bookings/${id}`);
  await says(c.page, "All done");
  await open(office, `${URLS.admin}/jobs/${job.id}`);
  await says(office, "Handed over", "₹3,000", "Paid");
});

test("two services in one visit: 20% now, both done, the rest in cash, one bill", async ({ browser }) => {
  const c = await newCustomer(browser, "Two");
  const id = await bookOnline(c, ["svc-wash-regular", "menu-garage-inspection"], { choose: "Reserve with 20%", rupees: 320 });
  await says(c.page, "₹1,280");
  await dueNow(id);
  const job = await jobOf(id);
  await carArrives(team, job.id);
  await finishWork(team);
  await takeCash(team, 1_280);
  await giveBack(team);

  const bills = await billsOf(job.id);
  expect(bills).toHaveLength(1);
  expect(bills[0]!["total"]).toBe(160_000);
  expect(bills[0]!["lineItems"]).toHaveLength(2);
  // The bay kept for the second service is free again, however early the car went home.
  expect((await find("bayReservations", "bookingId", id)).map((r) => r["status"]).filter((s) => s === "active")).toEqual([]);
  await open(c.page, `${URLS.customer}/bookings/${id}`);
  await says(c.page, "Paid when booking", "₹320", "Paid at the studio", "₹1,280");
});
