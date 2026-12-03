// QA 3 Dec 2026 (D1, D2, D13, D27): the office can cancel a started job with a reason,
// money first, no orphaned bill, bay held until the car leaves, audit entry written.
import { describe, it, expect } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import { COLLECTIONS } from "@autodeck/database";
import { cancelStartedJob } from "../../functions/job/cancelStartedJob.js";

const db = getFirestore();
const T = "csj-tenant", S = "csj-studio";
let n = 0;
const id = (p: string) => `${p}-${Date.now()}-${n++}`;
const admin = (uid = "csj-admin") => ({ uid, token: { role: "admin", tenantId: T, studioId: null } });
const studio = () => ({ uid: "csj-staff", token: { role: "studio", tenantId: T, studioId: S } });
const run = (jobId: string, auth: unknown, reason = "Customer changed their mind") => cancelStartedJob.run({ data: { jobId, reason }, auth } as never);

async function job(status: string, extra: Record<string, unknown> = {}) {
  const jobId = id("job");
  const now = new Date().toISOString();
  await db.collection(COLLECTIONS.jobs()).doc(jobId).set({ id: jobId, tenantId: T, studioId: S, bookingId: null, visitId: null, customerId: "c", vehicleId: "v", serviceId: "s", bayId: `${S}-bay-1`, status, statusHistory: [], paymentStatus: "unpaid", isWalkIn: true, totalAmount: 30000, createdAt: now, updatedAt: now, ...extra });
  return jobId;
}

describe("cancelStartedJob", () => {
  it("cancels a job in progress, voids its unpaid bill, holds the bay and writes an audit entry", async () => {
    const jobId = await job("IN_PROGRESS");
    const invId = id("inv");
    await db.collection(COLLECTIONS.invoices()).doc(invId).set({ id: invId, tenantId: T, studioId: S, jobId, status: "issued" });
    const r = (await run(jobId, admin())) as { bayHeld: boolean };
    expect(r.bayHeld).toBe(true);
    const j = (await db.collection(COLLECTIONS.jobs()).doc(jobId).get()).data()!;
    expect(j["status"]).toBe("CANCELLED");
    expect(j["heldAfterCancel"]).toBe(true);
    expect(j["statusHistory"].at(-1).notes).toBe("Customer changed their mind");
    expect((await db.collection(COLLECTIONS.invoices()).doc(invId).get()).data()!["status"]).toBe("void");
    const audit = await db.collection(COLLECTIONS.auditLog()).where("entityId", "==", jobId).where("action", "==", "job.cancelled").get();
    expect(audit.size).toBe(1);
  });

  it("refuses when money was taken, and leaves the job as it was", async () => {
    const jobId = await job("QUALITY_CHECK");
    const payId = id("pay");
    await db.collection(COLLECTIONS.payments()).doc(payId).set({ id: payId, tenantId: T, studioId: S, jobId, status: "completed", method: "cash", amount: 30000 });
    await expect(run(jobId, admin())).rejects.toThrow(/Refund it from Payments first/);
    expect((await db.collection(COLLECTIONS.jobs()).doc(jobId).get()).data()!["status"]).toBe("QUALITY_CHECK");
  });

  it("studio staff cannot cancel a started job", async () => {
    const jobId = await job("IN_PROGRESS");
    await expect(run(jobId, studio())).rejects.toThrow();
  });

  it("refuses a delivered job and needs a reason", async () => {
    const delivered = await job("DELIVERED");
    await expect(run(delivered, admin())).rejects.toThrow(/already handed back/);
    const started = await job("IN_PROGRESS");
    await expect(run(started, admin(), "x")).rejects.toThrow();
  });
});
