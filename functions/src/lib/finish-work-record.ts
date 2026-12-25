// Writes the formal work record when staff mark a car ready, from what they ticked on the job card. It replaces three
// separate steps: writing each job down, checking each one, and the office locking the list (owner, 25 Dec 2026).
//
// Honest by construction: a service line is written as done by the person who ticked it last, and as checked by the
// person who marked the car ready. Film and ceramic are never guessed. Without the answer to "what was fitted", the
// car cannot be marked ready, because the car's history and warranty are built from it.
import { createHash } from "node:crypto";
import { HttpsError } from "firebase-functions/v2/https";
import type { Firestore, Transaction } from "firebase-admin/firestore";
import { partProgress, protectionLifecycleTarget, reviewPerformedWork, visitWorkReadiness, type LifecycleTarget, type Service, type ServiceJob, type WorkFact, type WorkLedger } from "@autodeck/core";
import { COLLECTIONS, SUBCOLLECTIONS } from "@autodeck/database";
import type { AuthorizedUser } from "@autodeck/auth";
import { writeAuditLog } from "../middleware/audit.js";
import { readJobCard } from "./job-card-read.js";
import { workSnapshotSchema } from "./work-snapshot-schema.js";

const changed = () => new HttpsError("failed-precondition", "The work on this car changed. Open the card again.");
const hash = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("hex");

/** Reads and checks everything first. Returns the write to run with the stage change, or null when there is nothing to
 *  write (one plain service on its own: such a visit never needed a record). */
