/**
 * QA rule C plus the owner's single cross-app scenario.
 *
 * Anything Admin starts must show on Studio (Today, Jobs, Calendar read the
 * same getStudioJobs query) and, when it is linked to a customer, the customer
 * sees status, price, invoice and notices but nothing internal.
 *
 * The cross-app chain acts as one role, then checks what the other two see:
 * admin books for a customer, Studio sees it, the customer sees it, staff
 * checks the car in and works through the stages, staff edits the price, the
 * catalogue stays the same, the log and alert exist, staff records payment,
 * and the invoice is the same for all three.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { createBooking } from "../../functions/booking/createBooking.js";
import { rescheduleBooking } from "../../functions/booking/rescheduleBooking.js";
import { getStudioJobs } from "../../functions/job/getStudioJobs.js";
import { getCustomerJobs } from "../../functions/customer/getCustomerJobs.js";
import { setJobPrices } from "../../functions/job/setJobPrices.js";
import { recordManualPayment } from "../../functions/payment/recordManualPayment.js";
import { onAuditLogCreated } from "../../functions/notification/onAuditLogCreated.js";
import { stageFixture as advanceJobStatus } from "../emulator/stage-fixture.js";
import { seedQaWorld, auth, call, db, job, booking, service, auditFor, notificationsFor, invoicesFor, qaId, type Ctx } from "./qa-fixtures.js";
import type { Booking, ServiceJob } from "@autodeck/core";

let c: Ctx;
beforeAll(async () => { c = await seedQaWorld(); });

function istDate(daysAhead: number): string {
  const d = new Date(Date.now() + 5.5 * 3600_000 + daysAhead * 86_400_000);
  return d.toISOString().slice(0, 10);
}

async function adminBooks(note?: string, daysAhead = 2, time = "11:00") {
  const res = await call<{ booking: Booking }>(createBooking, auth.admin(c), {
    serviceId: c.washServiceId, vehicleId: c.customerA.vehicleId, vehicleCategory: "suv", studioId: c.studioId,
    scheduledDate: istDate(daysAhead), scheduledTime: time, idempotencyKey: qaId("idem"), onBehalfOfCustomerId: c.customerA.id, payMode: "studio",
    ...(note ? { notes: note } : {}),
  });
  const jobs = await db().collection("jobs").where("bookingId", "==", res.booking.id).get();
  return { booking: res.booking, job: jobs.docs[0]?.data() as ServiceJob };
}

const studioDay = (date: string, a = auth.staff(c)) => call<{ jobs: ServiceJob[] }>(getStudioJobs, a, { studioId: c.studioId, date });
const customerSees = (a = auth.customer(c)) => call<{ jobs: Array<Record<string, unknown>> }>(getCustomerJobs, a, {});

describe("QA C: admin-started work shows on Studio and to the customer", () => {
  it("C1 an admin booking for a customer appears on Studio for that day with the same price", async () => {
    const { booking: b, job: j } = await adminBooks();
    expect(j).toBeDefined();
    expect(b.customerId).toBe(c.customerA.id);
    const day = await studioDay(b.scheduledDate);
    const onStudio = day.jobs.find((x) => x.id === j.id);
    expect(onStudio?.totalAmount).toBe(b.totalAmount);
  });

  it("C2 the customer sees the same job and price, with no staff identity or notes", async () => {
    const { booking: b, job: j } = await adminBooks();
    const mine = await customerSees();
    const seen = mine.jobs.find((x) => x["id"] === j.id);
    expect(seen?.["totalAmount"]).toBe(b.totalAmount);
    expect(seen?.["assignedEmployeeId"]).toBeNull();
    expect(seen?.["studioNotes"]).toBeNull();
  });

  it("C3 the other customer and the other studio's staff do not see it", async () => {
    const { booking: b, job: j } = await adminBooks();
    const other = await customerSees(auth.customer(c, "B"));
    expect(other.jobs.some((x) => x["id"] === j.id)).toBe(false);
    await expect(call(getStudioJobs, auth.otherStaff(c), { studioId: c.studioId, date: b.scheduledDate })).rejects.toThrow();
  });

  it("C4 an admin reschedule moves the job on Studio's calendar and the customer's booking", async () => {
    const { booking: b, job: j } = await adminBooks(undefined, 3, "12:00");
    const newDate = istDate(5);
    await call(rescheduleBooking, auth.admin(c), { bookingId: b.id, newDate, newTime: "15:00", idempotencyKey: qaId("resched") });
    expect((await studioDay(newDate)).jobs.some((x) => x.id === j.id)).toBe(true);
    expect((await studioDay(b.scheduledDate)).jobs.some((x) => x.id === j.id)).toBe(false);
    expect((await booking(b.id)).scheduledDate).toBe(newDate);
  });

  // KNOWN ISSUE QA-03 (owner decision needed): Admin > Customer > Book on behalf has
  // a "Note (optional)" field that is saved as booking.notes, and the customer's
  // booking page shows booking.notes as "Notes". An office-only remark typed there
  // reaches the customer. it.fails documents today's behaviour; flip to it() once
  // the office note is kept internal or the field is relabelled for the customer.
  it.fails("C5 an office note typed while booking on behalf stays internal", async () => {
    const { booking: b } = await adminBooks("ZZ-QA OFFICE ONLY: ask for cash first");
    const stored = await booking(b.id);
    expect(JSON.stringify(stored)).not.toMatch(/OFFICE ONLY/);
  });
});

describe("QA cross-app scenario: admin books, staff works and edits price, all three agree", () => {
  it("X1 one job from booking to invoice, checked from Admin, Studio and Customer at every step", async () => {
    const catalogueBefore = await service(c.washServiceId);

    // Admin acts.
    const { booking: b, job: j0 } = await adminBooks(undefined, 0, "23:30").catch(() => adminBooks(undefined, 1, "10:00"));
    // Studio sees it.
    expect((await studioDay(b.scheduledDate)).jobs.some((x) => x.id === j0.id)).toBe(true);
    // Customer sees it.
    expect((await customerSees()).jobs.some((x) => x["id"] === j0.id)).toBe(true);

    // Staff checks the car in and starts work; the customer sees each stage.
    for (const expected of ["VEHICLE_RECEIVED", "IN_PROGRESS"]) {
      await advanceJobStatus.run({ data: { jobId: j0.id }, auth: auth.staff(c) } as never);
      expect((await job(j0.id)).status).toBe(expected);
      const seen = (await customerSees()).jobs.find((x) => x["id"] === j0.id);
      expect(seen?.["status"]).toBe(expected);
    }

    // Staff edits the price on this job only.
    await call(setJobPrices, auth.staff(c), { jobId: j0.id, mainPaise: 65000, reason: "ZZ-QA heavy mud, extra pre-wash" });
    const priced = await job(j0.id);
    expect(await service(c.washServiceId)).toEqual(catalogueBefore);
    expect((await booking(b.id)).totalAmount).toBe(priced.totalAmount);
    expect(await auditFor(j0.id, "job.price_overridden")).toHaveLength(1);
    const log = (await db().collection("auditLog").where("entityId", "==", j0.id).where("action", "==", "job.price_overridden").limit(1).get()).docs[0]!;
    await onAuditLogCreated.run({ data: log, params: { logId: log.id } } as never);
    expect((await notificationsFor(c.adminUid)).some((n) => n["type"] === "price_alert_staff")).toBe(true);
    expect((await notificationsFor(c.customerA.id)).some((n) => n["title"] === "Price updated")).toBe(true);
    expect((await customerSees()).jobs.find((x) => x["id"] === j0.id)?.["totalAmount"]).toBe(priced.totalAmount);

    // Staff records cash; one invoice, same amount everywhere.
    await call(recordManualPayment, auth.staff(c), { jobId: j0.id, method: "cash" });
    const inv = await invoicesFor(j0.id);
    expect(inv).toHaveLength(1);
    expect(inv[0]!["total"]).toBe(priced.totalAmount);
    expect(inv[0]!["customerId"]).toBe(c.customerA.id);
    const custView = (await customerSees()).jobs.find((x) => x["id"] === j0.id);
    expect(custView?.["paymentStatus"]).toBe("paid");
    // The customer's booking page opens the invoice from the payment record.
    const pay = (await db().collection("payments").where("jobId", "==", j0.id).get()).docs.map((d) => d.data());
    expect(pay).toHaveLength(1);
    expect(pay[0]!["invoiceId"]).toBe(inv[0]!["id"]);
    expect(pay[0]!["customerId"]).toBe(c.customerA.id);
    expect((await studioDay(b.scheduledDate)).jobs.find((x) => x.id === j0.id)?.paymentStatus).toBe("paid");
  });
});
