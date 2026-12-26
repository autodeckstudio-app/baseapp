// Washes AutoDeck gives (owner, 26 Dec 2026): one care wash after a full protection job, and one for bringing a friend to
// the Club. Both are ordinary gifts bound to one person, so booking, cancelling, expiry and reminders are the gift rules.
// Every id is worked out from its reason, so a repeated event can never give a second wash.
import type { Firestore, Transaction } from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/v2/https";
import type { AuthorizedUser } from "@autodeck/auth";
import {
  EARNED_GIFT_SERVICE_ID, FRIEND_WASHES_A_YEAR, SETTLE_DAYS, earnedGiftProblem, giftExpiry, isNewFriend, jobDuePaise, linePaidPaise, membershipDay, referralCodeFor, serviceKind,
} from "@autodeck/core";
import type { AuditLog, ClubInvite, Customer, EarnedGift, Gift, Membership, ReferralCodeRecord, Service, ServiceJob, Vehicle } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { REFERRAL_CODES } from "../functions/customer/referral.js";
import { writeAuditLog } from "../middleware/audit.js";
import { generateGiftCode, hashGiftCode } from "./gift-code.js";

/** A whole car in film, sprayed film, ceramic or PPC. Small pieces (a mirror, a headlight) do not carry a care wash. */
const CARE_KINDS = ["film", "sprayed-film", "ceramic", "ppc"];
export const CARE_WASH_MIN_PAISE = 10_000_00;
const DAY = 86_400_000;

const system = (tenantId: string): AuthorizedUser => ({ uid: "system", displayName: "AutoDeck", email: null, claims: { role: "system", tenantId, studioId: null } }) as unknown as AuthorizedUser;

/** Writes the gift. Call after every read of the transaction. */
function give(tx: Transaction, db: Firestore, i: { id: string; tenantId: string; to: string; serviceName: string; earned: EarnedGift; startsAt: string }): void {
  const code = generateGiftCode(), now = new Date().toISOString();
  const gift: Gift = {
    id: i.id, tenantId: i.tenantId, buyerId: i.to, claimedBy: i.to, serviceId: EARNED_GIFT_SERVICE_ID, serviceName: i.serviceName, amountPaise: 0, codeHash: hashGiftCode(code)!, codeTail: code.slice(-4),
    status: "ACTIVE", createdAt: now, purchasedAt: now, expiresAt: giftExpiry(i.startsAt), redeemedBy: null, redeemedAt: null, bookingId: null, voidedAt: null, voidReason: null, refundRequested: false, paymentId: null, earned: i.earned,
  };
  tx.create(db.collection(COLLECTIONS.gifts()).doc(i.id), gift);
  tx.create(db.collection(COLLECTIONS.giftSecrets()).doc(i.id), { giftId: i.id, buyerId: i.to, tenantId: i.tenantId, code, createdAt: now });
  writeAuditLog(tx, { action: "gift.earned", entityType: "Gift", entityId: i.id, user: system(i.tenantId), studioId: null, after: { why: i.earned.why, serviceName: i.serviceName, fromDay: i.earned.fromDay ?? null } });
}

async function washName(tx: Transaction, db: Firestore, tenantId: string): Promise<string | null> {
  const s = (await tx.get(db.collection(COLLECTIONS.services()).doc(EARNED_GIFT_SERVICE_ID))).data() as Service | undefined;
  return s && s.tenantId === tenantId && s.active ? s.name : null;
}

