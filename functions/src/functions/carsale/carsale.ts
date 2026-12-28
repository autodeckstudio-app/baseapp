// Cars for sale: studio stock plus customer submissions behind admin approval.
// Everything goes through callables so private seller data never reaches a buyer.
import { canServePublicPhoto, PUBLIC_LISTING_PHOTOS, publicListingView, type PublicListingPhotoReview } from "../../lib/public-listing.js";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { createHash, randomUUID } from "node:crypto";
import { FIRST_STUDIO_ID, FIRST_TENANT_ID, listingStatusNow, recordOf, type CarLead, type CarListing, type CarListingView } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { extractCustomerUser, extractUser, assertRole, assertTenant } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforcePublicRateLimit, enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import {
  adminSaveListingSchema,
  expressInterestSchema,
  issueListingPhotoUploadUrlSchema,
  listCarLeadsSchema,
  listCarListingsSchema,
  markMyListingSoldSchema,
  removeMyListingPhotoSchema,
  replaceMyListingPhotoSchema,
  noContactInText,
  approveListingPhotoSchema,
  reviewListingSchema,
  setLeadStatusSchema,
  submitMyListingSchema,
} from "../../schemas/carsale.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { requireCustomerDocId, resolveCustomerDocId } from "../../lib/customer-identity.js";

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const DAY = 24 * 3600 * 1000;
/** The studio's own cars stay until they are sold. A customer's car gets 60 days, unless the office picks another length. */
const lastDay = (source: CarListing["source"], days?: number | null): string | null => {
  const n = days === undefined ? (source === "customer" ? 60 : null) : days;
  return n === null ? null : new Date(Date.now() + n * DAY).toISOString();
};
const col = () => getFirestore().collection(COLLECTIONS.carListings());
/** On sale and not past its last day. */
const buyersSee = (l: CarListing, now: number): boolean => ON_SALE.includes(listingStatusNow(l, now));
const newest = (a: string | undefined, b: string | undefined): number => (b ?? "").localeCompare(a ?? "");

/**
 * Ownership across the customer-identity migration: records written before it
 * key the writer by auth uid, current ones by the resolved customer doc id.
 * uid is always the caller's own verified auth uid and customerDocId comes
 * from the fail-closed resolver, so matching either can only attach the
 * caller to records their own login wrote. Every use keeps the tenant
 * re-check; this never matches another person's id.
 */
function ownsId(stored: string | null | undefined, customerDocId: string, uid: string): boolean {
  return stored === customerDocId || stored === uid;
}

function checkPhotos(paths: string[], tenantId: string): void {
  for (const p of paths) {
    if (!p.startsWith(`${tenantId}/listings/`) || p.includes("..")) throw new HttpsError("invalid-argument", "A photo does not belong to this studio.");
  }
}
function checkText(description: string | null | undefined): void {
  if (!noContactInText(description)) throw new HttpsError("invalid-argument", "Please leave phone numbers and links out of the description.");
}

// Admin or customer: short-lived signed PUT URL for one listing photo.
export const issueListingPhotoUploadUrl = onCall({ region: "asia-south1" , enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "customer", "admin");
  const data = validate(issueListingPhotoUploadUrlSchema, request.data);
  await enforceRateLimit(subjectFrom(user), user.claims.role === "customer" ? "paper.submit" : "gallery.create");
  const path = `${user.claims.tenantId}/listings/${randomUUID()}.${EXT[data.contentType]}`;
  const [uploadUrl] = await getStorage().bucket().file(path).getSignedUrl({ version: "v4", action: "write", expires: Date.now() + 10 * 60 * 1000, contentType: data.contentType });
  return { uploadUrl, path, requiredHeaders: { "Content-Type": data.contentType } };
});

