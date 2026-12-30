/** Whole journeys, part 1: a wash from booking to bill, and every way it can end early. */
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { URLS } from "../playwright.config";
import { billsOf, bookOnline, carArrives, closingTime, dueNow, finishWork, freshServer, giveBack, hold, jobOf, moveVisit, newCustomer, open, openOffice, openTeam, payInTab, pickTime, find, read, says, seeded, sentBack, tap } from "./journey-kit";

test.skip(!seeded, "needs the emulator and its seed data");

const WASH = "svc-wash-regular";
let team: Page, office: Page;
test.beforeAll(async ({ browser }) => {
  await freshServer();
  team = await openTeam(browser);
  office = await openOffice(browser);
});

test("a wash: booked and paid in the app, washed, handed over, billed", async ({ browser }) => {
  const c = await newCustomer(browser, "Wash");
  const id = await bookOnline(c, [WASH], { rupees: 600 });
  await dueNow(id);
  const job = await jobOf(id);
  await carArrives(team, job.id);
  await finishWork(team);
  await giveBack(team);

  await open(c.page, `${URLS.customer}/bookings/${id}`);
  await says(c.page, "All done");
  const bills = await billsOf(job.id);
  expect(bills).toHaveLength(1);
  expect(bills[0]!["total"]).toBe(60_000);
  await open(office, `${URLS.admin}/jobs/${job.id}`);
  await says(office, "Handed over", "₹600", "Paid");
});

test("cancelled in time: all the money goes back", async ({ browser }) => {
  const c = await newCustomer(browser, "Cancel");
  const id = await bookOnline(c, [WASH], { rupees: 600 });
  await open(c.page, `${URLS.customer}/bookings/${id}`);
  await tap(c.page, "Cancel booking");
  await says(c.page, "Free to cancel");
  await hold(c.page, "Hold to cancel booking");
  await says(c.page, "Cancelled");

  // Only the owner sends money back, with one tap.
  await open(office, `${URLS.admin}/bookings/${id}`);
  await tap(office, "Approve ₹600 refund");
  await sentBack(id, 600);
  expect((await read(`bookings/${id}`))!["status"]).toBe("CANCELLED");
});

test("cancelled late: 20% is the charge, the rest goes back", async ({ browser }) => {
  const c = await newCustomer(browser, "Late");
  const id = await bookOnline(c, [WASH], { rupees: 600 });
  await moveVisit(id, 2);
  await open(c.page, `${URLS.customer}/bookings/${id}`);
  await tap(c.page, "Cancel booking");
  await says(c.page, "Cancellation charge", "₹120", "Your refund", "₹480");
  await hold(c.page, "Hold to cancel booking");
  await says(c.page, "Cancelled");

  await open(office, `${URLS.admin}/bookings/${id}`);
  await tap(office, "Approve ₹480 refund");
  await sentBack(id, 480);
});

test("missed once: a free new time. Missed again: it ends, and the rest goes back", async ({ browser }) => {
  const c = await newCustomer(browser, "Missed");
  const id = await bookOnline(c, [WASH], { rupees: 600 });
  await moveVisit(id, -26);
  closingTime();
  await open(c.page, `${URLS.customer}/bookings/${id}`);
  await says(c.page, "Pick a new time");
  await tap(c.page, "Pick a time");
  await pickTime(c.page);
  await tap(c.page, "Confirm new time");
  await says(c.page, "Your new time is set");

  await moveVisit(id, -26);
  closingTime();
  await open(c.page, `${URLS.customer}/bookings/${id}`);
  await says(c.page, "This booking ended");
  expect((await read(`bookings/${id}`))!["status"]).toBe("CANCELLED");

  await open(office, `${URLS.admin}/bookings/${id}`);
  await tap(office, "Charge ₹120, refund ₹480");
  await tap(office, "Yes, save");
  await tap(office, "Approve ₹480 refund");
  await sentBack(id, 480);
  await open(c.page, `${URLS.customer}/bookings/${id}`);
  await says(c.page, "₹480", "Back to the way you paid");
});

test("Club: joined in the app, a free wash booked, one used", async ({ browser }) => {
  if (!(await find("membershipPlans", "name", "ZZ-QA Silver")).length) {
    await open(office, `${URLS.admin}/memberships`);
    await tap(office, "Add a plan");
    await office.getByLabel("Name customers see").fill("ZZ-QA Silver");
    await office.getByLabel(/^A month, ₹/).fill("999");
    await office.getByLabel(/^Washes a month/).fill("4");
    await tap(office, "Put it on sale");
    await expect.poll(async () => (await find("membershipPlans", "name", "ZZ-QA Silver")).length, { timeout: 30_000 }).toBe(1);
  }
  const c = await newCustomer(browser, "Club");
  await open(c.page, `${URLS.customer}/membership`);
  await tap(c.page, "Join");
  await payInTab(c.page, () => tap(c.page, "Pay online"), 999);
  await says(c.page, "You are a member");
  // Buying the plan makes a bill for the money paid, and the customer can open it.
  await open(c.page, `${URLS.customer}/membership`);
  await c.page.getByTestId("club-bill").click();
  await expect(c.page).toHaveURL(/\/invoice\/INV-/, { timeout: 30_000 });
  await says(c.page, "₹999");

  await open(c.page, `${URLS.customer}/book/${WASH}?vehicleId=${c.car.id}`);
  await pickTime(c.page);
  await tap(c.page, "Continue");
  await tap(c.page, "Use a Club wash");
  await tap(c.page, "Confirm booking");
  await expect(c.page).toHaveURL(/\/bookings\/[^/?]+/, { timeout: 30_000 });
  await says(c.page, "Covered by your membership");
  const id = /\/bookings\/([^/?]+)/.exec(c.page.url())![1]!;

  await dueNow(id);
  const job = await jobOf(id);
  await carArrives(team, job.id);
  await finishWork(team);
  // Nothing to take: the car goes home and the plan pays, in the same tap.
  await giveBack(team);
  expect(await read(`jobs/${job.id}`)).toMatchObject({ status: "DELIVERED", paymentStatus: "paid", settlementKind: "membership_covered" });
  await open(c.page, `${URLS.customer}/membership`);
  await says(c.page, /3 of 4 washes left/);
});
