import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore, type DocumentSnapshot } from "firebase-admin/firestore";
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

  // One person, one record: the email decides, then the mobile of a record that has no email yet.
  const customers = db.collection(COLLECTIONS.customers());
  const saved = async (field: "email" | "phone" | "authUid", value: string) => (await customers.where("tenantId", "==", tenantId).where(field, "==", value).get()).docs.filter((d) => !d.get("deletedAt"));
  const known = async (hit: DocumentSnapshot, add: Partial<Customer>) => {
    const c = { ...hit.data(), id: hit.id } as Customer, fresh = Object.fromEntries(Object.entries(add).filter(([k, v]) => v && !c[k as keyof Customer]));
    if (Object.keys(fresh).length) await db.runTransaction(async (tx) => {
      tx.update(hit.ref, { ...fresh, updatedAt: new Date().toISOString() });
      writeAuditLog(tx, { action: "customer.profile_updated", entityType: "Customer", entityId: hit.id, user, studioId: null, before: { email: c.email ?? null, phone: c.phone }, after: fresh });
    });
    return { customerId: hit.id, existingAccount: false, alreadyRegistered: true, customer: { ...c, ...fresh }, created: false, loginExisted: !!c.authUid };
  };
  const byPhone = phone ? await saved("phone", phone) : [];
  if (data.email) {
    const same = await saved("email", data.email), hit = same.find((d) => d.get("appSince")) ?? same[0] ?? byPhone.find((d) => !d.get("email") && !d.get("authUid"));
    if (hit) return known(hit, { email: data.email, phone });
  }

  // No email: a record with no login. It joins the customer's Google account once their email is added.
  if (!data.email) {
    if (byPhone[0]) return known(byPhone[0], {});
    const ref = customers.doc();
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

  // They sign in with this email, but their record was made at the counter before that.
  const bound = (await saved("authUid", uid))[0];
  if (bound) return known(bound, { email, phone });
  const ref = customers.doc(uid);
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