// Admin: create or edit a listing (studio stock, or fix up a customer's), set draft/live/reserved/sold.
export const adminSaveListing = onCall({ region: "asia-south1" , enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin");
  const d = validate(adminSaveListingSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "gallery.create");
  checkPhotos(d.photoPaths, user.claims.tenantId);
  checkText(d.description);
  const now = new Date().toISOString();
  const ref = d.listingId ? col().doc(d.listingId) : col().doc();
  const snap = d.listingId ? await ref.get() : null;
  if (d.listingId && !snap?.exists) throw new HttpsError("not-found", "Listing not found.");
  const cur = snap?.exists ? (snap.data() as CarListing) : null;
  if (cur) assertTenant(user, cur.tenantId);
  const status = d.status ?? cur?.status;
  if (!status) throw new HttpsError("invalid-argument", "Say if buyers can see this car.");
  // Its time starts when buyers begin to see it: a new car, a hidden one, or one whose time was over.
  const goingLive = d.status === "live" && !(cur && buyersSee(cur, Date.now()));
  const listing: CarListing = {
    id: ref.id,
    tenantId: user.claims.tenantId,
    studioId: cur?.studioId ?? FIRST_STUDIO_ID,
    source: cur?.source ?? "studio",
    sellerId: cur?.sellerId ?? null,
    status,
    make: d.make, model: d.model, variant: d.variant ?? null, year: d.year, kmDriven: d.kmDriven, fuel: d.fuel, gearbox: d.gearbox,
    bodyType: d.bodyType ?? cur?.bodyType ?? null,
    owners: d.owners, colour: d.colour, area: d.area, askingPrice: d.askingPrice, description: d.description ?? null,
    insuranceValidTill: d.insuranceValidTill ?? null, photoPaths: d.photoPaths,
    sellerName: d.sellerName ?? cur?.sellerName ?? null,
    sellerPhone: d.sellerPhone ?? cur?.sellerPhone ?? null,
    registrationNumber: d.registrationNumber ?? cur?.registrationNumber ?? null,
    reservePrice: d.reservePrice ?? cur?.reservePrice ?? null,
    adminNotes: d.adminNotes ?? cur?.adminNotes ?? null,
    rejectionReason: d.status ? null : cur?.rejectionReason ?? null,
    createdAt: cur?.createdAt ?? now,
    updatedAt: now,
    approvedAt: goingLive ? now : cur?.approvedAt ?? null,
    expiresAt: goingLive ? lastDay(cur?.source ?? "studio") : cur?.expiresAt ?? null,
  };
  await getFirestore().runTransaction(async (tx) => {
    tx.set(ref, listing);
    writeAuditLog(tx, { action: "carListing.saved", entityType: "carListing", entityId: ref.id, user, studioId: listing.studioId, after: { status: listing.status } });
  });
  return { id: ref.id };
});

