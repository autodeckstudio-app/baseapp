// Two-way app messages between a customer and the office. Stored in customerMessages (server only: clients
// have no rule access) and read through these callables. The customer's message alerts the office through
// the audit log; office replies go through sendCustomerMessage, which writes the same thread.
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore, type Firestore, type Transaction } from "firebase-admin/firestore";
import { COLLECTIONS } from "@autodeck/database";
import { extractUser, extractCustomerUser, assertRole, assertTenant } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { requireCustomerDocId } from "../../lib/customer-identity.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { getMyMessagesSchema, listOfficeMessagesSchema, markOfficeMessagesReadSchema, sendOfficeMessageSchema } from "../../schemas/office.js";

export type ThreadMessage = { id: string; from: "customer" | "office"; text: string; createdAt: string; officeReadAt: string | null };
type StoredMessage = ThreadMessage & { tenantId: string; customerId: string; byUid: string };

const opts = { region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() };
const THREAD_LIMIT = 100;

/** Newest first by document id: ids start with an inverted timestamp, so an equality query needs no extra index. */
export function messageId(nowMs: number, rand: string): string {
  return `${String(9_999_999_999_999 - nowMs).padStart(13, "0")}_${rand}`;
}

/** Office side of sendCustomerMessage: adds the office's text to the thread inside the caller's transaction. */
export function addOfficeMessage(db: Firestore, tx: Transaction, input: { tenantId: string; customerId: string; text: string; byUid: string }): void {
  const ref = db.collection(COLLECTIONS.customerMessages()).doc(messageId(Date.now(), db.collection("_").doc().id));
  const row: StoredMessage = { id: ref.id, tenantId: input.tenantId, customerId: input.customerId, from: "office", text: input.text, createdAt: new Date().toISOString(), officeReadAt: null, byUid: input.byUid };
  tx.set(ref, row);
}

const view = (m: StoredMessage): ThreadMessage => ({ id: m.id, from: m.from, text: m.text, createdAt: m.createdAt, officeReadAt: m.officeReadAt ?? null });

async function thread(db: Firestore, tenantId: string, customerId: string): Promise<ThreadMessage[]> {
  const s = await db.collection(COLLECTIONS.customerMessages()).where("tenantId", "==", tenantId).where("customerId", "==", customerId).limit(THREAD_LIMIT).get();
  return s.docs.map((d) => view(d.data() as StoredMessage)).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/** Customer writes to the office. */
export const sendOfficeMessage = onCall(opts, async (request) => {
  const user = extractCustomerUser(request);
  assertRole(user, "customer");
  const data = validate(sendOfficeMessageSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "message.toOffice");
  const db = getFirestore();
  const customerId = await requireCustomerDocId(db, COLLECTIONS.customers(), user.claims.tenantId, user.uid);
  const ref = db.collection(COLLECTIONS.customerMessages()).doc(messageId(Date.now(), db.collection("_").doc().id));
  await db.runTransaction(async (tx) => {
    const c = (await tx.get(db.collection(COLLECTIONS.customers()).doc(customerId))).data();
    if (!c || c["deletedAt"]) throw new HttpsError("failed-precondition", "Set up your customer profile first.");
    const row: StoredMessage = { id: ref.id, tenantId: user.claims.tenantId, customerId, from: "customer", text: data.text, createdAt: new Date().toISOString(), officeReadAt: null, byUid: user.uid };
    tx.set(ref, row);
    writeAuditLog(tx, { action: "customer.message_to_office", entityType: "Customer", entityId: customerId, user, studioId: "", after: { name: c["name"] ?? "" }, metadata: { text: data.text } });
  });
  return { id: ref.id };
});

/** Customer reads their own thread, oldest first. */
export const getMyMessages = onCall(opts, async (request) => {
  const user = extractCustomerUser(request);
  assertRole(user, "customer");
  validate(getMyMessagesSchema, request.data ?? {});
  await enforceRateLimit(subjectFrom(user), "message.read");
  const db = getFirestore();
  const customerId = await requireCustomerDocId(db, COLLECTIONS.customers(), user.claims.tenantId, user.uid);
  return { messages: await thread(db, user.claims.tenantId, customerId) };
});

/** Office: one customer's thread, or (no customerId) the latest customer messages across the studio with names. */
export const listOfficeMessages = onCall(opts, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin", "superadmin");
  const data = validate(listOfficeMessagesSchema, request.data ?? {});
  await enforceRateLimit(subjectFrom(user), "message.read");
  const db = getFirestore();
  const tenantId = user.claims.tenantId;
  if (data.customerId) {
    const c = (await db.collection(COLLECTIONS.customers()).doc(data.customerId).get()).data();
    if (!c) throw new HttpsError("not-found", "Customer not found.");
    assertTenant(user, c["tenantId"] as string);
    return { messages: await thread(db, tenantId, data.customerId), inbox: [] };
  }
  const s = await db.collection(COLLECTIONS.customerMessages()).where("tenantId", "==", tenantId).where("from", "==", "customer").limit(THREAD_LIMIT).get();
  const rows = s.docs.map((d) => d.data() as StoredMessage);
  const ids = [...new Set(rows.map((r) => r.customerId))];
  const names = new Map<string, string>();
  if (ids.length) {
    const snaps = await db.getAll(...ids.map((id) => db.collection(COLLECTIONS.customers()).doc(id)));
    for (const sn of snaps) { const v = sn.data(); if (v && v["tenantId"] === tenantId) names.set(sn.id, String(v["name"] ?? "Customer")); }
  }
  const inbox = rows.filter((r) => names.has(r.customerId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((r) => ({ ...view(r), customerId: r.customerId, customerName: names.get(r.customerId)! }));
  return { messages: [], inbox };
});

/** Office marks a customer's messages as read. */
export const markOfficeMessagesRead = onCall(opts, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin", "superadmin");
  const data = validate(markOfficeMessagesReadSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "message.read");
  const db = getFirestore();
  const s = await db.collection(COLLECTIONS.customerMessages()).where("tenantId", "==", user.claims.tenantId).where("customerId", "==", data.customerId).limit(THREAD_LIMIT).get();
  const now = new Date().toISOString();
  const batch = db.batch();
  let n = 0;
  for (const d of s.docs) { const m = d.data() as StoredMessage; if (m.from === "customer" && !m.officeReadAt) { batch.update(d.ref, { officeReadAt: now }); n++; } }
  if (n) await batch.commit();
  return { marked: n };
});
