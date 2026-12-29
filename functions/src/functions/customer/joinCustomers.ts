// Office: two records of one person become one, or are said to be two people. See lib/join-customers.ts.
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { COLLECTIONS } from "@autodeck/database";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { addGoogleEmails } from "../../lib/app-customers.js";
import { findJoin, joinPlan, runJoin, separate } from "../../lib/join-customers.js";
import { extractUser, assertRole } from "../../middleware/auth.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { validate } from "../../middleware/validate.js";
import { joinCustomersSchema, keepCustomersApartSchema, type JoinPlan } from "../../schemas/customer.js";

const options = { region: "asia-south1", invoker: "public", enforceAppCheck: shouldEnforceAppCheck(), timeoutSeconds: 120, memory: "512MiB" } as const;
/** A record changed while it was being moved. Nothing was saved. */
const changed = (e: unknown): never => { if ([5, 6, 9].includes((e as { code?: number }).code ?? 0)) throw new HttpsError("aborted", "Something changed since you looked. Look once more."); throw e; };

export const joinCustomers = onCall(options, async (request): Promise<JoinPlan> => {
  const user = extractUser(request);
  assertRole(user, "admin");
  const data = validate(joinCustomersSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "customer.join");
  const db = getFirestore(), tenantId = user.claims.tenantId;
  // Office sees which Google account each one is.
  if (data.key === undefined) await addGoogleEmails(db, tenantId, data.customerIds);
  const work = await findJoin(db, tenantId, ...data.customerIds), plan = joinPlan(work);
  if (data.key === undefined) return plan;
  if (plan.stops.length) throw new HttpsError("failed-precondition", plan.stops[0]!);
  if (plan.key !== data.key) throw new HttpsError("aborted", "Something changed since you looked. Look once more.");
  return { ...plan, joinId: await runJoin(db, tenantId, work, user).catch(changed) };
});

export const keepCustomersApart = onCall(options, async (request): Promise<{ apart: true }> => {
  const user = extractUser(request);
  assertRole(user, "admin");
  const data = validate(keepCustomersApartSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "customer.join");
  const db = getFirestore(), tenantId = user.claims.tenantId;
  if ("joinId" in data) {
    const problem = await separate(db, tenantId, data.joinId, user).catch(changed);
    if (problem) throw new HttpsError("failed-precondition", problem);
    return { apart: true };
  }
  const [a, b] = data.customerIds.map((id) => db.collection(COLLECTIONS.customers()).doc(id)) as [FirebaseFirestore.DocumentReference, FirebaseFirestore.DocumentReference];
  await db.runTransaction(async (tx) => {
    const both = await Promise.all([tx.get(a), tx.get(b)]);
    if (a.id === b.id || both.some((s) => !s.exists || s.get("tenantId") !== tenantId)) throw new HttpsError("not-found", "One of them is no longer in the list. Refresh and look again.");
    tx.update(a, { notSameAs: FieldValue.arrayUnion(b.id) });
    tx.update(b, { notSameAs: FieldValue.arrayUnion(a.id) });
    writeAuditLog(tx, { action: "customer.kept_apart", entityType: "Customer", entityId: a.id, user, studioId: null, after: { name: String(both[0]!.get("name") ?? "") }, metadata: { otherId: b.id } });
  });
  return { apart: true };
});