// Customer: submit (or edit) their own car. New submissions land PENDING. Exact keyed retries preserve current state; owner comes from the login.
export const submitMyListing = onCall({ region: "asia-south1" , enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractCustomerUser(request);
  assertRole(user, "customer");
  const d = validate(submitMyListingSchema, request.data);
  const customerDocId = await requireCustomerDocId(getFirestore(), COLLECTIONS.customers(), user.claims.tenantId, user.uid);
  await enforceRateLimit(subjectFrom(user), "paper.submit");
  checkPhotos(d.photoPaths, user.claims.tenantId);
  checkText(d.description);
  const db=getFirestore();
  const now = new Date().toISOString();
  const ref = d.listingId ? col().doc(d.listingId) : col().doc();
  const requestKey=d.operationId?createHash('sha256').update(JSON.stringify([user.claims.tenantId,customerDocId,d.operationId])).digest('hex'):null;
  const receiptRef=requestKey?db.collection(COLLECTIONS.carListingSubmissions()).doc(requestKey):null;
  // Hash normalized validated input, not field insertion order or raw client JSON.
  const payloadHash=createHash('sha256').update(JSON.stringify(Object.fromEntries(Object.entries(d).filter(([key])=>key!=='operationId').sort(([a],[b])=>a.localeCompare(b))))).digest('hex');
  return db.runTransaction(async(tx)=>{
    const receipt=receiptRef?await tx.get(receiptRef):null;
    if(receipt?.exists){const previous=receipt.data()!;
      if(previous['tenantId']!==user.claims.tenantId||previous['customerId']!==customerDocId)throw new HttpsError('permission-denied','Submission unavailable.');
      if(previous['payloadHash']!==payloadHash)throw new HttpsError('already-exists','This submission key was used with different details.');
      const priorRef=col().doc(previous['listingId']);const prior=await tx.get(priorRef);
      if(!prior.exists||prior.data()!['tenantId']!==user.claims.tenantId||!ownsId(prior.data()!['sellerId'] as string|null,customerDocId,user.uid))throw new HttpsError('failed-precondition','Saved submission needs office review. Do not send it again.');
      return {id:prior.id,replayed:true}; // never reset a reviewed or sold listing on retry
    }
    const snap=d.listingId?await tx.get(ref):null;
    const cur=snap?.exists?snap.data()as CarListing:null;
    if(d.listingId&&!cur)throw new HttpsError('not-found','Listing not found.');
    if(cur&&(!ownsId(cur.sellerId,customerDocId,user.uid)||cur.tenantId!==user.claims.tenantId))throw new HttpsError('permission-denied','This is not your listing.');
  const listing: CarListing = {
    id: ref.id, tenantId: user.claims.tenantId, studioId: cur?.studioId ?? FIRST_STUDIO_ID, source: "customer", sellerId: customerDocId, status: "pending",
    make: d.make, model: d.model, variant: d.variant ?? null, year: d.year, kmDriven: d.kmDriven, fuel: d.fuel, gearbox: d.gearbox, bodyType: d.bodyType ?? null, owners: d.owners,
    colour: d.colour, area: d.area, askingPrice: d.askingPrice, description: d.description ?? null, insuranceValidTill: d.insuranceValidTill ?? null, photoPaths: d.photoPaths,
    sellerName: d.sellerName, sellerPhone: d.sellerPhone, registrationNumber: d.registrationNumber ?? null,
    reservePrice: cur?.reservePrice ?? null, adminNotes: cur?.adminNotes ?? null, rejectionReason: null,
    createdAt: cur?.createdAt ?? now, updatedAt: now, approvedAt: null, expiresAt: null,
  };
    tx.set(ref,listing);
    if(receiptRef)tx.create(receiptRef,{tenantId:user.claims.tenantId,customerId:customerDocId,listingId:ref.id,payloadHash,createdAt:now});
    writeAuditLog(tx,{action:'carListing.submitted',entityType:'carListing',entityId:ref.id,user,studioId:listing.studioId,after:{status:'pending'}});
    return {id:ref.id,replayed:false};
  });
});

// Exact readback for an uncertain keyed submit. Never searches by name/plate or guesses a match.
export const getMyListingSubmission=onCall({region:'asia-south1',enforceAppCheck:shouldEnforceAppCheck()},async(request)=>{
 const user=extractCustomerUser(request);assertRole(user,'customer');
 const raw=request.data as Record<string,unknown>|null;
 if(!raw||Object.keys(raw).length!==1||typeof raw['operationId']!=='string'||!/^[A-Za-z0-9_-]{16,120}$/.test(raw['operationId']))throw new HttpsError('invalid-argument','Check the submission key.');
 await enforceRateLimit(subjectFrom(user),'gallery.read');const db=getFirestore();
 const cid=await requireCustomerDocId(db,COLLECTIONS.customers(),user.claims.tenantId,user.uid);
 const key=createHash('sha256').update(JSON.stringify([user.claims.tenantId,cid,raw['operationId']])).digest('hex');
 const receipt=await db.collection(COLLECTIONS.carListingSubmissions()).doc(key).get();if(!receipt.exists)return{status:'not_found'};
 const r=receipt.data()!;if(r['tenantId']!==user.claims.tenantId||r['customerId']!==cid)throw new HttpsError('permission-denied','Submission unavailable.');
 const listing=await col().doc(r['listingId']).get();if(!listing.exists||listing.data()!['tenantId']!==user.claims.tenantId||!ownsId(listing.data()!['sellerId'] as string|null,cid,user.uid))throw new HttpsError('failed-precondition','Saved submission needs office review.');
 return{status:'committed',id:listing.id,listingStatus:listing.data()!['status']};
});

