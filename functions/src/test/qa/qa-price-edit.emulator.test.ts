/**
 * QA rule B: price edits are per job only.
 *
 * Staff or admin edits a price on one job (main line, up or down, with a
 * reason). Only that job and its booking change. The catalogue and every
 * other job stay as they were. Each edit writes one Price changes log row (the
 * audit log entry the admin page reads), raises an alert for every active
 * admin, and sends the customer a plain "Price updated" notice. Once an
 * invoice exists the price is locked.
 *
 * Mechanics of setJobPrices are covered in set-job-prices.emulator.test.ts;
 * this suite checks the cross-app side effects the owner asked for.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { setJobPrices } from "../../functions/job/setJobPrices.js";
import { recordManualPayment } from "../../functions/payment/recordManualPayment.js";
import { onAuditLogCreated } from "../../functions/notification/onAuditLogCreated.js";
import { stageFixture as advanceJobStatus } from "../emulator/stage-fixture.js";
import { seedQaWorld, quoteWalkIn, auth, call, db, job, booking, service, auditFor, notificationsFor, invoicesFor, type Ctx } from "./qa-fixtures.js";

let c: Ctx;
beforeAll(async () => { c = await seedQaWorld(); });

async function fireAudit(entityId: string, action: string) {
  const snap = await db().collection("auditLog").where("entityId", "==", entityId).where("action", "==", action).orderBy("createdAt", "desc").limit(1).get();
  const doc = snap.docs[0];
  if (!doc) throw new Error(`No audit log for ${action} on ${entityId}`);
  await onAuditLogCreated.run({ data: doc, params: { logId: doc.id } } as never);
}

describe("QA B: a price edit changes one job only", () => {
  it("B1 staff raises one job: catalogue and a second job on the same service are untouched", async () => {
    const svcBefore = await service(c.quoteServiceId);
    const first = await quoteWalkIn(c);
    const second = await quoteWalkIn(c, "staff", "B");

    await call(setJobPrices, auth.staff(c), { jobId: first.job.id, mainPaise: 450000, reason: "ZZ-QA brake pads and labour" });

    expect((await job(first.job.id)).totalAmount).toBeGreaterThan(0);
    expect((await booking(first.bookingId)).totalAmount).toBe((await job(first.job.id)).totalAmount);
    expect(await service(c.quoteServiceId)).toEqual(svcBefore);
    expect((await job(second.job.id)).totalAmount).toBe(second.job.totalAmount);
  });

  it("B2 price down with a reason is allowed before payment, and the new total is what payment charges", async () => {
    const w = await quoteWalkIn(c);
    await call(setJobPrices, auth.staff(c), { jobId: w.job.id, mainPaise: 500000, reason: "ZZ-QA first price" });
    await call(setJobPrices, auth.admin(c), { jobId: w.job.id, mainPaise: 420000, reason: "ZZ-QA goodwill discount" });
    const priced = await job(w.job.id);
    await advanceJobStatus.run({ data: { jobId: w.job.id }, auth: auth.staff(c) } as never);
    await call(recordManualPayment, auth.staff(c), { jobId: w.job.id, method: "cash" });
    const inv = await invoicesFor(w.job.id);
    expect(inv).toHaveLength(1);
    expect(inv[0]!["total"] ?? inv[0]!["totalAmount"]).toBe(priced.totalAmount);
  });

  it("B3 every edit writes one Price changes log row with who, why, before and after", async () => {
    const w = await quoteWalkIn(c);
    await call(setJobPrices, auth.staff(c), { jobId: w.job.id, mainPaise: 300000, reason: "ZZ-QA set price" });
    await call(setJobPrices, auth.staff(c), { jobId: w.job.id, mainPaise: 320000, reason: "ZZ-QA extra bolt" });
    const rows = await auditFor(w.job.id, "job.price_overridden");
    expect(rows).toHaveLength(2);
    for (const r of rows) {
      expect(r["tenantId"]).toBe(c.tenantId);
      expect(r["performedBy"]).toBe(c.staffUid);
      expect(String((r["metadata"] as Record<string, unknown>)["reason"])).toMatch(/^ZZ-QA/);
      expect(typeof (r["before"] as Record<string, unknown>)["totalAmount"]).toBe("number");
      expect(typeof (r["after"] as Record<string, unknown>)["totalAmount"]).toBe("number");
    }
  });

  it("B4 each edit alerts every active admin and tells the customer 'Price updated'", async () => {
    const w = await quoteWalkIn(c);
    await call(setJobPrices, auth.staff(c), { jobId: w.job.id, mainPaise: 610000, reason: "ZZ-QA rotor skimming added" });
    await fireAudit(w.job.id, "job.price_overridden");

    const adminInbox = await notificationsFor(c.adminUid);
    expect(adminInbox.some((n) => n["type"] === "price_alert_staff" && /Price changed/.test(String(n["title"])))).toBe(true);

    const customerInbox = await notificationsFor(c.customerA.id);
    const notice = customerInbox.find((n) => n["type"] === "price_changed");
    expect(notice?.["title"]).toBe("Price updated");
    // The customer notice is plain: no staff name, no reason, no internal wording.
    expect(String(notice?.["body"])).not.toMatch(/ZZ-QA rotor|Staff|reason/i);
  });

  it("B4b an active owner (superadmin) account also gets the price alert (QA-04)", async () => {
    const owner = `ZZ-QA-owner-${Date.now()}`;
    const now = new Date().toISOString();
    await db().collection("employees").doc(owner).set({ id: owner, tenantId: c.tenantId, studioId: null, authUid: owner, name: "ZZ-QA Owner", email: `${owner.toLowerCase()}@qa.invalid`, phone: null, role: "superadmin", active: true, createdAt: now, updatedAt: now });
    const w = await quoteWalkIn(c);
    await call(setJobPrices, auth.staff(c), { jobId: w.job.id, mainPaise: 620000, reason: "ZZ-QA owner alert" });
    await fireAudit(w.job.id, "job.price_overridden");
    const inbox = await notificationsFor(owner);
    expect(inbox.some((n) => n["type"] === "price_alert_staff" && /Price changed/.test(String(n["title"])))).toBe(true);
    await db().collection("employees").doc(owner).delete();
  });

  it("B5 staff of another studio cannot edit this job, and a customer never can", async () => {
    const w = await quoteWalkIn(c);
    await expect(call(setJobPrices, auth.otherStaff(c), { jobId: w.job.id, mainPaise: 100000, reason: "ZZ-QA wrong studio" })).rejects.toThrow();
    await expect(call(setJobPrices, auth.customer(c), { jobId: w.job.id, mainPaise: 100000, reason: "ZZ-QA customer try" })).rejects.toThrow();
    expect((await auditFor(w.job.id, "job.price_overridden"))).toHaveLength(0);
  });

  it("B6 the price is locked once the invoice is issued, for staff and admin", async () => {
    const w = await quoteWalkIn(c);
    await call(setJobPrices, auth.staff(c), { jobId: w.job.id, mainPaise: 250000, reason: "ZZ-QA priced" });
    await advanceJobStatus.run({ data: { jobId: w.job.id }, auth: auth.staff(c) } as never);
    await call(recordManualPayment, auth.staff(c), { jobId: w.job.id, method: "cash" });
    expect(await invoicesFor(w.job.id)).toHaveLength(1);
    await expect(call(setJobPrices, auth.staff(c), { jobId: w.job.id, mainPaise: 300000, reason: "ZZ-QA after invoice" })).rejects.toThrow(/invoice|payment/i);
    await expect(call(setJobPrices, auth.admin(c), { jobId: w.job.id, mainPaise: 300000, reason: "ZZ-QA admin after invoice" })).rejects.toThrow(/invoice|payment/i);
  });

  it("B7 a reason is required and a zero or negative total is refused", async () => {
    const w = await quoteWalkIn(c);
    await expect(call(setJobPrices, auth.staff(c), { jobId: w.job.id, mainPaise: 200000, reason: "" })).rejects.toThrow();
    await expect(call(setJobPrices, auth.staff(c), { jobId: w.job.id, mainPaise: -100, reason: "ZZ-QA negative" })).rejects.toThrow();
    await expect(call(setJobPrices, auth.staff(c), { jobId: w.job.id, mainPaise: 0, reason: "ZZ-QA zero" })).rejects.toThrow();
  });
});
