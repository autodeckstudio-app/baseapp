// Car history share link, customer side. One live link per car. Sharing again keeps the same link
// (so a link already sent to a buyer keeps working) and only changes "show prices". Stopping revokes it.
// Links last CAR_REPORT_DAYS. The token is a bearer secret kept server side only (rules deny clients).
import { createHash, randomBytes } from "node:crypto";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { CAR_REPORT_DAYS } from "@autodeck/core";
import type { CarReportLinkState, Vehicle } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { extractUser, assertRole } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { carReportReleaseEnabled } from "../../lib/release-gates.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { requireCustomerDocId } from "../../lib/customer-identity.js";
import { carReportVehicleSchema, setCarReportLinkSchema } from "../../schemas/car-report.js";

const opts = { region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() } as const;

export interface CarReportLinkDoc {
  token: string;
  tenantId: string;
  customerId: string;
  vehicleId: string;
  showPrices: boolean;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
  revokedAt: string | null;
}

export const carReportTokenHash = (token: string) => createHash("sha256").update(token).digest("hex");

async function ownedVehicle(db: FirebaseFirestore.Firestore, vehicleId: string, tenantId: string, customerId: string) {
  const snap = await db.collection(COLLECTIONS.vehicles()).doc(vehicleId).get();
  const v = snap.data() as Vehicle | undefined;
  if (!v || v.tenantId !== tenantId || v.ownerId !== customerId || v.deletedAt) throw new HttpsError("not-found", "Car not found.");
  return v;
}

function liveLinks(db: FirebaseFirestore.Firestore, tenantId: string, customerId: string, vehicleId: string) {
  return db.collection(COLLECTIONS.carReportLinks())
    .where("tenantId", "==", tenantId).where("customerId", "==", customerId).where("vehicleId", "==", vehicleId).where("revokedAt", "==", null);
}

function stateOf(d: CarReportLinkDoc | null, now: number): CarReportLinkState {
  if (!d || Date.parse(d.expiresAt) <= now) return { token: null, showPrices: false, expiresAt: null };
  return { token: d.token, showPrices: d.showPrices, expiresAt: d.expiresAt };
}

export const getMyCarReportLink = onCall(opts, async (request) => {
  const user = extractUser(request);
  assertRole(user, "customer");
  if (!carReportReleaseEnabled()) throw new HttpsError("failed-precondition", "Car history sharing is not available.");
  const data = validate(carReportVehicleSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "carReport.manage");
  const db = getFirestore();
  const tenantId = user.claims.tenantId;
  const customerId = await requireCustomerDocId(db, COLLECTIONS.customers(), tenantId, user.uid);
  await ownedVehicle(db, data.vehicleId, tenantId, customerId);
  const snap = await liveLinks(db, tenantId, customerId, data.vehicleId).get();
  const now = Date.now();
  const live = snap.docs.map((d) => d.data() as CarReportLinkDoc).find((d) => Date.parse(d.expiresAt) > now) ?? null;
  return stateOf(live, now);
});

export const setCarReportLink = onCall(opts, async (request) => {
  const user = extractUser(request);
  assertRole(user, "customer");
  if (!carReportReleaseEnabled()) throw new HttpsError("failed-precondition", "Car history sharing is not available.");
  const data = validate(setCarReportLinkSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "carReport.manage");
  const db = getFirestore();
  const tenantId = user.claims.tenantId;
  const customerId = await requireCustomerDocId(db, COLLECTIONS.customers(), tenantId, user.uid);
  await ownedVehicle(db, data.vehicleId, tenantId, customerId);
  const query = liveLinks(db, tenantId, customerId, data.vehicleId);

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(query);
    const now = Date.now();
    const iso = new Date(now).toISOString();
    const docs = snap.docs.map((d) => ({ ref: d.ref, d: d.data() as CarReportLinkDoc }));
    const keep = data.share ? docs.find((x) => Date.parse(x.d.expiresAt) > now) ?? null : null;
    for (const x of docs) if (x !== keep) tx.update(x.ref, { revokedAt: iso, updatedAt: iso });

    if (!data.share) {
      if (docs.length) writeAuditLog(tx, { action: "car_report.stopped", entityType: "Vehicle", entityId: data.vehicleId, user, studioId: null, metadata: { customerId, links: docs.length } });
      return stateOf(null, now);
    }
    let link: CarReportLinkDoc;
    if (keep) {
      link = { ...keep.d, showPrices: data.showPrices, updatedAt: iso };
      tx.update(keep.ref, { showPrices: data.showPrices, updatedAt: iso });
    } else {
      const token = randomBytes(32).toString("base64url");
      link = {
        token, tenantId, customerId, vehicleId: data.vehicleId, showPrices: data.showPrices,
        createdAt: iso, updatedAt: iso, expiresAt: new Date(now + CAR_REPORT_DAYS * 86_400_000).toISOString(), revokedAt: null,
      };
      tx.create(db.collection(COLLECTIONS.carReportLinks()).doc(carReportTokenHash(token)), link);
    }
    writeAuditLog(tx, {
      action: "car_report.shared", entityType: "Vehicle", entityId: data.vehicleId, user, studioId: null,
      after: { showPrices: link.showPrices, expiresAt: link.expiresAt, newLink: !keep }, metadata: { customerId },
    });
    return stateOf(link, now);
  });
});