// Customer: mark their own car as sold. It leaves the buyer list at once and shows as Sold to the seller and in admin.
export const markMyListingSold = onCall({ region: "asia-south1" , enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractCustomerUser(request);
  assertRole(user, "customer");
  const d = validate(markMyListingSoldSchema, request.data);
  const customerDocId = await requireCustomerDocId(getFirestore(), COLLECTIONS.customers(), user.claims.tenantId, user.uid);
  await enforceRateLimit(subjectFrom(user), "paper.submit");
  const ref = col().doc(d.listingId);
  await getFirestore().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError("not-found", "Listing not found.");
    const cur = snap.data() as CarListing;
    if (!ownsId(cur.sellerId, customerDocId, user.uid) || cur.tenantId !== user.claims.tenantId) throw new HttpsError("permission-denied", "This is not your listing.");
    if (cur.status === "sold") return;
    if (cur.status !== "live" && cur.status !== "reserved" && cur.status !== "pending") throw new HttpsError("failed-precondition", "This listing can not be marked as sold.");
    tx.update(ref, { status: "sold", updatedAt: new Date().toISOString() });
    writeAuditLog(tx, { action: "carListing.sold", entityType: "carListing", entityId: ref.id, user, studioId: cur.studioId, before: { status: cur.status }, after: { status: "sold" } });
  });
  return { id: ref.id };
});

