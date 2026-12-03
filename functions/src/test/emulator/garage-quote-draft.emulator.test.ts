/**
 * Garage quotation (owner flow, 2 Dec 2026): staff fill the quote on an inspection job, the office
 * approves it (which sends it to the customer), the customer approves, and the job continues as work.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import type { Booking, QuoteDraft, ServiceJob, StudioConfig } from "@autodeck/core";
import { createWalkinJob } from "../../functions/job/createWalkinJob.js";
import { submitQuoteDraft, decideQuoteDraft, officeAnswerQuote } from "../../functions/booking/garageQuote.js";
import { respondToBookingQuote } from "../../functions/booking/respondToBookingQuote.js";
import { createApproval } from "../../functions/approval/createApproval.js";
import { stageFixture as advanceJobStatus } from "./stage-fixture.js";

const db = getFirestore();
const T = "garage-quote-tenant";
const S = `garage-quote-studio-${Date.now()}`; // fresh bays on every run
let seq = 0;
const uid = (p: string) => `${p}-${Date.now()}-${++seq}`;
const studioAuth = (u: string, studioId = S) => ({ uid: u, token: { role: "studio", tenantId: T, studioId } });
const adminAuth = (u: string) => ({ uid: u, token: { role: "admin", tenantId: T, studioId: null } });
const customerAuth = (u: string) => ({ uid: u, token: { role: "customer", tenantId: T, studioId: null } });

const lines = [
  { kind: "part" as const, label: "Front brake pads", amountPaise: 250000 },
  { kind: "labour" as const, label: "Fitting and bleed", amountPaise: 80000 },
];

async function seed() {
  const now = new Date().toISOString();
  const allDays = [0, 1, 2, 3, 4, 5, 6].map((d) => ({ dayOfWeek: d as 0, open: "00:00", close: "23:59", closed: false }));
  const config = {
    id: S, tenantId: T, studioId: S, name: "Garage test", timezone: "Asia/Kolkata", currency: "INR", taxRatePercent: 18, taxDescription: "GST 18%",
    operatingHours: allDays, holidays: [], vehiclePlateRegex: ".*", slotIntervalMinutes: 30, maxAdvanceBookingDays: 30, cancellationWindowHours: 24,
    bays: [1, 2, 3, 4, 5, 6].map((n) => ({ id: `${S}-garage-${n}`, tenantId: T, studioId: S, name: `Garage Bay ${n}`, bayType: "general", active: true })),
    updatedAt: now,
  } as unknown as StudioConfig;
  await db.collection("studioConfig").doc(S).set(config);
  await db.collection("services").doc("garage-repairs").set({
    id: "garage-repairs", tenantId: T, name: "Repairs (inspection first)", category: "garage", brand: null, description: "Inspect, then quote.",
    basePrice: 0, priceOnRequest: true, currency: "INR", estimatedDurationMinutes: 60, warrantyLabel: null, warrantyDurationValue: null, warrantyDurationUnit: null,
    vehicleCategoryPricing: [], requiredBayType: "general", membershipWashEligible: false, active: true, displayOrder: 0, createdAt: now, updatedAt: now,
  });
}

let bay = 0;
async function walkIn() {
  const now = new Date().toISOString();
  const customerId = uid("cust");
  await db.collection("customers").doc(customerId).set({ id: customerId, tenantId: T, authUid: customerId, name: "Garage Customer", phone: "+919800000000", notificationPrefs: { push: false, quietMode: false }, createdAt: now, updatedAt: now, deletedAt: null });
  const vehicleId = uid("veh");
  await db.collection("vehicles").doc(vehicleId).set({ id: vehicleId, tenantId: T, ownerId: customerId, registrationNumber: "GJ01AB" + String(seq).padStart(4, "0"), make: "Hyundai", model: "Creta", year: 2023, color: "White", category: "suv", photoUrl: null, odometer: null, createdAt: now, updatedAt: now, deletedAt: null });
  const res = await createWalkinJob.run({ data: { serviceId: "garage-repairs", vehicleId, vehicleCategory: "suv", bayId: `${S}-garage-${++bay}`, customerId, studioId: S }, auth: studioAuth(uid("staff")) } as never) as { job: ServiceJob };
  return { job: res.job, bookingId: res.job.bookingId!, customerId };
}
const booking = async (id: string) => (await db.collection("bookings").doc(id).get()).data() as Booking;
const draft = async (id: string) => (await db.collection("quoteDrafts").doc(id).get()).data() as QuoteDraft;

describe("garage quotation: staff fill, office sends, customer approves", () => {
  beforeAll(seed);

  it("runs end to end and the job unlocks only after the customer approves", async () => {
    const { job, bookingId, customerId } = await walkIn();
    expect((await booking(bookingId)).quoteStatus).toBe("requested");

    const staff = studioAuth(uid("staff"));
    const r1 = await submitQuoteDraft.run({ data: { bookingId, expectedRevision: 0, lines, findings: "Front pads at 2 mm. Discs fine." }, auth: staff } as never) as { revision: number };
    expect(r1.revision).toBe(1);
    expect((await draft(bookingId)).state).toBe("with_office");
    // Nothing reaches the customer's booking yet.
    expect((await booking(bookingId)).sentQuote).toBeUndefined();
    expect((await booking(bookingId)).quoteStatus).toBe("requested");

    await expect(decideQuoteDraft.run({ data: { bookingId, revision: 1, decision: "send" }, auth: staff } as never)).rejects.toThrow(/not authorized/);
    await decideQuoteDraft.run({ data: { bookingId, revision: 1, decision: "send" }, auth: adminAuth(uid("office")) } as never);

    const b = await booking(bookingId);
    expect(b.quoteStatus).toBe("quoted");
    expect(b.sentQuote?.lines).toEqual(lines);
    expect(b.priceBreakdown.subtotal).toBe(330000);
    expect(b.totalAmount).toBe(330000 + (b.priceBreakdown.tax)); // tax comes from the studio settings via the shared engine
    const j = (await db.collection("jobs").doc(job.id).get()).data() as ServiceJob;
    expect(j.totalAmount).toBe(b.totalAmount);
    expect((await draft(bookingId)).state).toBe("sent");

    await expect(advanceJobStatus.run({ data: { jobId: job.id }, auth: staff } as never)).rejects.toThrow(/approve the quote/);
    await respondToBookingQuote.run({ data: { bookingId, expectedTotalPaise: b.totalAmount, expectedUpdatedAt: b.updatedAt }, auth: customerAuth(customerId) } as never);
    expect((await booking(bookingId)).quoteStatus).toBe("approved");
    await advanceJobStatus.run({ data: { jobId: job.id }, auth: staff } as never);
    expect(((await db.collection("jobs").doc(job.id).get()).data() as ServiceJob).status).toBe("IN_PROGRESS");

    // Once approved, staff cannot change the quote.
    await expect(submitQuoteDraft.run({ data: { bookingId, expectedRevision: 1, lines, findings: "x" }, auth: staff } as never)).rejects.toThrow(/already approved/);
  });

  it("the office can send a draft back with a note; staff resubmit the next revision", async () => {
    const { bookingId } = await walkIn();
    const staff = studioAuth(uid("staff"));
    await submitQuoteDraft.run({ data: { bookingId, expectedRevision: 0, lines, findings: "Pads worn." }, auth: staff } as never);
    await expect(decideQuoteDraft.run({ data: { bookingId, revision: 1, decision: "return" }, auth: adminAuth(uid("office")) } as never)).rejects.toThrow(/what staff should change/);
    await decideQuoteDraft.run({ data: { bookingId, revision: 1, decision: "return", note: "Add rotor skimming." }, auth: adminAuth(uid("office")) } as never);
    const d = await draft(bookingId);
    expect(d.state).toBe("returned");
    expect(d.returnNote).toBe("Add rotor skimming.");
    expect((await booking(bookingId)).quoteStatus).toBe("requested");

    // A stale revision is refused; the next one is accepted and goes back to the office.
    await expect(submitQuoteDraft.run({ data: { bookingId, expectedRevision: 0, lines, findings: "Pads worn." }, auth: staff } as never)).rejects.toThrow(/Someone else updated/);
    await submitQuoteDraft.run({ data: { bookingId, expectedRevision: 1, lines: [...lines, { kind: "labour", label: "Rotor skimming", amountPaise: 60000 }], findings: "Pads worn, rotors scored." }, auth: staff } as never);
    expect((await draft(bookingId)).revision).toBe(2);
    expect((await draft(bookingId)).state).toBe("with_office");
    await expect(decideQuoteDraft.run({ data: { bookingId, revision: 1, decision: "send" }, auth: adminAuth(uid("office")) } as never)).rejects.toThrow(/changed this quotation/);
  });

  it("refuses staff of another studio, bad lines and fixed-price jobs", async () => {
    const { bookingId } = await walkIn();
    await expect(submitQuoteDraft.run({ data: { bookingId, expectedRevision: 0, lines, findings: "x" }, auth: studioAuth(uid("staff"), "other-studio") } as never)).rejects.toThrow(/different studio/);
    await expect(submitQuoteDraft.run({ data: { bookingId, expectedRevision: 0, lines: [{ kind: "part", label: "Pads", amountPaise: 0 }], findings: "x" }, auth: studioAuth(uid("staff")) } as never)).rejects.toThrow();
    await expect(submitQuoteDraft.run({ data: { bookingId, expectedRevision: 0, lines, findings: "   " }, auth: studioAuth(uid("staff")) } as never)).rejects.toThrow(/inspection found/);
  });

  it("the office answers for a customer not on the app: yes unlocks work, no is logged with how", async () => {
    const office = adminAuth(uid("office"));
    const sent = async () => {
      const w = await walkIn();
      await submitQuoteDraft.run({ data: { bookingId: w.bookingId, expectedRevision: 0, lines, findings: "Pads worn." }, auth: studioAuth(uid("staff")) } as never);
      await decideQuoteDraft.run({ data: { bookingId: w.bookingId, revision: 1, decision: "send" }, auth: office } as never);
      return { ...w, b: await booking(w.bookingId) };
    };
    const yes = await sent();
    const answer = (b: Booking, decision: string, extra: object = {}) => ({ bookingId: b.id, expectedTotalPaise: b.totalAmount, expectedUpdatedAt: b.updatedAt, decision, channel: "phone", note: "Rakesh said it on a call", ...extra });
    await expect(officeAnswerQuote.run({ data: answer(yes.b, "approved"), auth: studioAuth(uid("staff")) } as never)).rejects.toThrow(/not authorized/);
    await expect(officeAnswerQuote.run({ data: answer(yes.b, "approved", { expectedTotalPaise: 1 }), auth: office } as never)).rejects.toThrow(/changed/);
    await officeAnswerQuote.run({ data: answer(yes.b, "approved"), auth: office } as never);
    const approved = await booking(yes.bookingId);
    expect(approved.quoteStatus).toBe("approved");
    expect(approved.quoteAnsweredByOffice).toMatchObject({ channel: "phone", note: "Rakesh said it on a call" });
    await advanceJobStatus.run({ data: { jobId: yes.job.id }, auth: studioAuth(uid("staff")) } as never);
    expect(((await db.collection("jobs").doc(yes.job.id).get()).data() as ServiceJob).status).toBe("IN_PROGRESS");

    const no = await sent();
    await officeAnswerQuote.run({ data: answer(no.b, "declined", { channel: "in_person" }), auth: office } as never);
    expect((await booking(no.bookingId)).quoteStatus).toBe("declined");
    const logs = await db.collection("auditLog").where("entityId", "==", no.bookingId).where("action", "==", "booking.quote_declined").get();
    expect(logs.docs[0]?.data()["metadata"]).toMatchObject({ channel: "in_person" });
  });

  it("extra work is typed lines on a garage car: priced on the server, catalogue mix refused", async () => {
    const office = adminAuth(uid("office"));
    const { job, bookingId, customerId } = await walkIn();
    const staff = studioAuth(uid("staff"));
    await submitQuoteDraft.run({ data: { bookingId, expectedRevision: 0, lines, findings: "Pads worn." }, auth: staff } as never);
    await decideQuoteDraft.run({ data: { bookingId, revision: 1, decision: "send" }, auth: office } as never);
    const b = await booking(bookingId);
    await respondToBookingQuote.run({ data: { bookingId, expectedTotalPaise: b.totalAmount, expectedUpdatedAt: b.updatedAt }, auth: customerAuth(customerId) } as never);
    const extra = [{ kind: "labour", label: "Disc skimming", amountPaise: 60000 }];
    await expect(createApproval.run({ data: { jobId: job.id, serviceId: "garage-repairs", lines: extra, reason: "Discs scored" }, auth: staff } as never)).rejects.toThrow(/Invalid input/);
    const { approvalId } = await createApproval.run({ data: { jobId: job.id, lines: extra, reason: "Discs scored" }, auth: staff } as never) as { approvalId: string };
    const a = (await db.collection("approvals").doc(approvalId).get()).data()!;
    expect(a["lines"]).toEqual(extra);
    expect(a["serviceName"]).toBe("Extra work");
    const rate = ((await db.collection("jobs").doc(job.id).get()).data() as ServiceJob).priceBreakdown.taxRatePercent;
    expect(a["priceImpact"]).toBe(60000 + Math.round((60000 * rate) / 100)); // same tax as the agreed price
  });
});
