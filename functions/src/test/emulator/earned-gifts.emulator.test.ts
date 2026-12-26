/** Washes AutoDeck gives: one care wash per protection job, one wash per friend who is truly new. */
import { beforeAll, describe, expect, it } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import { FRIEND_WASHES_A_YEAR, referralCodeFor, type Gift, type Membership } from "@autodeck/core";

process.env["USE_PAYMENT_MOCK"] = "true";
import { createBooking } from "../../functions/booking/createBooking.js";
import { getMyReferralCode } from "../../functions/customer/referral.js";
import { getGiftCode, listMyGifts } from "../../functions/gift/gift.js";
import { createWalkinMembership } from "../../functions/membership/createWalkinMembership.js";
import { purchaseMembership } from "../../functions/membership/purchaseMembership.js";
import { giveBack } from "../../functions/membership/giveBack.js";
import { giveEarnedGifts } from "../../lib/earned-gifts.js";
import { generateGiftCode, hashGiftCode } from "../../lib/gift-code.js";
import { buildNotification } from "../../lib/notification-events.js";

const db = getFirestore(), T = "earned-gifts", STUDIO = "eg-studio", WASH = "svc-wash-regular";
let n = 0;
const uid = (p: string) => `${p}-${Date.now()}-${++n}`;
const as = (role: string, u: string) => ({ uid: u, token: { role, tenantId: T, studioId: role === "studio" ? STUDIO : null }, rawToken: "t" });
const run = <R = Record<string, unknown>>(fn: unknown, data: unknown, auth: unknown) => (fn as { run: (r: never) => Promise<R> }).run({ data, auth } as never);
const iso = (days = 0) => new Date(Date.now() + days * 86_400_000).toISOString();
const day = (days: number) => new Date(Date.now() + 330 * 60_000 + days * 86_400_000).toISOString().slice(0, 10);
/** The first day at least `from` days ahead whose weekday passes. */
const next = (from: number, ok: (d: number) => boolean) => { for (let i = from; ; i++) if (ok(new Date(`${day(i)}T00:00:00Z`).getUTCDay())) return day(i); };
const pb = (paise: number) => ({ vehicleCategory: "sedan", basePrice: paise, scopeAdjustment: 0, addOns: [], subtotal: paise, membershipDiscount: null, membershipDiscountPercent: null, pickupFee: 0, dropFee: 0, taxRatePercent: 0, taxDescription: "", tax: 0, total: paise, currency: "INR" });

async function person(plate = uid("P").slice(-9), phone = `+9190${String(Date.now()).slice(-5)}${String(++n).padStart(3, "0")}`) {
  const id = uid("c"), vehicleId = uid("v");
  await db.doc(`customers/${id}`).set({ id, authUid: id, tenantId: T, phone, deletedAt: null });
  await db.doc(`vehicles/${vehicleId}`).set({ id: vehicleId, tenantId: T, ownerId: id, registrationNumber: plate, make: "Maruti", model: "Swift", year: 2022, color: "White", category: "sedan", photoUrl: null, deletedAt: null });
  return { id, vehicleId };
}
async function delivered(who: { id: string; vehicleId: string }, serviceId: string, paise: number, over: Record<string, unknown> = {}) {
  const jobId = uid("job");
  await db.doc(`jobs/${jobId}`).set({ id: jobId, tenantId: T, studioId: STUDIO, customerId: who.id, vehicleId: who.vehicleId, bookingId: null, serviceId, status: "DELIVERED", paymentStatus: "paid", statusHistory: [], createdAt: iso(), sealedAt: iso(), totalAmount: paise, additionalWorkDelta: 0, priceBreakdown: pb(paise), ...over });
  return jobId;
}
const handover = (jobId: string) => giveEarnedGifts(db, { action: "job.status_advanced", entityId: jobId, after: { status: "DELIVERED" } });
const gift = async (id: string) => (await db.doc(`gifts/${id}`).get()).data() as Gift | undefined;
const join = (c: string, jobId: string, friendCode: string) => run(createWalkinMembership, { customerId: c, planId: "eg-starter", method: "cash", countWash: { jobId, toPayPaise: 30000 }, friendCode }, as("studio", "st"));
async function sharer(been = true) { const s = await person(); if (been) await delivered(s, WASH, 60000, { sealedAt: iso(-10) }); await run(getMyReferralCode, {}, as("customer", s.id)); return { ...s, code: referralCodeFor(s.id) }; }
async function activate(membershipId: unknown) { await giveEarnedGifts(db, { action: "membership.activated", entityId: String(membershipId), after: {} }); return (await db.doc(`memberships/${membershipId}`).get()).data() as Membership; }