// Seller removes one photo from their own listing. Owner only, one photo and its own object, never the listing or other photos.
// Photos are addressed by position (the seller sees signed URLs, not paths); expectedCount guards against a stale view.
export const removeMyListingPhoto = onCall({ region: "asia-south1" , enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractCustomerUser(request);
  assertRole(user, "customer");
  const d = validate(removeMyListingPhotoSchema, request.data);
  const customerDocId = await requireCustomerDocId(getFirestore(), COLLECTIONS.customers(), user.claims.tenantId, user.uid);
  await enforceRateLimit(subjectFrom(user), "paper.submit");
  const ref = col().doc(d.listingId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError("not-found", "Listing not found.");
  const cur = snap.data() as CarListing;
  if (!ownsId(cur.sellerId, customerDocId, user.uid) || cur.tenantId !== user.claims.tenantId) throw new HttpsError("permission-denied", "This is not your listing.");
  if (cur.status === "sold") throw new HttpsError("failed-precondition", "This listing is closed.");
  if (cur.photoPaths.length !== d.expectedCount || d.index >= cur.photoPaths.length) throw new HttpsError("aborted", "Your photos changed. Refresh and try again.");
  if (cur.photoPaths.length <= 1) throw new HttpsError("failed-precondition", "A listing needs at least one photo. Use Replace to swap this photo for a different one.");
  const path = cur.photoPaths[d.index]!;
  checkPhotos([path], cur.tenantId);
  // Object first. A Storage failure leaves the listing untouched so a retry is safe. A missing object is fine.
  try { await getStorage().bucket().file(path).delete({ ignoreNotFound: true }); }
  catch { throw new HttpsError("unavailable", "Could not remove the photo. Nothing was changed. Try again."); }
  await getFirestore().runTransaction(async (tx) => {
    const fresh = (await tx.get(ref)).data() as CarListing;
    if (!ownsId(fresh.sellerId, customerDocId, user.uid)) throw new HttpsError("permission-denied", "This is not your listing.");
    const next = fresh.photoPaths.filter((p) => p !== path);
    if (next.length === 0) throw new HttpsError("failed-precondition", "A listing needs at least one photo.");
    tx.update(ref, { photoPaths: next, updatedAt: new Date().toISOString() });
    writeAuditLog(tx, { action: "carListing.photoRemoved", entityType: "carListing", entityId: ref.id, user, studioId: fresh.studioId, before: { photos: fresh.photoPaths.length }, after: { photos: next.length } });
  });
  return { id: ref.id };
});

// Seller replaces one photo on their own listing. The new file is uploaded first through issueListingPhotoUploadUrl; this call swaps it in
// at that position inside a transaction (owner, expectedCount and the old path are re-checked, so a concurrent edit cannot be overwritten), then
// removes the old object. Old-object removal is best effort: if Storage fails the listing already shows the new photo and a leftover file may remain.
export const replaceMyListingPhoto = onCall({ region: "asia-south1" , enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractCustomerUser(request);
  assertRole(user, "customer");
  const d = validate(replaceMyListingPhotoSchema, request.data);
  const customerDocId = await requireCustomerDocId(getFirestore(), COLLECTIONS.customers(), user.claims.tenantId, user.uid);
  await enforceRateLimit(subjectFrom(user), "paper.submit");
  const ref = col().doc(d.listingId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError("not-found", "Listing not found.");
  const cur = snap.data() as CarListing;
  if (!ownsId(cur.sellerId, customerDocId, user.uid) || cur.tenantId !== user.claims.tenantId) throw new HttpsError("permission-denied", "This is not your listing.");
  if (cur.status === "sold") throw new HttpsError("failed-precondition", "This listing is closed.");
  if (cur.photoPaths.length !== d.expectedCount || d.index >= cur.photoPaths.length) throw new HttpsError("aborted", "Your photos changed. Refresh and try again.");
  checkPhotos([d.newPath], cur.tenantId);
  if (cur.photoPaths.includes(d.newPath)) throw new HttpsError("invalid-argument", "That photo is already on this listing.");
  const [uploaded] = await getStorage().bucket().file(d.newPath).exists();
  if (!uploaded) throw new HttpsError("failed-precondition", "The new photo did not upload. Try again.");
  const oldPath = cur.photoPaths[d.index]!;
  await getFirestore().runTransaction(async (tx) => {
    const fresh = (await tx.get(ref)).data() as CarListing;
    if (!ownsId(fresh.sellerId, customerDocId, user.uid)) throw new HttpsError("permission-denied", "This is not your listing.");
    if (fresh.status === "sold") throw new HttpsError("failed-precondition", "This listing is closed.");
    if (fresh.photoPaths[d.index] !== oldPath || fresh.photoPaths.length !== d.expectedCount) throw new HttpsError("aborted", "Your photos changed. Refresh and try again.");
    const next = fresh.photoPaths.map((p, i) => (i === d.index ? d.newPath : p));
    // Buyers only see photos the office has looked at, so a listing on sale goes back to the office, as it does after any other edit.
    const status = fresh.status === "live" || fresh.status === "reserved" ? "pending" as const : fresh.status;
    tx.update(ref, { photoPaths: next, updatedAt: new Date().toISOString(), ...(status === fresh.status ? {} : { status, approvedAt: null, expiresAt: null }) });
    writeAuditLog(tx, { action: "carListing.photoReplaced", entityType: "carListing", entityId: ref.id, user, studioId: fresh.studioId, before: { photos: fresh.photoPaths.length, status: fresh.status }, after: { photos: next.length, status } });
  });
  let oldRemoved = true;
  try { checkPhotos([oldPath], cur.tenantId); await getStorage().bucket().file(oldPath).delete({ ignoreNotFound: true }); } catch { oldRemoved = false; }
  return { id: ref.id, oldRemoved };
});

// Admin: put a car on sale, or say no with a reason the seller can read. A car already on sale only gets a new last day,
// and one whose time was over comes back as it is, whatever older details it is missing.
export const reviewListing = onCall({ region: "asia-south1" , enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin");
  const d = validate(reviewListingSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "gallery.create");
  if (d.decision === "reject" && !d.reason?.trim()) throw new HttpsError("invalid-argument", "Add a short reason for the seller.");
  const ref = col().doc(d.listingId);
  await getFirestore().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError("not-found", "Listing not found.");
    const cur = snap.data() as CarListing;
    assertTenant(user, cur.tenantId);
    const now = new Date().toISOString();
    const seen = buyersSee(cur, Date.now());
    tx.update(ref, d.decision === "approve"
      ? { status: seen ? cur.status : "live", ...(seen ? {} : { approvedAt: now }), expiresAt: lastDay(cur.source, d.days), rejectionReason: null, updatedAt: now }
      : { status: "rejected", rejectionReason: d.reason ?? null, updatedAt: now });
    // Only the first answer is news for the seller.
    if (d.decision === "approve" && cur.status !== "pending") writeAuditLog(tx, { action: "carListing.saved", entityType: "carListing", entityId: ref.id, user, studioId: cur.studioId, after: { status: seen ? cur.status : "live", days: d.days ?? null } });
    else writeAuditLog(tx, { action: "carListing.reviewed", entityType: "carListing", entityId: ref.id, user, studioId: cur.studioId, after: { decision: d.decision } });
  });
  return { id: ref.id };
});

