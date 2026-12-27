import { onCall, HttpsError } from "firebase-functions/v2/https";
import { FieldPath, FieldValue, getFirestore } from "firebase-admin/firestore";
import { warrantyFaces, warrantyTerm, type SavedWarrantyTerm, type ServiceJob, type Warranty } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { extractUser, assertRole, assertTenant } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { readJobCard } from "../../lib/job-card-read.js";
import { readWarrantyFaces, readWorkRecord } from "../../lib/warranty-cards.js";
import { buildWarrantyCard, cardTerm } from "../../lib/warranty-builder.js";
import { setWarrantyTermSchema } from "../../schemas/job.js";

// Office says how long a film or coating is covered: once per product, remembered for every next car.
// On a car that has already gone home it also completes that car's card. Years a customer already holds can be made
// longer, and a slip can be put right within a day; after that they are never cut.
const SLIP_MS = 24 * 3_600_000;
export const setWarrantyTerm = onCall({ region: "asia-south1", invoker: "public", enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin");
  const data = validate(setWarrantyTermSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "service.update");
  const db = getFirestore();
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(db.collection(COLLECTIONS.jobs()).doc(data.jobId));
    if (!snap.exists) throw new HttpsError("not-found", "Job not found.");
    const job = { ...(snap.data() as ServiceJob), id: snap.id };
    assertTenant(user, job.tenantId);
    if (job.status === "CANCELLED" || job.checkOf) throw new HttpsError("failed-precondition", "This visit has no warranty.");
    const gone = job.status === "DELIVERED", record = await readWorkRecord(tx, db, job.id), card = await readJobCard(tx, db, job);
    const faces = gone && record ? await readWarrantyFaces(tx, db, job, record) : warrantyFaces(card.parts, job.fitted, (id) => card.services.find((s) => s.id === id));
    const at = faces.findIndex((f) => f.lineId === data.lineId), face = faces[at];
    if (!face) throw new HttpsError("not-found", "No film or coating on this line.");
    const service = card.services.find((s) => s.id === face.serviceId), part = card.parts.find((p) => p.lineId === data.lineId);
    const asBooked = service !== undefined && part?.title === face.product;
    const saved: SavedWarrantyTerm = { value: data.value, unit: data.unit };
    if (!asBooked && !gone) throw new HttpsError("failed-precondition", "Another product was used. Add its years after the car goes home.");

    const now = new Date().toISOString(), configRef = db.collection(COLLECTIONS.studioConfig()).doc(job.studioId);
    const [config, cards] = await Promise.all([tx.get(configRef), tx.get(db.collection(COLLECTIONS.warranties()).where("jobId", "==", job.id))]);
    if (!config.exists) throw new HttpsError("not-found", "Studio not found.");
    // The term the product or its maker already states is used as it is; only a different answer is saved.
    const own = asBooked ? warrantyTerm(service) : null, same = own !== null && own.unit === data.unit && own.value === data.value;
    const term = same ? own : data.unit ? { value: data.value, unit: data.unit, by: "studio" as const } : null;
    const full = { ...face, term, label: same ? service?.warrantyLabel || null : null };
    let warrantyId: string | null = null, write: (() => void) | null = null;
    if (gone) {
      const mine = cards.docs.map((d) => ({ ref: d.ref, w: { ...(d.data() as Warranty), id: d.id } })).filter((d) => d.w.tenantId === job.tenantId);
      const held = mine.find((d) => (d.w.lineId ? d.w.lineId === data.lineId : d.w.serviceId === face.serviceId));
      if (held?.w.revokedAt) throw new HttpsError("failed-precondition", "This card was cancelled.");
      const startedAt = job.sealedAt ?? now;
      if (held) {
        const next = cardTerm(full, held.w.startDate), until = (w: Pick<Warranty, "term" | "endDate">) => (w.term?.unit === "lifetime" ? "9999" : w.endDate ?? "");
        if (!held.w.lineId || (until(next) < until(held.w) && Date.parse(now) - Date.parse(held.w.termAt ?? held.w.sealedAt) > SLIP_MS)) throw new HttpsError("failed-precondition", "The customer already holds this card. Its years can be made longer, not shorter.");
        warrantyId = held.w.id; write = () => tx.update(held.ref, { ...next, ...(held.w.term ? {} : { termAt: now }) });
      }
      else {
        const id = mine.some((d) => d.w.id === job.id) || at > 0 ? `${job.id}-${data.lineId}` : job.id;
        warrantyId = id; write = () => tx.create(db.collection(COLLECTIONS.warranties()).doc(id), buildWarrantyCard(job, full, startedAt, id));
      }
    }
    if (asBooked) tx.update(configRef, new FieldPath("warrantyTerms", face.serviceId), same ? FieldValue.delete() : saved, "updatedAt", now);
    write?.();
    writeAuditLog(tx, {
      action: "warranty.term_set", entityType: gone ? "Warranty" : "Service", entityId: warrantyId ?? face.serviceId, user, studioId: job.studioId,
      before: { term: service ? warrantyTerm(service, config.data()?.["warrantyTerms"]?.[face.serviceId]) : null },
      after: { product: face.product, value: data.value, unit: data.unit, remembered: asBooked, jobId: job.id },
    });
    return { warrantyId, remembered: asBooked };
  });
});
