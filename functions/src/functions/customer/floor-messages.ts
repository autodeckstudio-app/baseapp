// Floor staff message the customer whose car they are working on. Same thread as the office (customerMessages),
// so the customer sees one conversation with AutoDeck. Staff reach a thread only through a job in their own
// studio that is still in the building or handed over in the last 2 days; there is no browsing of all threads.
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { onTheApp, type ServiceJob } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import type { AuthorizedUser } from "@autodeck/auth";
import { extractUser, assertRole, assertTenant } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { getFloorThreadSchema, messageCustomerFromFloorSchema } from "../../schemas/office.js";
import { addOfficeMessage, type ThreadMessage } from "./office-messages.js";

const opts = { region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() };
const RECENT_MS = 2 * 86_400_000;
const SHOWN = 30;

/** A job staff may message about: theirs, not cancelled, and not handed over more than 2 days ago. */
export function jobOpenForMessages(job: Pick<ServiceJob, "status" | "updatedAt">, nowMs: number): boolean {
  if (job.status === "CANCELLED") return false;
  if (job.status !== "DELIVERED") return true;
  const at = Date.parse(job.updatedAt ?? "");
  return Number.isFinite(at) && nowMs - at <= RECENT_MS;
}

async function readJob(db: Firestore, user: AuthorizedUser, jobId: string): Promise<ServiceJob> {
  const job = (await db.collection(COLLECTIONS.jobs()).doc(jobId).get()).data() as ServiceJob | undefined;
  if (!job) throw new HttpsError("not-found", "Job not found.");
  assertTenant(user, job.tenantId);
  if (user.claims.role === "studio" && user.claims.studioId !== job.studioId) throw new HttpsError("permission-denied", "This car is at another studio.");
  if (!jobOpenForMessages(job, Date.now())) throw new HttpsError("failed-precondition", "This visit is closed. The office can still message the customer.");
  return job;
}

/** Staff: the customer's thread for a job, oldest first, plus who the customer is. */
export const getFloorThread = onCall(opts, async (request) => {
  const user = extractUser(request);
  assertRole(user, "studio", "admin");
  const data = validate(getFloorThreadSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "message.read");
  const db = getFirestore();
  const job = await readJob(db, user, data.jobId);
  const c = (await db.collection(COLLECTIONS.customers()).doc(job.customerId).get()).data();
  if (!c || c["tenantId"] !== job.tenantId) throw new HttpsError("not-found", "Customer not found.");
  const s = await db.collection(COLLECTIONS.customerMessages()).where("tenantId", "==", job.tenantId).where("customerId", "==", job.customerId).limit(100).get();
  const messages: ThreadMessage[] = s.docs
    .map((d) => d.data() as ThreadMessage)
    .map((m) => ({ id: m.id, from: m.from, text: m.text, createdAt: m.createdAt, officeReadAt: m.officeReadAt ?? null }))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .slice(-SHOWN);
  const name = String(c["name"] ?? "").trim();
  return { customerFirstName: name.split(/\s+/)[0] || "Customer", onApp: !!c["authUid"] && onTheApp(c) && !c["deletedAt"], phone: typeof c["phone"] === "string" ? c["phone"] : null, messages };
});

/** Staff: send the customer a message about their car. It reaches them as a message from AutoDeck. */
export const messageCustomerFromFloor = onCall(opts, async (request) => {
  const user = extractUser(request);
  assertRole(user, "studio", "admin");
  const data = validate(messageCustomerFromFloorSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "customer.message");
  const db = getFirestore();
  const job = await readJob(db, user, data.jobId);
  const ref = db.collection(COLLECTIONS.customers()).doc(job.customerId);
  await db.runTransaction(async (tx) => {
    const c = (await tx.get(ref)).data();
    if (!c || c["deletedAt"] || c["tenantId"] !== job.tenantId) throw new HttpsError("not-found", "Customer not found.");
    if (!c["authUid"] || !onTheApp(c)) throw new HttpsError("failed-precondition", "This customer is not on the app yet. Call them instead.");
    addOfficeMessage(db, tx, { tenantId: job.tenantId, customerId: job.customerId, text: data.text, byUid: user.uid });
    writeAuditLog(tx, { action: "customer.message_sent", entityType: "Customer", entityId: job.customerId, user, studioId: job.studioId, after: { name: c["name"] ?? "" }, metadata: { text: data.text, jobId: job.id, from: "floor" } });
  });
  return { sent: true };
});