// Admin: pin ONE reviewed photo as the public cover. Re-approving replaces the pin; removing or
// replacing the photo on the listing revokes it automatically (path/generation no longer matches).
// expectedSha256 pins an approval to exact reviewed bytes: a changed photo can never be silently approved.
export const approveListingPhoto = onCall({ region: "asia-south1" , enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin");
  const d = validate(approveListingPhotoSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "gallery.create");
  const db = getFirestore();
  const snap = await db.collection(COLLECTIONS.carListings()).doc(d.listingId).get();
  if (!snap.exists) throw new HttpsError("not-found", "Listing not found.");
  const listing = snap.data() as CarListing;
  assertTenant(user, listing.tenantId);
  if (!d.photoPath.startsWith(`${listing.tenantId}/listings/`) || d.photoPath.includes(".."))
    throw new HttpsError("invalid-argument", "That photo does not belong to this studio.");
  if (!listing.photoPaths.includes(d.photoPath)) throw new HttpsError("invalid-argument", "That photo is not on this listing.");
  const file = getStorage().bucket().file(d.photoPath);
  const [bytes] = await file.download();
  const [meta] = await file.getMetadata();
  const review: PublicListingPhotoReview = {
    tenantId: listing.tenantId,
    sourcePath: d.photoPath,
    sourceGeneration: String(meta.generation),
    contentSha256: createHash("sha256").update(bytes).digest("hex"),
    contentType: typeof meta.contentType === "string" ? meta.contentType : "image/jpeg",
    byteSize: bytes.byteLength,
    reviewedBy: user.uid,
    reviewedAt: new Date().toISOString(),
  };
  if (d.expectedSha256 && review.contentSha256 !== d.expectedSha256.toLowerCase())
    throw new HttpsError("failed-precondition", "The photo bytes changed since review. Nothing was approved.");
  await db.runTransaction(async (tx) => {
    tx.set(db.collection(PUBLIC_LISTING_PHOTOS).doc(d.listingId), review);
    writeAuditLog(tx, {
      action: "carListing.photoApproved", entityType: "carListing", entityId: d.listingId, user, studioId: listing.studioId,
      after: { sourcePath: d.photoPath, contentSha256: review.contentSha256, byteSize: review.byteSize },
    });
  });
  return { listingId: d.listingId, contentSha256: review.contentSha256 };
});

async function view(l: CarListing, uid: string, authUid?: string): Promise<CarListingView> {
  const bucket = getStorage().bucket();
  const photoUrls = await Promise.all((l.photoPaths ?? []).map(async (p) => (await bucket.file(p).getSignedUrl({ version: "v4", action: "read", expires: Date.now() + 3600 * 1000 }))[0]));
  const mine = ownsId(l.sellerId, uid, authUid ?? uid);
  return { id: l.id, source: l.source, status: listingStatusNow(l, Date.now()), make: l.make, model: l.model, variant: l.variant, year: l.year, kmDriven: l.kmDriven, fuel: l.fuel, gearbox: l.gearbox, bodyType: l.bodyType ?? null, owners: l.owners, colour: l.colour, area: l.area, askingPrice: l.askingPrice, description: l.description, insuranceValidTill: l.insuranceValidTill, photoUrls, mine, rejectionReason: mine ? l.rejectionReason : null, createdAt: l.createdAt };
}

/** A customer sees the asking price only on their own listing, or after asking the studio for it. Staff always see it. */
export function gatePrice(v: CarListingView, who: { role: string; uid: string; legacyUid?: string; sellerId: string | null | undefined; asked: Set<string> }): CarListingView {
  if (who.role !== "customer" || who.sellerId === who.uid || who.sellerId === who.legacyUid || who.asked.has(v.id)) return v;
  return { ...v, askingPrice: 0, priceHidden: true };
}

const ON_SALE: CarListing["status"][] = ["live", "reserved"];
const OPEN: CarListing["status"][] = ["draft", "pending", "live", "reserved"];
const CLOSED: CarListing["status"][] = ["sold", "rejected", "expired"];

