import { parseRetainedTransportBatch, type RetainedTransportBatch } from "@autodeck/core";
import type { Firestore, Transaction } from "firebase-admin/firestore";
import type { AuthorizedUser } from "@autodeck/auth";
import { HttpsError } from "firebase-functions/v2/https";
import { z } from "zod";
import { COLLECTIONS } from "@autodeck/database";
import { assertRole } from "../middleware/auth.js";
import { readScopedRetainedVisitTransportInTransaction } from "./visit-retained-transport-read.js";

const id = z.string().regex(/^[A-Za-z0-9_-]{1,120}$/), schema = z.object({ requestIds: z.array(id).min(1).max(20) }).strict();
type Doc = Record<string, unknown>;
type Row = RetainedTransportBatch["rows"][number];
const unavailable = (): never => { throw new HttpsError("not-found", "Journey row unavailable."); };

/**
 * Pickup and drop requests with what is really left to do on each. One transaction, at most 20 named rows.
 * A row outside the reader's own studio or account refuses the whole call. A row whose own records do not agree
 * comes back as `review`: nobody can act on it, it is never passed off as an ordinary row, and the rest still load.
 */
export async function readScopedRetainedTransportList(db: Firestore, user: AuthorizedUser, raw: unknown) {
  assertRole(user, "customer", "studio", "admin");
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw new HttpsError("invalid-argument", "Choose at most 20 exact journey rows.");
  const ids = parsed.data.requestIds, customer = user.claims.role === "customer";
  if (new Set(ids).size !== ids.length) throw new HttpsError("invalid-argument", "Choose each journey row once.");
  return db.runTransaction(async (tx) => {
    const read = async (collection: string, key: string): Promise<Doc | undefined> => (await tx.get(db.collection(collection).doc(key))).data();
    const scoped: { requestId: string; r: Doc; b: Doc | undefined }[] = [];
    // The whole audience is checked before any private money record is read.
    for (const requestId of ids) {
      const r = await read(COLLECTIONS.pickupRequests(), requestId);
      if (!r || r["id"] !== requestId || r["bookingId"] !== requestId || r["tenantId"] !== user.claims.tenantId || (user.claims.role === "studio" && r["studioId"] !== user.claims.studioId)) return unavailable();
      const b = await read(COLLECTIONS.bookings(), requestId);
      if (b && b["tenantId"] !== r["tenantId"]) return unavailable();
      if (customer) {
        const c = typeof r["customerId"] === "string" ? await read(COLLECTIONS.customers(), r["customerId"]) : undefined;
        if (!b || !c || c["tenantId"] !== user.claims.tenantId || c["deletedAt"] || c["erasureState"] === "purging" || c["authUid"] !== user.uid || b["customerId"] !== r["customerId"]) return unavailable();
      }
      scoped.push({ requestId, r, b });
    }
    const rows: Row[] = [];
    for (const { requestId, r, b } of scoped) rows.push(await readRow(tx, db, user, requestId, r, b));
    return {
      batch: parseRetainedTransportBatch({ rows }, ids),
      bookings: scoped.map(({ requestId, b }) => ({ requestId, status: typeof b?.["status"] === "string" ? b["status"] : "" })),
    };
  });
}

async function readRow(tx: Transaction, db: Firestore, user: AuthorizedUser, requestId: string, r: Doc, b: Doc | undefined): Promise<Row> {
  const legacy: Row = { requestId, kind: "legacy" }, review: Row = { requestId, kind: "review" };
  if (!b) return legacy;
  if (b["id"] !== requestId || ["studioId", "customerId"].some((k) => b[k] !== r[k])) return review;
  const read = async (collection: string, key: string): Promise<Doc | undefined> => (await tx.get(db.collection(collection).doc(key))).data();
  const visitId = b["visitId"] ?? r["visitId"];
  // A request made before the booking joined a visit does not name its job, so the booking's own job is looked up.
  let jobId = r["jobId"];
  if (!jobId && visitId) {
    const jobs = await tx.get(db.collection(COLLECTIONS.jobs()).where("bookingId", "==", requestId).limit(2));
    if (jobs.size !== 1) return review;
    jobId = jobs.docs[0]?.id;
  }
  const signed = !!(b["visitCancellationChargeId"] || b["visitServiceReturnId"] || b["transportReadRevision"]);
  if (!jobId) return signed ? review : legacy;
  if (!id.safeParse(jobId).success) return review;
  const key = String(jobId);
  const [job, returned, charge, retention, closure] = [
    await read(COLLECTIONS.jobs(), key), await read(COLLECTIONS.visitServiceReturns(), key), await read(COLLECTIONS.visitCancellationCharges(), key),
    await read(COLLECTIONS.visitTransportRetentions(), key), await read(COLLECTIONS.visitTransportClosures(), key),
  ];
  const root = returned ?? (charge?.["version"] === 2 ? charge : null);
  if (!root && !retention && !closure && !signed && !job?.["visitServiceReturnId"]) return legacy;
  if (!root || !retention || !id.safeParse(visitId).success || (r["visitId"] && r["visitId"] !== visitId)) return review;
  const visit = await read(COLLECTIONS.carVisits(), String(visitId));
  if (!job || job["id"] !== key || job["bookingId"] !== requestId || job["visitId"] !== visitId || !visit || visit["id"] !== visitId || visit["transportJobId"] !== key ||
    ["tenantId", "studioId", "customerId", "vehicleId"].some((k) => job[k] !== b[k] || visit[k] !== b[k]) || (job["visitServiceReturnId"] && !b["visitServiceReturnId"])) return review;
  try {
    const physical = await readScopedRetainedVisitTransportInTransaction(tx, db, user, String(visitId));
    return physical.requestId === requestId && physical.jobId === key ? { requestId, kind: "retained", physical: { ...physical, requestId } } : review;
  } catch (e) {
    // The money proof said no. Anything else, such as a lost connection, is still an error.
    if (e instanceof HttpsError) return review;
    throw e;
  }
}