beforeAll(async () => {
  const svc = (id: string, name: string, category: string, basePrice: number, bay: string) => db.doc(`services/${id}`).set({ id, tenantId: T, active: true, name, category, brand: null, description: "", basePrice, currency: "INR", vehicleCategoryPricing: [], estimatedDurationMinutes: 45, requiredBayType: bay, priceOnRequest: false, membershipWashEligible: id === WASH, displayOrder: 0 });
  await Promise.all([svc(WASH, "Regular Wash", "washing", 60000, "wash"), svc("eg-ceramic", "Fireball 3-year", "ceramic", 2000000, "protection"), svc("eg-mirror", "Mirror film", "ppf", 150000, "protection")]);
  await db.doc(`studioConfig/${STUDIO}`).set({ studioId: STUDIO, tenantId: T, timezone: "Asia/Kolkata", currency: "INR", taxRatePercent: 0, holidays: [], maxAdvanceBookingDays: 60, slotIntervalMinutes: 30, bays: [1, 2, 3].map((b) => ({ id: `eg-bay-${b}`, active: true, bayType: "wash" })), operatingHours: [0, 1, 2, 3, 4, 5, 6].map((d) => ({ dayOfWeek: d, open: "09:00", close: "21:00", closed: false })) });
  await db.doc("membershipPlans/eg-starter").set({ id: "eg-starter", tenantId: T, tier: "starter", name: "Starter", priceInPaise: 90000, includedWashes: 2, discountPercent: 0, washServiceIds: [WASH], active: true, createdAt: iso(), updatedAt: iso() });
});

describe("care wash", () => {
  const book = async (who: { id: string }, vehicleId: string, date: string, code: string) => run<{ booking: { id: string; giftId?: string; totalAmount: number } }>(createBooking, { serviceId: WASH, studioId: STUDIO, vehicleId, vehicleCategory: "sedan", scheduledDate: date, scheduledTime: "12:00", payMode: "studio", idempotencyKey: uid("k"), giftCode: code }, as("customer", who.id));

  it("one per job, for that car, after the coat has settled, and never twice", async () => {
    const c = await person(), other = await person(), jobId = await delivered(c, "eg-ceramic", 2000000);
    await handover(jobId); await handover(jobId);
    const g = (await gift(`care_${jobId}`))!;
    expect(g).toMatchObject({ claimedBy: c.id, amountPaise: 0, serviceId: WASH, earned: { why: "care", vehicleId: c.vehicleId, fromDay: day(7) } });
    expect((await run<{ gifts: unknown[] }>(listMyGifts, {}, as("customer", c.id))).gifts).toHaveLength(1);
    const { code } = await run<{ code: string }>(getGiftCode, { giftId: g.id }, as("customer", c.id));
    await expect(book(c, c.vehicleId, day(3), code)).rejects.toThrow("needs time to settle");
    await db.doc(`vehicles/${other.vehicleId}`).update({ ownerId: c.id });
    await expect(book(c, other.vehicleId, day(8), code)).rejects.toThrow("the car we protected");
    await db.doc(`jobs/${jobId}`).update({ paymentStatus: "unpaid" });
    await expect(book(c, c.vehicleId, day(8), code)).rejects.toThrow("Pay for your last visit first");
    await db.doc(`jobs/${jobId}`).update({ paymentStatus: "refunded" });
    await expect(book(c, c.vehicleId, day(8), code)).rejects.toThrow("refunded");
    await db.doc(`jobs/${jobId}`).update({ paymentStatus: "paid" });
    expect((await book(c, c.vehicleId, day(8), code)).booking).toMatchObject({ giftId: g.id, totalAmount: 0 });
    await expect(book(c, c.vehicleId, day(9), code)).rejects.toThrow("already been used");
  });

  it("small pieces, plain washes and visits typed in later carry none", async () => {
    const c = await person();
    for (const jobId of [await delivered(c, "eg-mirror", 150000), await delivered(c, WASH, 60000), await delivered(c, "eg-ceramic", 2000000, { pastService: { serviceDate: day(0), enteredAt: iso(), enteredBy: "a", note: null } })]) {
      await handover(jobId);
      expect(await gift(`care_${jobId}`)).toBeUndefined();
    }
  });
});

