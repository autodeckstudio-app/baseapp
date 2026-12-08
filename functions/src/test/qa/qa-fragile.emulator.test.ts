/**
 * QA rule F: the known fragile areas, at the backend level.
 *
 *  - Studio checklist: tick then untick saves, a fast tick-untick-tick leaves
 *    the last choice, and a stale check id (service checklist changed since
 *    the tick) can still be unticked.
 *  - Inspection photo upload: issue a URL, store the bytes, attach the photo;
 *    a photo from another job is refused; the customer reads the photo list.
 *  - Garage service shows its own inspection checklist (not the wash one).
 *  - Walk-in cancellation: the customer's view shows Cancelled, not a live job.
 *
 * Pickups Confirm and Decline: pickup-confirm-decline.emulator.test.ts.
 * Advance payment and no-show: advance-*.emulator.test.ts, booking-noshow.emulator.test.ts.
 * Refund display: money-refund.emulator.test.ts, booking-cancel-money.emulator.test.ts.
 * Endless loading (IAM and CORS) only happens on live: see docs/qa/gaps.md and
 * the live read-only Playwright smoke (qa/e2e/live-readonly.spec.ts).
 */
import { describe, it, expect, beforeAll } from "vitest";
import { getStorage } from "firebase-admin/storage";
import { FieldValue } from "firebase-admin/firestore";
import { finalChecksForServices, type Service } from "@autodeck/core";
import { saveJobFinalChecks } from "../../functions/job/saveJobFinalChecks.js";
import { startInspection } from "../../functions/inspection/startInspection.js";
import { updateInspection } from "../../functions/inspection/updateInspection.js";
import { issueInspectionPhotoUploadUrl } from "../../functions/inspection/issueInspectionPhotoUploadUrl.js";
import { cancelWalkinJob } from "../../functions/job/cancelWalkinJob.js";
import { createWalkinJob } from "../../functions/job/createWalkinJob.js";
import { getCustomerJobs } from "../../functions/customer/getCustomerJobs.js";
import { seedQaWorld, quoteWalkIn, auth, call, db, job, service, type Ctx } from "./qa-fixtures.js";
import type { ServiceJob } from "@autodeck/core";

let c: Ctx;
beforeAll(async () => { c = await seedQaWorld(); });

async function washWalkIn(bay = 13) {
  const res = await call<{ job: ServiceJob }>(createWalkinJob, auth.staff(c), {
    serviceId: c.washServiceId, vehicleId: c.customerB.vehicleId, vehicleCategory: "suv", bayId: `${c.studioId}-bay-${bay}`, customerId: c.customerB.id, studioId: c.studioId,
  });
  return res.job;
}
const checksFor = async (serviceId: string) => finalChecksForServices([(await service(serviceId)) as Service]).map((x) => x.id);

describe("QA F: studio checklist", () => {
  it("F1 tick then untick both save without an error", async () => {
    const j = await washWalkIn(13);
    const [first] = await checksFor(c.washServiceId);
    await call(saveJobFinalChecks, auth.staff(c), { jobId: j.id, tick: [first!], untick: [] });
    expect((await job(j.id)).finalChecks?.[first!]).toBeTruthy();
    await call(saveJobFinalChecks, auth.staff(c), { jobId: j.id, tick: [], untick: [first!] });
    expect((await job(j.id)).finalChecks?.[first!]).toBeUndefined();
  });

  it("F2 fast tick, untick, tick on one check ends ticked (last tap wins)", async () => {
    const j = await washWalkIn(14);
    const [first] = await checksFor(c.washServiceId);
    await call(saveJobFinalChecks, auth.staff(c), { jobId: j.id, tick: [first!], untick: [] });
    await call(saveJobFinalChecks, auth.staff(c), { jobId: j.id, tick: [], untick: [first!] });
    await call(saveJobFinalChecks, auth.staff(c), { jobId: j.id, tick: [first!], untick: [] });
    expect((await job(j.id)).finalChecks?.[first!]).toBeTruthy();
  });

  it("F3 ticking every check in quick succession does not hit an error", async () => {
    const j = await washWalkIn(15);
    const ids = await checksFor(c.washServiceId);
    for (const id of ids) await call(saveJobFinalChecks, auth.staff(c), { jobId: j.id, tick: [id], untick: [] });
    for (const id of ids) await call(saveJobFinalChecks, auth.staff(c), { jobId: j.id, tick: [], untick: [id] });
    expect(Object.keys((await job(j.id)).finalChecks ?? {})).toHaveLength(0);
  });

  // KNOWN BUG QA-01 (confirmed by CI run 48038494069): a tick saved under a check
  // id the service no longer lists (its checklist changed after the tick) can never
  // be removed: saveJobFinalChecks rejects any id outside today's list with
  // "That check does not belong to this job", which Studio shows as "Could not save
  // that check". Likely cause of the reported unselect save error.
  // it.fails until the fix lands; then change back to it().
  it.fails("F4 a ticked check that the service no longer lists can still be unticked", async () => {
    const j = await washWalkIn(16);
    await db().collection("jobs").doc(j.id).update({ ["finalChecks.zz_qa_retired_check"]: { at: new Date().toISOString(), by: c.staffUid, byName: "ZZ-QA Staff" } });
    await call(saveJobFinalChecks, auth.staff(c), { jobId: j.id, tick: [], untick: ["zz_qa_retired_check"] });
    expect((await job(j.id)).finalChecks?.["zz_qa_retired_check"]).toBeUndefined();
    await db().collection("jobs").doc(j.id).update({ ["finalChecks.zz_qa_retired_check"]: FieldValue.delete() });
  });
});

