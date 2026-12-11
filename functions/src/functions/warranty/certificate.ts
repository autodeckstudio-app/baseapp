// Brand e-warranty cards on AutoDeck warranty records (Dec 2026).
//
// The brand registers an installation on its own portal and sends back an
// e-warranty card (PDF or image). Staff attach that file to the warranty the
// job sealed, and the customer opens it from the car's e-warranty card.
//
// Three callables, same private-file pattern as inspection photos and invoice
// PDFs:
//   issueWarrantyCertificateUploadUrl  staff: create-only signed PUT URL
//   attachWarrantyCertificate          staff: verifies the stored object, records it, audit-logged
//   getWarrantyCertificateUrl          owner or staff: 10-minute signed read URL
// The warranty's terms stay sealed; only the certificate fields are written.
import { randomUUID } from "node:crypto";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { z } from "zod";
import type { Warranty } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import type { AuthorizedUser } from "@autodeck/auth";
import { extractUser, assertRole, assertTenant } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { requireCustomerDocId } from "../../lib/customer-identity.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";

export const CERTIFICATE_TYPES: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png" };
export const CERTIFICATE_MAX_BYTES = 10 * 1024 * 1024;
const WINDOW_MS = 10 * 60 * 1000;
const id = z.string().min(1).max(128).regex(/^[^/]+$/);

export const certificatePathPattern = (tenantId: string, warrantyId: string) =>
  new RegExp(`^${tenantId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/warranties/${warrantyId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.(pdf|jpg|png)$`);

async function loadForStaff(user: AuthorizedUser, warrantyId: string) {
  const snap = await getFirestore().collection(COLLECTIONS.warranties()).doc(warrantyId).get();
  if (!snap.exists) throw new HttpsError("not-found", "Warranty not found.");
  const w = snap.data() as Warranty;
  assertTenant(user, w.tenantId);
  if (user.claims.role === "studio" && user.claims.studioId !== w.studioId) throw new HttpsError("permission-denied", "This warranty belongs to another studio.");
  if (w.revokedAt) throw new HttpsError("failed-precondition", "This warranty was revoked. A certificate can't be attached.");
  return { ...w, id: snap.id };
}

export const issueWarrantyCertificateUploadUrl = onCall({ region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "studio", "admin", "superadmin");
  const data = validate(z.object({ warrantyId: id, contentType: z.enum(["application/pdf", "image/jpeg", "image/png"]) }).strict(), request.data);
  await enforceRateLimit(subjectFrom(user), "warranty.certificateUpload");
  const w = await loadForStaff(user, data.warrantyId);
  const path = `${w.tenantId}/warranties/${w.id}/${randomUUID()}.${CERTIFICATE_TYPES[data.contentType]}`;
  // Create-only (generation-match 0) and owner-stamped from the first byte, so the storage read rule applies at once.
  const requiredHeaders = { "Content-Type": data.contentType, "x-goog-meta-customerId": w.customerId, "x-goog-meta-vehicleId": w.vehicleId, "x-goog-if-generation-match": "0" };
  const [uploadUrl] = await getStorage().bucket().file(path).getSignedUrl({ version: "v4", action: "write", expires: Date.now() + WINDOW_MS, contentType: data.contentType, extensionHeaders: requiredHeaders });
  return { uploadUrl, path, requiredHeaders, maxBytes: CERTIFICATE_MAX_BYTES };
});

export const attachWarrantyCertificate = onCall({ region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "studio", "admin", "superadmin");
  const data = validate(z.object({ warrantyId: id, path: z.string().min(1).max(400) }).strict(), request.data);
  await enforceRateLimit(subjectFrom(user), "warranty.certificateUpload");
  const w = await loadForStaff(user, data.warrantyId);
  if (!certificatePathPattern(w.tenantId, w.id).test(data.path)) throw new HttpsError("invalid-argument", "That file does not belong to this warranty.");
  const file = getStorage().bucket().file(data.path);
  const [exists] = await file.exists();
  if (!exists) throw new HttpsError("failed-precondition", "The file has not finished uploading. Try again.");
  const [meta] = await file.getMetadata();
  const size = Number(meta.size ?? 0), type = String(meta.contentType ?? "");
  const owner = (meta.metadata as Record<string, unknown> | undefined)?.customerId;
  if (!CERTIFICATE_TYPES[type] || !data.path.endsWith(`.${CERTIFICATE_TYPES[type]}`)) throw new HttpsError("invalid-argument", "Use a PDF, JPG or PNG.");
  if (size <= 0 || size > CERTIFICATE_MAX_BYTES) throw new HttpsError("invalid-argument", "The file must be under 10 MB.");
  if (owner !== w.customerId) throw new HttpsError("failed-precondition", "The file's owner does not match this warranty.");
  const db = getFirestore();
  const ref = db.collection(COLLECTIONS.warranties()).doc(w.id);
  const now = new Date().toISOString();
  await db.runTransaction(async (tx) => {
    const fresh = (await tx.get(ref)).data() as Warranty | undefined;
    if (!fresh || fresh.tenantId !== w.tenantId || fresh.revokedAt) throw new HttpsError("failed-precondition", "The warranty changed. Refresh and try again.");
    const update = { certificatePath: data.path, certificateContentType: type, certificateAttachedAt: now, certificateAttachedBy: user.uid };
    tx.update(ref, update);
    writeAuditLog(tx, { action: "warranty.certificateAttached", entityType: "Warranty", entityId: w.id, user, studioId: fresh.studioId, before: { certificatePath: fresh.certificatePath ?? null }, after: { name: fresh.warrantyLabel, ...update } });
  });
  return { ok: true, certificatePath: data.path };
});

export const getWarrantyCertificateUrl = onCall({ region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "customer", "studio", "admin", "superadmin");
  const { warrantyId } = validate(z.object({ warrantyId: id }).strict(), request.data);
  await enforceRateLimit(subjectFrom(user), "warranty.certificateRead");
  const db = getFirestore();
  const snap = await db.collection(COLLECTIONS.warranties()).doc(warrantyId).get();
  if (!snap.exists) throw new HttpsError("not-found", "Warranty not found.");
  const w = snap.data() as Warranty;
  assertTenant(user, w.tenantId);
  if (user.claims.role === "studio" && user.claims.studioId !== w.studioId) throw new HttpsError("permission-denied", "This warranty belongs to another studio.");
  if (user.claims.role === "customer" && w.customerId !== await requireCustomerDocId(db, COLLECTIONS.customers(), user.claims.tenantId, user.uid)) throw new HttpsError("permission-denied", "This is not your warranty.");
  if (w.revokedAt) throw new HttpsError("failed-precondition", "This warranty was revoked.");
  if (!w.certificatePath || !certificatePathPattern(w.tenantId, snap.id).test(w.certificatePath)) throw new HttpsError("failed-precondition", "The brand e-warranty card isn't attached yet.");
  const [url] = await getStorage().bucket().file(w.certificatePath).getSignedUrl({ version: "v4", action: "read", expires: Date.now() + WINDOW_MS });
  return { url, expiresInSeconds: 600 };
});
