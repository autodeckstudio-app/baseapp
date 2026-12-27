// Writes the formal work record when staff mark a car ready, from what they ticked on the job card. It replaces three
// separate steps: writing each job down, checking each one, and the office locking the list (owner, 25 Dec 2026).
//
// A service line is written as done by the person who ticked it last, and as checked by the person who marked the car
// ready. Film and ceramic fill themselves from the booking (owner, 26 Dec 2026: "auto pick the protection"): the booked
// product, on the booked part of the car, in place of the same kind that was there before. Staff change it when
// something else was used, on the job card or at handover.
import { createHash } from "node:crypto";
import { HttpsError } from "firebase-functions/v2/https";
import type { Firestore, QuerySnapshot, Transaction } from "firebase-admin/firestore";
import { isAgreedWork, partProgress, protectionLifecycleTarget, reviewPerformedWork, visitWorkReadiness, type FittedWork, type LifecycleTarget, type ServiceJob, type WorkFact, type WorkLedger } from "@autodeck/core";
import { COLLECTIONS, SUBCOLLECTIONS } from "@autodeck/database";
import type { AuthorizedUser } from "@autodeck/auth";
import { writeAuditLog } from "../middleware/audit.js";
import { readJobCard } from "./job-card-read.js";
import { workSnapshotSchema } from "./work-snapshot-schema.js";

const changed = () => new HttpsError("failed-precondition", "The work on this car changed. Open the card again.");
const hash = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("hex");

/** The same kind on the same part of this car, which the new one takes the place of. */
export function sameBefore(records: QuerySnapshot, job: Pick<ServiceJob, "tenantId" | "customerId">, on: Pick<FittedWork, "kind" | "area">, others: Record<string, FittedWork>): FittedWork["replaces"] {
  const taken = new Set(Object.values(others).map((f) => f.replaces?.id));
  const old = records.docs.find((d) => { const p = d.data(); return !taken.has(d.id) && p["tenantId"] === job.tenantId && p["customerId"] === job.customerId && p["kind"] === on.kind && p["coverage"] === on.area && (p["lifecycle"] ?? "current") === "current"; });
  return old ? { id: old.id, revision: Number(old.data()["revision"] ?? 0) } : null;
}

export interface WorkRecord { ledger: WorkLedger; products: Record<string, string>; fitted: Record<string, FittedWork>; write: () => void }

/** Reads and checks everything first. Returns the write to run with the stage change, or null when there is nothing to
 *  write (one plain service on its own: such a visit never needed a record). */
