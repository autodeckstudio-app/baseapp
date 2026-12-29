import { logger } from "firebase-functions/v2";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import { contactEmail, type Customer } from "@autodeck/core";
import { FIRST_TENANT_ID } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { extractRawAuth } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit } from "../../middleware/rateLimit.js";
import { setupCustomerProfileSchema } from "../../schemas/customer.js";
import { resolveClaims } from "../../lib/roleResolver.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { joinByEmail } from "../../lib/join-customers.js";
import { flagCustomerContact } from "../../lib/customer-contact-flags.js";

/**
 * Finds or makes the customer's record after they sign in with Google (or by phone in the emulator).
 *
 * One person, one record: someone the team already saved at the counter keeps that record, found by the email Google
 * has verified. A mobile number is never enough, because nobody checked it. Any other unused record with the same
 * email is joined into it. Only someone new gets a new record.
 *
 * The app asks once for a mobile. It fills an empty one only; after that Office corrects it.
 *
 * Tenant and role are decided here, never by the client. After this call the client MUST call getIdToken(true) to
 * receive the new claims. Safe to call on every sign-in.
 */
export const setupCustomerProfile = onCall(
  { region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() },
  async (request) => {
    const rawAuth = extractRawAuth(request);
    const data = validate(setupCustomerProfileSchema, request.data);
    await enforceRateLimit({ uid: rawAuth.uid, tenantId: null, role: null }, "auth.setupProfile");

    const { uid, phone } = rawAuth;
    const tenantId = FIRST_TENANT_ID; // Server-determined — not client-settable
    const db = getFirestore();
    const adminAuth = getAuth();
    const customers = db.collection(COLLECTIONS.customers());
    const email = contactEmail({ email: rawAuth.email ?? "" });
    const verified = request.auth?.token["email_verified"] === true ? email : "";
    // Claims are not set yet at this point.
    const me = { uid, phone, email: rawAuth.email, claims: { role: "customer" as const, tenantId, studioId: null } };

    const result = await db.runTransaction(async (tx) => {
      const own = await tx.get(customers.doc(uid));
      if (own.exists && own.get("authUid") !== uid) throw new HttpsError("failed-precondition", "You already have an account with us under another Google email. Please sign in with that one.");
      const live = (d: { get: (f: string) => unknown }) => d.get("tenantId") === tenantId && !d.get("deletedAt");
      const mine = own.exists ? own : (await tx.get(customers.where("authUid", "==", uid).limit(3))).docs.find(live);
      const saved = mine ?? (verified ? (await tx.get(customers.where("email", "==", verified).limit(10))).docs.filter((d) => live(d) && !d.get("authUid")).sort((a, b) => String(a.get("createdAt")).localeCompare(String(b.get("createdAt"))))[0] : undefined);
      const now = new Date().toISOString();

      if (saved) {
        const existing = saved.data() as Customer;
        const add: Partial<Customer> = {
          // Remember the sign-in email so the studio can find this customer by it.
          ...(!existing.email && email ? { email } : {}), ...(existing.appSince ? {} : { appSince: now }),
          ...(mine ? {} : { authUid: uid, notificationPrefs: { push: true, quietMode: false }, updatedAt: now }),
          ...(data.phone && !existing.phone ? { phone: data.phone, updatedAt: now } : {}),
        };
        if (Object.keys(add).length) tx.update(saved.ref, add);
        if (!mine) writeAuditLog(tx, { action: "customer.linked", entityType: "Customer", entityId: saved.id, user: me, studioId: null, after: { name: existing.name } });
        if (add.phone) writeAuditLog(tx, { action: "customer.profile_updated", entityType: "Customer", entityId: saved.id, user: me, studioId: null, before: { phone: "" }, after: { phone: add.phone } });
        // The team made this record, and this is the first time they open it themselves.
        return { customer: { ...existing, ...add, id: saved.id }, isNew: false, welcomeBack: existing.appSince === null };
      }
      if (data.onlyKnown) return null;

      // First sign-in — name required (Google supplies one)
      const tokenName = typeof request.auth?.token["name"] === "string" ? String(request.auth.token["name"]).trim() : "";
      const name = data.name ?? (tokenName.length >= 2 ? tokenName.slice(0, 100) : undefined);
      if (!name) throw new HttpsError("invalid-argument", "Name is required for new customers.");
      const customer: Customer = {
        id: uid, tenantId, authUid: uid, name, phone: data.phone ?? phone ?? "", ...(email ? { email } : {}),
        notificationPrefs: { push: true, quietMode: false }, appSince: now, createdAt: now, updatedAt: now, deletedAt: null,
      };
      tx.set(customers.doc(uid), customer);
      writeAuditLog(tx, { action: "customer.created", entityType: "Customer", entityId: uid, user: me, studioId: null, after: { id: uid, tenantId, name, phone: customer.phone } });
      return { customer, isNew: true, welcomeBack: false };
    });
    if (!result) return { customer: null, customerId: null, isNew: false, welcomeBack: false, claimsUpdated: false };

    // Two more records of the same person never stop a sign-in; Office can still join them by hand.
    let { customer, welcomeBack } = result;
    if (verified) {
      try {
        const id = await joinByEmail(db, tenantId, customer.id, verified, me);
        const fresh = (await customers.doc(id).get()).data() as Customer;
        if (id !== customer.id) welcomeBack = true;
        customer = { ...fresh, id };
      } catch (e) { logger.error("Records of one customer were not joined at sign-in", { error: e instanceof Error ? e.message : String(e) }); }
    }

    // Set claims after the transaction commits (cannot be inside it). Uses
    // the shared role resolver rather than a flat "customer" so a studio
    // owner or roster staff member who also books through the customer app
    // is never demoted by it.
    await resolveClaims(adminAuth, db, { ...(request.auth?.token as Record<string, unknown>), uid });
    await flagCustomerContact(db, { id: customer.id, tenantId, email: customer.email ?? null });

    // Phone sign-in never sets the Firebase Auth displayName on its own, so Home would greet nobody.
    if (result.isNew) await adminAuth.updateUser(uid, { displayName: customer.name });

    // Client must call getIdToken(true) to receive updated claims
    return { customer, customerId: customer.id, isNew: result.isNew, welcomeBack, claimsUpdated: true };
  },
);
