import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import { z } from "zod";
import type { Customer } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { firstSignIn } from "../../lib/app-customers.js";
import { extractUser, assertRole, assertTenant } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";

const schema = z.object({
  name: z.string().trim().min(2).max(100),
  // Optional since QA 3 Dec 2026 (D9): a walk-in may give a phone only, or no contact at all.
  email: z.string().trim().toLowerCase().email().max(200).optional(),
  phone: z.string().trim().regex(/^\+?[0-9]{10,13}$/).optional(),
}).strict();

/**
 * Studio walk-in: register a new customer by email, or return the existing one.
 * The customer's login is created now (email marked verified) so that when they
 * later sign in with Google using this address, Google links to this same login
 * and they land on this record. No duplicate record, nothing is sent to them.
 * New function, additive.
 */
export const createWalkinCustomer = onCall({ region: "asia-south1" , enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "studio", "admin");
  assertTenant(user, user.claims.tenantId);
  const data = validate(schema, request.data);
  await enforceRateLimit(subjectFrom(user), "customer.walkin");

  const db = getFirestore();
  const adminAuth = getAuth();
  const tenantId = user.claims.tenantId;
  const phone = data.phone ? (data.phone.startsWith("+") ? data.phone : `+91${data.phone.slice(-10)}`) : "";

  // No email: an unclaimed record with no login. Same phone in this business returns that record.
  // The customer can claim it later at the counter once they share an email (issueClaimCode).
  if (!data.email) {
    if (phone) {
      const same = await db.collection(COLLECTIONS.customers()).where("tenantId", "==", tenantId).where("phone", "==", phone).limit(1).get();
      const hit = same.docs[0];
      if (hit && !(hit.data() as Customer).deletedAt) return { customerId: hit.id, existingAccount: false, alreadyRegistered: true, customer: hit.data(), created: false, loginExisted: false };
    }
    const ref = db.collection(COLLECTIONS.customers()).doc();
    const now = new Date().toISOString();
    const customer: Customer = {
      id: ref.id, tenantId, authUid: "", name: data.name, phone, email: "",
      notificationPrefs: { push: false, quietMode: true },
      appSince: null, createdAt: now, updatedAt: now, deletedAt: null,
    };
    await db.runTransaction(async (tx) => {
      tx.set(ref, customer);
      writeAuditLog(tx, { action: "customer.created", entityType: "Customer", entityId: ref.id, user, studioId: null, after: { id: ref.id, tenantId, name: data.name, via: "walkin", contact: phone ? "phone" : "none" } });
    });
    return { customerId: ref.id, existingAccount: false, alreadyRegistered: false, customer, created: true, loginExisted: false };
  }
  const email = data.email;

  let uid: string;
  let existed = true;
  let signedIn: string | null = null;
  try {
    const login = await adminAuth.getUserByEmail(email);
    uid = login.uid;
    signedIn = firstSignIn(login);
  } catch (e) {
    if ((e as { code?: string }).code !== "auth/user-not-found") throw new HttpsError("internal", "Could not check this email.");
    existed = false;
    uid = (await adminAuth.createUser({ email, emailVerified: true, displayName: data.name })).uid;
  }

  const ref = db.collection(COLLECTIONS.customers()).doc(uid);
  const result = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists) {
      const c = snap.data() as Customer;
      if (c.tenantId !== tenantId) throw new HttpsError("permission-denied", "That email belongs to another business.");
      if (!c.email) tx.update(ref, { email });
      return { customer: { ...c, email: c.email ?? email }, created: false };
    }
    const now = new Date().toISOString();
    const customer: Customer = {
      id: uid,
      tenantId,
      authUid: uid,
      name: data.name,
      phone,
      email,
      notificationPrefs: { push: true, quietMode: false },
      appSince: signedIn,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    tx.set(ref, customer);
    writeAuditLog(tx, { action: "customer.created", entityType: "Customer", entityId: uid, user, studioId: null, after: { id: uid, tenantId, name: data.name, via: "walkin" } });
    return { customer, created: true };
  });
  // customerId / existingAccount / alreadyRegistered are what the studio app reads; the rest is kept for older callers.
  return { customerId: result.customer.id, existingAccount: false, alreadyRegistered: !result.created, customer: result.customer, created: result.created, loginExisted: existed };
});
