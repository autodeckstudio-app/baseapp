// "Tell the customer": ready words for customers without the app. Sending one clears it, and anything older about the same booking.
import { getFirestore } from "firebase-admin/firestore";
import { onCall } from "firebase-functions/v2/https";
import { z } from "zod";
import type { Customer } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { wordsToSend } from "../../lib/customer-words.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { assertRole, extractUser } from "../../middleware/auth.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { validate } from "../../middleware/validate.js";

const schema = z.object({ /** This one was just sent. */ sent: z.string().min(1).max(300).optional() }).strict();
export interface CustomerWords { id: string; customerId: string; name: string; phone: string; title: string; body: string; entityType: string | null; entityId: string | null; createdAt: string }

export const customerWords = onCall({ region: "asia-south1", invoker: "public", enforceAppCheck: shouldEnforceAppCheck() }, async (request): Promise<{ words: CustomerWords[] }> => {
  const user = extractUser(request);
  assertRole(user, "admin");
  const { sent } = validate(schema, request.data ?? {});
  await enforceRateLimit(subjectFrom(user), "office.queue");
  const db = getFirestore(), col = db.collection(COLLECTIONS.notifications()), tenantId = user.claims.tenantId;
  let words = await wordsToSend(db, tenantId);
  const done = words.find((w) => w.id === sent);
  if (done) {
    const older = (await col.where("userId", "==", done.userId).where("toTell", "==", true).limit(100).get()).docs.filter((d) => d.data()["entityId"] === done.entityId && d.data()["tenantId"] === tenantId && String(d.data()["createdAt"]) <= done.createdAt);
    const batch = db.batch(), at = new Date().toISOString();
    for (const d of older) batch.update(d.ref, { toTell: false, toldAt: at, toldBy: user.uid });
    await batch.commit();
    words = words.filter((w) => w.id !== done.id);
  }
  const ids = [...new Set(words.map((w) => w.userId))];
  const people = new Map((ids.length ? await db.getAll(...ids.map((id) => db.collection(COLLECTIONS.customers()).doc(id))) : []).map((d) => [d.id, d.data() as Customer | undefined]));
  return { words: words.flatMap((w) => { const c = people.get(w.userId); return c?.phone ? [{ id: w.id, customerId: w.userId, name: c.name || "Customer", phone: c.phone, title: w.title, body: w.body, entityType: w.entityType, entityId: w.entityId, createdAt: w.createdAt }] : []; }) };
});