/** One care wash for the car that was protected, however many protection services it had. */
async function giveCareWash(db: Firestore, jobId: string): Promise<void> {
  await db.runTransaction(async (tx) => {
    const job = (await tx.get(db.collection(COLLECTIONS.jobs()).doc(jobId))).data() as ServiceJob | undefined;
    if (!job || job.status !== "DELIVERED" || job.pastService) return;
    const lines = job.lines?.length ? job.lines.map((l) => l.serviceId) : [job.serviceId];
    const services = await Promise.all(lines.map(async (id) => ({ id, s: (await tx.get(db.collection(COLLECTIONS.services()).doc(id))).data() as Service | undefined })));
    const kinds = services.flatMap(({ id, s }) => { const kind = s && serviceKind(s); return kind && CARE_KINDS.includes(kind) && linePaidPaise(job.priceBreakdown, job.serviceId, id) >= CARE_WASH_MIN_PAISE ? [kind] : []; });
    if (!kinds.length) return;
    const id = `care_${job.visitId ?? jobId}`;
    if ((await tx.get(db.collection(COLLECTIONS.gifts()).doc(id))).exists) return;
    const serviceName = await washName(tx, db, job.tenantId);
    if (!serviceName) return;
    const done = Date.parse(job.sealedAt ?? new Date().toISOString()), start = done + Math.max(...kinds.map((k) => SETTLE_DAYS[k]?.days ?? 3)) * DAY;
    give(tx, db, { id, tenantId: job.tenantId, to: job.customerId, serviceName, startsAt: new Date(start).toISOString(), earned: { why: "care", jobId, vehicleId: job.vehicleId, fromDay: membershipDay(start) } });
  });
}

/**
 * The friend's plan is paid and the first wash is done: does the person who sent them get a wash? Only for someone truly new:
 * the phone and the number plate were never here under another name. One wash per friend, a few a year.
 */
async function settleInvite(db: Firestore, membershipId: string): Promise<void> {
  const ref = db.collection(COLLECTIONS.memberships()).doc(membershipId);
  await db.runTransaction(async (tx) => {
    const m = (await tx.get(ref)).data() as Membership | undefined;
    if (!m?.invitedBy || m.invitedBy.result || m.status !== "active") return;
    // The first wash: today's counted one, or the first one done with the plan.
    const jobs = db.collection(COLLECTIONS.jobs());
    const wash = m.countedWash
      ? (await tx.get(jobs.doc(m.countedWash.jobId))).data() as ServiceJob | undefined
      : (await tx.get(jobs.where("customerId", "==", m.customerId).where("status", "==", "DELIVERED").limit(50))).docs.map((d) => d.data() as ServiceJob).find((j) => j.membershipWashUsed && (j.sealedAt ?? "") >= (m.activatedAt ?? ""));
    if (!wash || wash.status !== "DELIVERED") return;

    const [friend, sharer, car] = await Promise.all([
      tx.get(db.collection(COLLECTIONS.customers()).doc(m.customerId)), tx.get(db.collection(COLLECTIONS.customers()).doc(m.invitedBy.customerId)), tx.get(db.collection(COLLECTIONS.vehicles()).doc(wash.vehicleId)),
    ]);
    const phone = (friend.data() as Customer | undefined)?.phone, plate = (car.data() as Vehicle | undefined)?.registrationNumber;
    const same = async (col: string, field: string, value: string) => (await tx.get(db.collection(col).where("tenantId", "==", m.tenantId).where(field, "==", value).limit(20))).docs;
    const knownPhone = !phone || (await same(COLLECTIONS.customers(), "phone", phone)).some((d) => d.id !== m.customerId);
    const knownPlate = !plate || (await same(COLLECTIONS.vehicles(), "registrationNumber", plate)).some((d) => (d.data() as Vehicle).ownerId !== m.customerId);
    const gifts = db.collection(COLLECTIONS.gifts()), giftId = `friend_${m.customerId}`;
    const [already, mine, serviceName] = [await tx.get(gifts.doc(giftId)), await tx.get(gifts.where("buyerId", "==", m.invitedBy.customerId)), await washName(tx, db, m.tenantId)];
    const yearAgo = new Date(Date.now() - 365 * DAY).toISOString();
    const thisYear = mine.docs.map((d) => d.data() as Gift).filter((g) => g.earned?.why === "friend" && g.createdAt > yearAgo).length;
    if (!serviceName) return;
    const result: NonNullable<ClubInvite["result"]> = knownPhone || knownPlate || already.exists || !sharer.exists || (sharer.data() as Customer).deletedAt ? "not_new" : thisYear >= FRIEND_WASHES_A_YEAR ? "limit" : "given";
    tx.update(ref, { "invitedBy.result": result });
    writeAuditLog(tx, { action: "club.invite_checked", entityType: "Membership", entityId: membershipId, user: system(m.tenantId), studioId: null, after: { result } });
    if (result === "given") give(tx, db, { id: giftId, tenantId: m.tenantId, to: m.invitedBy.customerId, serviceName, startsAt: new Date().toISOString(), earned: { why: "friend", membershipId, weekdaysOnly: true } });
  });
}