describe("QA F: inspection photos and checklist", () => {
  it("F5 garage work gets a garage inspection checklist, not the wash one", async () => {
    const w = await quoteWalkIn(c);
    await call(startInspection, auth.staff(c), { jobId: w.job.id });
    const insp = (await db().collection("inspections").doc(w.job.id).get()).data()!;
    expect(insp["serviceCategory"]).toBe("garage");
    const keys = (insp["checklist"] as Array<{ key: string; label: string }>).map((i) => `${i.key} ${i.label}`).join(" ");
    expect(keys).toMatch(/reported_issue/);
    expect(keys).toMatch(/parts_condition/);
    expect(keys).not.toMatch(/existing_film|water_behavior|exterior_condition/);
  });

  it("F6 upload URL, store the bytes, attach the photo; the customer can see the photo list", async () => {
    const w = await quoteWalkIn(c);
    await call(startInspection, auth.staff(c), { jobId: w.job.id });
    const issued = await call<{ uploadUrl: string; path: string; requiredHeaders: Record<string, string> }>(issueInspectionPhotoUploadUrl, auth.staff(c), { jobId: w.job.id, contentType: "image/jpeg" });
    expect(issued.path).toContain(`/jobs/${w.job.id}/photos/`);
    expect(issued.uploadUrl).toMatch(/^https?:\/\//);
    // Store the bytes the way the browser PUT does: the x-goog-meta-* headers become object metadata.
    const metadata = Object.fromEntries(Object.entries(issued.requiredHeaders).filter(([k]) => k.toLowerCase().startsWith("x-goog-meta-")).map(([k, v]) => [k.slice("x-goog-meta-".length), v]));
    await getStorage().bucket().file(issued.path).save(Buffer.from([0xff, 0xd8, 0xff, 0xd9]), { contentType: "image/jpeg", metadata: { metadata } });
    await call(updateInspection, auth.staff(c), { jobId: w.job.id, addPhotos: [issued.path] });
    const insp = (await db().collection("inspections").doc(w.job.id).get()).data()!;
    expect(JSON.stringify(insp["photos"])).toContain(issued.path);
  });

  it("F7 a photo path from another job is refused", async () => {
    const a = await quoteWalkIn(c);
    const b = await quoteWalkIn(c);
    await call(startInspection, auth.staff(c), { jobId: a.job.id });
    await call(startInspection, auth.staff(c), { jobId: b.job.id });
    const issued = await call<{ path: string }>(issueInspectionPhotoUploadUrl, auth.staff(c), { jobId: b.job.id, contentType: "image/jpeg" });
    await expect(call(updateInspection, auth.staff(c), { jobId: a.job.id, addPhotos: [issued.path] })).rejects.toThrow();
  });
});

describe("QA F: cancellation shows correctly to the customer", () => {
  it("F8 a cancelled walk-in reads as Cancelled in the customer's app, with nothing to pay", async () => {
    const j = await washWalkIn(17);
    await call(cancelWalkinJob, auth.staff(c), { jobId: j.id, reason: "ZZ-QA customer left" });
    const mine = await call<{ jobs: Array<Record<string, unknown>> }>(getCustomerJobs, auth.customer(c, "B"), { jobId: j.id });
    expect(mine.jobs[0]?.["status"]).toBe("CANCELLED");
    expect(mine.jobs[0]?.["paymentStatus"]).toBe("unpaid");
  });
});