export async function prepareWorkRecord(tx: Transaction, db: Firestore, job: ServiceJob, user: AuthorizedUser, now: string): Promise<WorkRecord | null> {
  const ref = db.collection(COLLECTIONS.jobPerformedWork()).doc(job.id);
  const [saved, card] = await Promise.all([tx.get(ref), readJobCard(tx, db, job)]);
  if (card.approvals.length > 100) throw changed();
  if (card.approvals.some((a) => a.status === "pending")) throw new HttpsError("failed-precondition", "Customer approval pending");
  const extras = card.approvals.filter(isAgreedWork);
  const rawLines = Array.isArray(job.lines) ? job.lines : [{ serviceId: job.serviceId, name: (job as ServiceJob & { serviceName?: string }).serviceName ?? "Service" }];
  if (!saved.exists && !job.visitId && rawLines.length === 1 && extras.length === 0 && !Object.keys(job.fitted ?? {}).length && !card.parts.some((p) => p.fits)) return null;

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
  const records = await tx.get(db.collection(SUBCOLLECTIONS.vehicleProtections(job.vehicleId)));
  const nowFitted: Record<string, FittedWork> = { ...(job.fitted ?? {}) };
  for (const part of card.parts) {
    if (!part.fits || nowFitted[part.lineId]) continue;
    const last = partProgress(part, job.workSteps).last, { kind, area } = part.fits;
    nowFitted[part.lineId] = { name: part.title, kind, area, replaces: sameBefore(records, job, part.fits, nowFitted), at: last?.at ?? now, by: last?.by ?? user.uid, byName: last?.byName ?? (user.displayName || user.email || "Office") };
  }
  for (const line of ledger.lines) {
    if (ledger.facts.some((f) => f.lineId === line.id)) continue;
    const part = card.parts.find((p) => p.lineId === line.id), fitted = nowFitted[line.id];
    const base = { lineId: line.id, qcBy: null, qcAt: null, warranty: { kind: "unknown" as const } };
    if (fitted) ledger.facts.push({ ...base, ...fittedFact(ledger, products, line.id, fitted) });
    else {
      // Nobody's word stands in for a tick: the app asks "is it done?" and ticks the rest before this runs.
      if (part && !partProgress(part, job.workSteps).finished) throw new HttpsError("failed-precondition", `Tick ${line.title} first. Every service on this car needs its work ticked.`);
      const last = part ? partProgress(part, job.workSteps).last : null;
      ledger.facts.push({ ...base, action: "service", productId: null, productKind: null, coverage: null, targetId: null, targetRevision: null, performedBy: last?.by ?? user.uid, performedAt: last?.at ?? now });
    }
  }
  for (const f of ledger.facts as WorkFact[]) if (!f.qcBy || !f.qcAt) { f.qcBy = user.uid; f.qcAt = now; }

  const targets: LifecycleTarget[] = records.docs.flatMap((d) => { const p = d.data(); return typeof p["kind"] === "string" && (p["id"] === undefined || p["id"] === d.id) ? [protectionLifecycleTarget({ ...(p as { tenantId: string; vehicleId: string; customerId: string; kind: string }), id: d.id }, job.studioId)] : []; });
  const issues = reviewPerformedWork(ledger, { scope, vehicleActive: true, terms: [], targets }).filter((i) => !["terms_missing", "terms_changed", "removal_terms"].includes(i.code));
  if (issues.some((i) => i.code === "target_changed" || i.code === "target_reused")) throw new HttpsError("failed-precondition", "The old film on this car changed. Say what was fitted again.");
  ledger.revision += 1; ledger.sealedAt = now;
  const next = { sourceJobHash, ledger, products, evidence: old?.evidence ?? [] };
  if (issues.length || !workSnapshotSchema.safeParse(next).success || !visitWorkReadiness({ scope, booked, extras: approved, ledger }).ready) throw changed();
  const historyRef = db.collection(SUBCOLLECTIONS.jobPerformedWorkRevisions(job.id)).doc(String(ledger.revision));
  if ((await tx.get(historyRef)).exists) throw changed();
  return { ledger, products, fitted: nowFitted, write: () => {
    tx.set(ref, next); tx.set(historyRef, next);
    writeAuditLog(tx, { action: "work.sealed", entityType: "jobPerformedWork", entityId: job.id, user, studioId: job.studioId, before: { revision: old?.ledger.revision ?? 0 }, after: { revision: ledger.revision, fromJobCard: true } });
  } };
}

/** One film or coating as a fact on the record. */
function fittedFact(ledger: WorkLedger, products: Record<string, string>, lineId: string, f: FittedWork): Pick<WorkFact, "action" | "productId" | "productKind" | "coverage" | "targetId" | "targetRevision" | "performedBy" | "performedAt"> {
  const productId = `fitted-${lineId}`, line = ledger.lines.find((l) => l.id === lineId);
  products[productId] = f.name;
  if (line) line.productId = productId;
  return { action: f.replaces ? "replace" : "install", productId, productKind: f.kind, coverage: f.area, targetId: f.replaces?.id ?? null, targetRevision: f.replaces?.revision ?? null, performedBy: f.by, performedAt: f.at };
}

/** The car is ready and the card says the wrong product: correct that one line on the sealed record, as a new version. */
export async function correctFitted(tx: Transaction, db: Firestore, job: ServiceJob, user: AuthorizedUser, now: string, lineId: string, fitted: FittedWork): Promise<(() => void) | null> {
  const ref = db.collection(COLLECTIONS.jobPerformedWork()).doc(job.id), saved = await tx.get(ref);
  if (!saved.exists) return null; // made ready before records were written by themselves: handover writes it
  const parsed = workSnapshotSchema.safeParse(saved.data());
  if (!parsed.success) throw changed();
  const ledger = structuredClone(parsed.data.ledger) as WorkLedger, products = { ...parsed.data.products }, was = ledger.revision;
  const i = ledger.facts.findIndex((f) => f.lineId === lineId);
  if (i < 0) throw changed();
  ledger.facts[i] = { ...ledger.facts[i]!, ...fittedFact(ledger, products, lineId, fitted), qcBy: user.uid, qcAt: now };
  ledger.revision = was + 1; ledger.sealedAt = now;
  const next = { ...parsed.data, ledger, products };
  const historyRef = db.collection(SUBCOLLECTIONS.jobPerformedWorkRevisions(job.id)).doc(String(ledger.revision));
  if ((await tx.get(historyRef)).exists || !workSnapshotSchema.safeParse(next).success) throw changed();
  return () => {
    tx.set(ref, next); tx.set(historyRef, next);
    writeAuditLog(tx, { action: "work.sealed", entityType: "jobPerformedWork", entityId: job.id, user, studioId: job.studioId, before: { revision: was }, after: { revision: ledger.revision, corrected: lineId } });
  };
}