// A cap without an order drops whichever rows the database keeps last. These reads ask by status or by
// seller instead, so sold and expired cars can never push a car on sale, or one waiting for review, off a list.
async function listingsWithStatus(tenantId: string, statuses: CarListing["status"][], cap?: number): Promise<CarListing[]> {
  const q = col().where("tenantId", "==", tenantId).where("status", "in", statuses);
  return (await (cap ? q.limit(cap) : q).get()).docs.map((x) => recordOf<CarListing>(x));
}
async function listingsOfSeller(tenantId: string, ids: string[]): Promise<CarListing[]> {
  const snap = await col().where("sellerId", "in", [...new Set(ids)]).get();
  return snap.docs.map((x) => recordOf<CarListing>(x)).filter((l) => l.tenantId === tenantId);
}
async function listingsForOffice(tenantId: string): Promise<CarListing[]> {
  const [open, closed] = await Promise.all([listingsWithStatus(tenantId, OPEN), listingsWithStatus(tenantId, CLOSED, 300)]);
  closed.sort((a, b) => newest(a.updatedAt, b.updatedAt));
  return [...open, ...closed.slice(0, 100)];
}

// Customers: live and reserved listings (not expired), plus their own in any status. Staff with includeAll get private fields too.
export const listCarListings = onCall({ region: "asia-south1" , enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "customer", "studio", "admin");
  const d = validate(listCarListingsSchema, request.data ?? {});
  const customerDocId = user.claims.role === "customer"
    ? await requireCustomerDocId(getFirestore(), COLLECTIONS.customers(), user.claims.tenantId, user.uid)
    : await resolveCustomerDocId(getFirestore(), COLLECTIONS.customers(), user.claims.tenantId, user.uid);
  const identityId = customerDocId ?? user.uid;
  await enforceRateLimit(subjectFrom(user), "gallery.read");
  const staffAll = user.claims.role !== "customer" && d.includeAll === true;
  const now = Date.now();
  const all = staffAll ? await listingsForOffice(user.claims.tenantId)
    : d.mine === true ? await listingsOfSeller(user.claims.tenantId, [identityId, user.uid])
    : await listingsWithStatus(user.claims.tenantId, ON_SALE);
  if (staffAll) {
    all.sort((a, b) => newest(a.updatedAt, b.updatedAt));
    const out = await Promise.all(all.map(async (l) => ({ ...(await view(l, identityId)), sellerName: l.sellerName, sellerPhone: l.sellerPhone, registrationNumber: l.registrationNumber, reservePrice: l.reservePrice, adminNotes: l.adminNotes, photoPaths: l.photoPaths ?? [], expiresAt: l.expiresAt ?? null })));
    return { listings: out };
  }
  const keep = all
    .filter((l) => (d.mine === true ? ownsId(l.sellerId, identityId, user.uid) : buyersSee(l, now)))
    .sort((a, b) => newest(a.createdAt, b.createdAt))
    .slice(0, 100);
  // A customer sees an asking price only for their own listings, or after they asked the studio for it (an "interest" lead).
  const asked = new Set<string>();
  if (user.claims.role === "customer") {
    // Leads written before the identity migration key the buyer by auth uid.
    const buyerIds = identityId === user.uid ? [identityId] : [identityId, user.uid];
    const seen = new Set<string>();
    for (const buyerId of buyerIds) {
      const leads = await getFirestore().collection(COLLECTIONS.carLeads()).where("buyerId", "==", buyerId).get();
      for (const x of leads.docs) {
        if (seen.has(x.id)) continue;
        seen.add(x.id);
        const ld = x.data() as CarLead;
        if (ld.kind === "interest") asked.add(ld.listingId);
      }
    }
  }
  return {
    listings: await Promise.all(keep.map(async (l) => {
      return gatePrice(await view(l, identityId, user.uid), { role: user.claims.role, uid: identityId, legacyUid: user.uid, sellerId: l.sellerId, asked });
    })),
  };
});