/** Follows the record of what happened, whichever of the payment paths it came from. Safe to run again. */
export async function giveEarnedGifts(db: Firestore, log: Pick<AuditLog, "action" | "entityId" | "after">): Promise<void> {
  if (log.action === "membership.activated") return settleInvite(db, log.entityId);
  if (log.action !== "job.status_advanced" || (log.after as { status?: string } | null)?.status !== "DELIVERED") return;
  await giveCareWash(db, log.entityId);
  const job = (await db.collection(COLLECTIONS.jobs()).doc(log.entityId).get()).data() as ServiceJob | undefined;
  if (!job?.clubCountedOn && !job?.membershipWashUsed) return;
  const plans = await db.collection(COLLECTIONS.memberships()).where("customerId", "==", job.customerId).where("status", "==", "active").limit(5).get();
  for (const p of plans.docs) if ((p.data() as Membership).invitedBy) await settleInvite(db, p.id);
}

/** Before an earned wash is booked or moved: right day, right car, and the work it came from is still paid for. */
export async function assertEarnedGift(tx: Transaction, db: Firestore, gift: Pick<Gift, "earned">, visit: { day: string; vehicleId?: string }): Promise<void> {
  const e = gift.earned;
  if (!e) return;
  const problem = earnedGiftProblem(e, visit);
  if (problem) throw new HttpsError("failed-precondition", problem);
  if (e.jobId) {
    const job = (await tx.get(db.collection(COLLECTIONS.jobs()).doc(e.jobId))).data() as ServiceJob | undefined;
    if (!job || job.paymentStatus === "refunded" || job.status === "CANCELLED") throw new HttpsError("failed-precondition", "This care wash ended when the work was refunded.");
    if (jobDuePaise(job) > 0) throw new HttpsError("failed-precondition", "Pay for your last visit first. Then book your care wash.");
  }
  if (e.membershipId && String(((await tx.get(db.collection(COLLECTIONS.memberships()).doc(e.membershipId))).data() as Membership | undefined)?.cancellationReason ?? "").startsWith("refunded:")) throw new HttpsError("failed-precondition", "This wash ended when your friend's plan was refunded.");
}

/** The friend's code, checked before the plan is sold: real, not their own, and this person has not been here before. */
export async function readInvite(tx: Transaction, db: Firestore, i: { code: string | null | undefined; tenantId: string; customerId: string; now: Date }): Promise<ClubInvite | null> {
  if (!i.code) return null;
  const [record, me, visits, plans] = [
    (await tx.get(db.collection(REFERRAL_CODES).doc(i.code))).data() as ReferralCodeRecord | undefined,
    (await tx.get(db.collection(COLLECTIONS.customers()).doc(i.customerId))).data() as (Customer & { authUid?: string }) | undefined,
    await tx.get(db.collection(COLLECTIONS.jobs()).where("customerId", "==", i.customerId).where("status", "==", "DELIVERED").limit(20)),
    await tx.get(db.collection(COLLECTIONS.memberships()).where("customerId", "==", i.customerId).limit(20)),
  ];
  if (!record || record.tenantId !== i.tenantId) throw new HttpsError("not-found", "That friend's code did not work. Check it, or join without it.");
  if (record.customerId === i.customerId || (me?.authUid && i.code === referralCodeFor(me.authUid))) throw new HttpsError("failed-precondition", "You cannot use your own code.");
  // Somebody who has never been here cannot send a friend: it would only be the same person with a second account.
  if ((await tx.get(db.collection(COLLECTIONS.jobs()).where("customerId", "==", record.customerId).where("status", "==", "DELIVERED").limit(1))).empty) throw new HttpsError("failed-precondition", "That code works after your friend's own first visit. You can join without it.");
  if (!isNewFriend(visits.docs.map((d) => d.data() as ServiceJob), i.now) || plans.docs.some((d) => (d.data() as Membership).activatedAt)) throw new HttpsError("failed-precondition", "A friend's code is for someone new to AutoDeck. You can join without it.");
  if (!me?.phone) throw new HttpsError("failed-precondition", "Add your mobile number in Profile first. Then use your friend's code.");
  return { code: i.code, customerId: record.customerId };
}