describe("a friend joins the Club", () => {
  it("the sharer gets one weekday wash, once the plan is paid and the first wash is done", async () => {
    const s = await sharer(), f = await person(), jobId = await delivered(f, WASH, 60000);
    const m = await join(f.id, jobId, s.code);
    expect((await activate(m["membershipId"])).invitedBy).toMatchObject({ customerId: s.id, result: "given" });
    await activate(m["membershipId"]); await handover(jobId);
    const g = (await gift(`friend_${f.id}`))!;
    expect(g).toMatchObject({ buyerId: s.id, claimedBy: s.id, earned: { why: "friend", weekdaysOnly: true } });
    const { code } = await run<{ code: string }>(getGiftCode, { giftId: g.id }, as("customer", s.id));
    const at = (who: { id: string; vehicleId: string }, date: string) => run(createBooking, { serviceId: WASH, studioId: STUDIO, vehicleId: who.vehicleId, vehicleCategory: "sedan", scheduledDate: date, scheduledTime: "15:00", payMode: "studio", idempotencyKey: uid("k"), giftCode: code }, as("customer", who.id));
    await expect(at(s, next(2, (d) => d === 6))).rejects.toThrow("Monday to Friday");
    await expect(at(f, next(2, (d) => d === 3))).rejects.toThrow("already been claimed"); // it cannot be passed on
    await db.doc(`memberships/${m["membershipId"]}`).update({ status: "cancelled", cancellationReason: "refunded:x" });
    await expect(at(s, next(2, (d) => d === 3))).rejects.toThrow("refunded");
  });

  it("waits for the wash when the plan is bought first", async () => {
    const s = await sharer(), f = await person();
    const m = await run(createWalkinMembership, { customerId: f.id, planId: "eg-starter", method: "cash", friendCode: s.code }, as("studio", "st"));
    expect((await activate(m["membershipId"])).invitedBy?.result).toBeUndefined();
    await handover(await delivered(f, WASH, 0, { membershipWashUsed: true, sealedAt: iso(0.01) }));
    expect(await gift(`friend_${f.id}`)).toBeDefined();
  });

  it("no wash for a second account with a known car or phone", async () => {
    const s = await sharer();
    const sameCar = await person((await db.doc(`vehicles/${s.vehicleId}`).get()).get("registrationNumber")), samePhone = await person(undefined, (await db.doc(`customers/${s.id}`).get()).get("phone"));
    for (const f of [sameCar, samePhone]) {
      const m = await join(f.id, await delivered(f, WASH, 60000), s.code);
      expect((await activate(m["membershipId"])).invitedBy?.result).toBe("not_new");
      expect(await gift(`friend_${f.id}`)).toBeUndefined();
    }
  });

  it("refuses the person's own code, a made-up code, and someone who has been here before", async () => {
    const s = await sharer(), old = await person();
    await delivered(old, WASH, 60000, { sealedAt: iso(-20) });
    const buy = (c: string, friendCode: string) => run(purchaseMembership, { planId: "eg-starter", method: "cash", idempotencyKey: uid("k"), friendCode }, as("customer", c));
    await expect(buy(s.id, s.code)).rejects.toThrow("your own code");
    await expect(buy(old.id, s.code)).rejects.toThrow("someone new");
    await expect(buy((await person()).id, (await sharer(false)).code)).rejects.toThrow("own first visit");
    await expect(buy((await person()).id, "AD22222")).rejects.toThrow("did not work");
  });

  it("stops at the yearly limit", async () => {
    const s = await sharer();
    for (let i = 0; i < FRIEND_WASHES_A_YEAR; i++) await db.doc(`gifts/seed-${s.id}-${i}`).set({ id: `seed-${s.id}-${i}`, tenantId: T, buyerId: s.id, createdAt: iso(-i * 30), codeHash: uid("h"), earned: { why: "friend" } });
    const f = await person(), m = await join(f.id, await delivered(f, WASH, 60000), s.code);
    expect((await activate(m["membershipId"])).invitedBy?.result).toBe("limit");
  });
});

describe("the Office gives something back", () => {
  it("one Club wash, once per look, and never below none used", async () => {
    const id = uid("m"), ref = db.doc(`memberships/${id}`), give = (washesUsed: number, who = as("admin", "a")) => run(giveBack, { what: "wash", membershipId: id, washesUsed }, who);
    await ref.set({ id, tenantId: T, customerId: "c", tier: "silver", status: "active", washesUsed: 1, washesTotal: 8 });
    await expect(give(1, as("studio", "s"))).rejects.toMatchObject({ code: "permission-denied" });
    expect(await give(1)).toEqual({ washesUsed: 0 });
    await expect(give(1)).rejects.toMatchObject({ code: "aborted" });
    await expect(give(0)).rejects.toMatchObject({ code: "invalid-argument" });
    const told = (await db.collection("auditLog").where("entityId", "==", id).get()).docs[0]!.data();
    expect(await buildNotification(db, told as never)).toMatchObject({ userId: "c", body: "You have 8 washes left on your plan." });
  });
  it("30 more days on a gift, also after its last day, and they can book by themselves again; not while it is on a booking", async () => {
    const code = generateGiftCode(), id = uid("g"), ref = db.doc(`gifts/${id}`), give = () => run<{ expiresAt: string }>(giveBack, { what: "gift", code }, as("admin", "a"));
    await ref.set({ id, tenantId: T, buyerId: "b", claimedBy: "friend", codeHash: hashGiftCode(code), codeTail: code.slice(-4), status: "ACTIVE", expiresAt: iso(-3), lateVisits: 1 });
    const first = await give();
    expect(Math.round((Date.parse(first.expiresAt) - Date.now()) / 86_400_000)).toBe(30);
    expect(await gift(id)).toMatchObject({ expiresAt: first.expiresAt, lateVisits: 0 });
    const told = (await db.collection("auditLog").where("entityId", "==", id).get()).docs[0]!.data();
    expect(await buildNotification(db, told as never)).toMatchObject({ userId: "friend", title: "More time for your gift" });
    await ref.update({ status: "REDEEMED" });
    await expect(give()).rejects.toMatchObject({ code: "failed-precondition" });
  });
});