// Customer: "I'm interested" or "Report this listing". Goes to the admin inbox; seller details are never shared.
export const expressInterest = onCall({ region: "asia-south1" , enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractCustomerUser(request);
  assertRole(user, "customer");
  const d = validate(expressInterestSchema, request.data);
  const customerDocId = await requireCustomerDocId(getFirestore(), COLLECTIONS.customers(), user.claims.tenantId, user.uid);
  await enforceRateLimit(subjectFrom(user), "paper.submit");
  const lsnap = await col().doc(d.listingId).get();
  if (!lsnap.exists) throw new HttpsError("not-found", "Listing not found.");
  const listing = lsnap.data() as CarListing;
  assertTenant(user, listing.tenantId);
  if (ownsId(listing.sellerId, customerDocId, user.uid)) throw new HttpsError("failed-precondition", "This is your own listing.");
  if (!buyersSee(listing, Date.now())) throw new HttpsError("failed-precondition", "This car is no longer listed.");
  const profile = await getFirestore().collection(COLLECTIONS.customers()).doc(customerDocId).get();
  const pd = (profile.data() ?? {}) as { name?: string; displayName?: string; phone?: string };
  const ref = getFirestore().collection(COLLECTIONS.carLeads()).doc();
  const now = new Date().toISOString();
  const lead: CarLead = { id: ref.id, tenantId: listing.tenantId, listingId: listing.id, kind: d.kind, buyerId: customerDocId, buyerName: pd.name ?? pd.displayName ?? "Customer", buyerPhone: d.phone ?? pd.phone ?? null, note: d.note ?? null, status: "new", createdAt: now, updatedAt: now };
  await getFirestore().runTransaction(async (tx) => {
    tx.set(ref, lead);
    writeAuditLog(tx, { action: "carLead.created", entityType: "carLead", entityId: ref.id, user, studioId: listing.studioId, after: { kind: d.kind, listingId: listing.id } });
  });
  return { id: ref.id };
});

export const listCarLeads = onCall({ region: "asia-south1" , enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin");
  validate(listCarLeadsSchema, request.data ?? {});
  await enforceRateLimit(subjectFrom(user), "gallery.read");
  // Every lead still to be handled is listed; only closed ones are capped.
  const leadsWith = (statuses: CarLead["status"][]) => getFirestore().collection(COLLECTIONS.carLeads()).where("tenantId", "==", user.claims.tenantId).where("status", "in", statuses);
  const [open, closed] = await Promise.all([leadsWith(["new", "contacted"]).get(), leadsWith(["closed"]).limit(300).get()]);
  const leads = [...open.docs, ...closed.docs].map((x) => x.data() as CarLead).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return { leads };
});

export const setCarLeadStatus = onCall({ region: "asia-south1" , enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin");
  const d = validate(setLeadStatusSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "gallery.create");
  const ref = getFirestore().collection(COLLECTIONS.carLeads()).doc(d.leadId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError("not-found", "Lead not found.");
  assertTenant(user, (snap.data() as CarLead).tenantId);
  await ref.update({ status: d.status, updatedAt: new Date().toISOString() });
  return { id: ref.id };
});

// Public browsing: anyone, signed in or not, can see live and reserved cars. Public fields only, never seller details.
export const listPublicCarListings = onCall({ region: "asia-south1", cors: true , enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  await enforcePublicRateLimit(request.rawRequest, "gallery.read");
  const now = Date.now();
  const keep = (await listingsWithStatus(FIRST_TENANT_ID, ON_SALE))
    .filter((l) => buyersSee(l, now))
    .sort((a, b) => newest(a.createdAt, b.createdAt))
    .slice(0, 60);
  // Anonymous response is an explicit allowlist (see lib/public-listing.ts): no price, owner info, description or photos.
  // photoUrl is the revocable handler URL, present only while a same-tenant review of a current photo exists;
  // the handler re-checks live state and the exact object generation on every request and 404s otherwise.
  const reviews = keep.length
    ? await getFirestore().getAll(...keep.map((l) => getFirestore().collection(PUBLIC_LISTING_PHOTOS).doc(l.id)))
    : [];
  const reviewBy = new Map(reviews.filter((r) => r.exists).map((r) => [r.id, r.data() as PublicListingPhotoReview]));
  const now2 = Date.now();
  const base = `https://asia-south1-${process.env.GCLOUD_PROJECT ?? "autodeck-studio"}.cloudfunctions.net/publicListingPhoto`;
  const listings = keep.map((l) => ({ ...publicListingView(l), photoUrl: canServePublicPhoto(l, reviewBy.get(l.id), now2) ? `${base}?listingId=${l.id}` : null }));
  return { listings };
});
