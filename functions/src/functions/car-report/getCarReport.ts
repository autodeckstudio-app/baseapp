// PUBLIC: anyone holding a car history link may open it, signed in or not (the point is to send it to a
// buyer). So no App Check and no sign-in. Safety: the token is 32 random bytes, looked up by its SHA-256
// (raw tokens are not used as document ids); revoked or expired links read as "not found"; a shared
// limiter per caller IP runs before any read; the page shows only the car, finished visits, AutoDeck
// recorded cover, and prices only if the owner turned them on. No names, phone numbers or addresses.
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { buildCarReport } from "@autodeck/core";
import type { CarReport, Vehicle } from "@autodeck/core";
import { COLLECTIONS, SUBCOLLECTIONS } from "@autodeck/database";
import { carReportReleaseEnabled } from "../../lib/release-gates.js";
import { hitLimiter } from "../../lib/shop-rate-limit.js";
import { callerAddresses } from "../../middleware/rateLimit.js";
import { getCarReportSchema } from "../../schemas/car-report.js";
import { carReportTokenHash, type CarReportLinkDoc } from "./car-report-link.js";

type Input = Parameters<typeof buildCarReport>[0];
const RULE = { limit: 30, windowMs: 60_000 } as const;
const GONE = "This report link has expired or was turned off.";

export const getCarReport = onCall({ region: "asia-south1" }, async (request): Promise<CarReport> => {
  if (!carReportReleaseEnabled()) throw new HttpsError("not-found", GONE);
  const parsed = getCarReportSchema.safeParse(request.data);
  if (!parsed.success) throw new HttpsError("not-found", GONE);
  const db = getFirestore();
  const { claimed, seen } = callerAddresses(request.rawRequest);
  const hits = await Promise.all([
    hitLimiter(db, { scope: "getCarReport", rawId: claimed, rule: RULE }),
    ...(seen === claimed ? [] : [hitLimiter(db, { scope: "getCarReport.network", rawId: seen, rule: { ...RULE, limit: RULE.limit * 10 } })]),
  ]);
  if (hits.some((h) => !h.allowed)) throw new HttpsError("resource-exhausted", "Too many attempts. Try again shortly.");

  const linkSnap = await db.collection(COLLECTIONS.carReportLinks()).doc(carReportTokenHash(parsed.data.token)).get();
  const link = linkSnap.data() as CarReportLinkDoc | undefined;
  if (!link || link.revokedAt || Date.parse(link.expiresAt) <= Date.now()) throw new HttpsError("not-found", GONE);

  const vSnap = await db.collection(COLLECTIONS.vehicles()).doc(link.vehicleId).get();
  const v = vSnap.data() as Vehicle | undefined;
  // A car that was removed or passed to another owner stops sharing.
  if (!v || v.deletedAt || v.tenantId !== link.tenantId || v.ownerId !== link.customerId) throw new HttpsError("not-found", GONE);

  const [jobs, invoices, protections] = await Promise.all([
    db.collection(COLLECTIONS.jobs()).where("tenantId", "==", link.tenantId).where("vehicleId", "==", link.vehicleId).where("customerId", "==", link.customerId).get(),
    db.collection(COLLECTIONS.invoices()).where("tenantId", "==", link.tenantId).where("vehicleId", "==", link.vehicleId).where("customerId", "==", link.customerId).get(),
    db.collection(SUBCOLLECTIONS.vehicleProtections(link.vehicleId)).where("tenantId", "==", link.tenantId).get(),
  ]);
  return buildCarReport({
    vehicle: { make: v.make, model: v.model, year: v.year ?? null, registrationNumber: v.registrationNumber ?? null },
    jobs: jobs.docs.map((d) => ({ ...d.data(), id: d.id })) as unknown as Input["jobs"],
    invoices: invoices.docs.map((d) => d.data()) as unknown as Input["invoices"],
    protections: protections.docs.map((d) => d.data()) as unknown as Input["protections"],
    showPrices: link.showPrices,
    now: new Date(),
  });
});