export async function prepareWorkRecord(tx: Transaction, db: Firestore, job: ServiceJob, user: AuthorizedUser, now: string): Promise<(() => void) | null> {
  const ref = db.collection(COLLECTIONS.jobPerformedWork()).doc(job.id);
  const [saved, card] = await Promise.all([tx.get(ref), readJobCard(tx, db, job)]);
  if (card.approvals.length > 100) throw changed();
  if (card.approvals.some((a) => a.status === "pending")) throw new HttpsError("failed-precondition", "Customer approval pending");
  const extras = card.approvals.filter((a) => a.status === "approved");
  const rawLines = Array.isArray(job.lines) ? job.lines : [{ serviceId: job.serviceId, name: (job as ServiceJob & { serviceName?: string }).serviceName ?? "Service" }];
  if (!saved.exists && !job.visitId && rawLines.length === 1 && extras.length === 0 && !Object.keys(job.fitted ?? {}).length) return null;

  const scope = { tenantId: job.tenantId, studioId: job.studioId, jobId: job.id, vehicleId: job.vehicleId, customerId: job.customerId };
  const sourceJobHash = hash(rawLines);
  const parsed = saved.exists ? workSnapshotSchema.safeParse(saved.data()) : null;
  if (parsed && !parsed.success) throw changed();
  const old = parsed?.success ? parsed.data : null;
  if (old && (old.sourceJobHash !== sourceJobHash || Object.entries(scope).some(([k, v]) => old.ledger.scope[k as keyof typeof scope] !== v))) throw changed();
  if (old) {
    const history = workSnapshotSchema.safeParse((await tx.get(db.collection(SUBCOLLECTIONS.jobPerformedWorkRevisions(job.id)).doc(String(old.ledger.revision)))).data());
    if (!history.success || JSON.stringify(history.data) !== JSON.stringify(old)) throw changed();
  }
  const booked = rawLines.map((l) => ({ serviceId: l.serviceId, name: l.name }));
  const approved = extras.map((a) => ({ id: a.id, serviceId: a.serviceId, serviceName: a.serviceName, status: a.status }));
  if (old?.ledger.sealedAt && visitWorkReadiness({ scope, booked, extras: approved, ledger: old.ledger as WorkLedger }).ready) return null;

  const ledger: WorkLedger = old ? structuredClone(old.ledger) as WorkLedger : { scope, revision: 0, sealedAt: null, facts: [],
    lines: booked.map((l, i) => ({ id: `booked-${i}`, serviceId: l.serviceId, productId: null, title: l.name, source: "booked" as const, approvalId: null, approvalStatus: null })) };
  for (const a of approved) if (!ledger.lines.some((l) => l.id === `extra-${a.id}`)) ledger.lines.push({ id: `extra-${a.id}`, serviceId: a.serviceId, productId: null, title: a.serviceName, source: "approved_extra", approvalId: a.id, approvalStatus: "approved" });
  const products: Record<string, string> = { ...(old?.products ?? {}) };
  for (const line of ledger.lines) {
    if (ledger.facts.some((f) => f.lineId === line.id)) continue;
    const part = card.parts.find((p) => p.lineId === line.id), fitted = job.fitted?.[line.id];
    const base = { lineId: line.id, qcBy: null, qcAt: null, warranty: { kind: "unknown" as const } };
    if (part?.fits && !fitted) throw new HttpsError("failed-precondition", `Say what was fitted for ${line.title} first.`);
    if (fitted) {
      const productId = `fitted-${line.id}`;
      products[productId] = fitted.name; line.productId = productId;
      ledger.facts.push({ ...base, action: fitted.replaces ? "replace" : "install", productId, productKind: fitted.kind, coverage: fitted.area, targetId: fitted.replaces?.id ?? null, targetRevision: fitted.replaces?.revision ?? null, performedBy: fitted.by, performedAt: fitted.at });
    } else {
      // Nobody's word stands in for a tick: the app asks "is it done?" and ticks the rest before this runs.
      if (part && !partProgress(part, job.workSteps).finished) throw new HttpsError("failed-precondition", `Tick ${line.title} first. Every service on this car needs its work ticked.`);
      const last = part ? partProgress(part, job.workSteps).last : null;
      ledger.facts.push({ ...base, action: "service", productId: null, productKind: null, coverage: null, targetId: null, targetRevision: null, performedBy: last?.by ?? user.uid, performedAt: last?.at ?? now });
    }
  }
  for (const f of ledger.facts as WorkFact[]) if (!f.qcBy || !f.qcAt) { f.qcBy = user.uid; f.qcAt = now; }

  const records = await tx.get(db.collection(SUBCOLLECTIONS.vehicleProtections(job.vehicleId)));
  const targets: LifecycleTarget[] = records.docs.flatMap((d) => { const p = d.data(); return typeof p["kind"] === "string" && (p["id"] === undefined || p["id"] === d.id) ? [protectionLifecycleTarget({ ...(p as { tenantId: string; vehicleId: string; customerId: string; kind: string }), id: d.id }, job.studioId)] : []; });
  const issues = reviewPerformedWork(ledger, { scope, vehicleActive: true, terms: [], targets }).filter((i) => !["terms_missing", "terms_changed", "removal_terms"].includes(i.code));
  if (issues.some((i) => i.code === "target_changed" || i.code === "target_reused")) throw new HttpsError("failed-precondition", "The old film on this car changed. Say what was fitted again.");
  ledger.revision += 1; ledger.sealedAt = now;
  const next = { sourceJobHash, ledger, products, evidence: old?.evidence ?? [] };
  if (issues.length || !workSnapshotSchema.safeParse(next).success || !visitWorkReadiness({ scope, booked, extras: approved, ledger }).ready) throw changed();
  const historyRef = db.collection(SUBCOLLECTIONS.jobPerformedWorkRevisions(job.id)).doc(String(ledger.revision));
  if ((await tx.get(historyRef)).exists) throw changed();
  return () => {
    tx.set(ref, next); tx.set(historyRef, next);
    writeAuditLog(tx, { action: "work.sealed", entityType: "jobPerformedWork", entityId: job.id, user, studioId: job.studioId, before: { revision: old?.ledger.revision ?? 0 }, after: { revision: ledger.revision, fromJobCard: true } });
  };
}

/** The services whose work a sealed record proves, for the warranties issued when the car goes home. A film or coating
 *  counts only when the booked product is what was really fitted. */
export async function warrantedServices(tx: Transaction, db: Firestore, jobId: string): Promise<Array<{ lineId: string; service: Service }>> {
  const parsed = workSnapshotSchema.safeParse((await tx.get(db.collection(COLLECTIONS.jobPerformedWork()).doc(jobId))).data());
  if (!parsed.success) return [];
  const { ledger, products } = parsed.data, out: Array<{ lineId: string; service: Service }> = [];
  for (const line of ledger.lines) {
    const fact = ledger.facts.find((f) => f.lineId === line.id);
    if (!fact || (fact.action !== "install" && fact.action !== "replace") || products[fact.productId ?? ""] !== line.title) continue;
    const snap = await tx.get(db.collection(COLLECTIONS.services()).doc(line.serviceId));
    if (snap.exists) out.push({ lineId: line.id, service: { ...(snap.data() as Service), id: snap.id } });
  }
  return out;
}
