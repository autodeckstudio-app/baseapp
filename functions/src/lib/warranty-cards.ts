// Which warranty cards a car takes home, read from its sealed work record: one for each film or coating that went on.
import type { Firestore, Transaction } from "firebase-admin/firestore";
import { isPaintProtection, warrantyFaces, type FittedArea, type Service, type ServiceJob, type StudioConfig, type WarrantyFace, type WorkLedger } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { workSnapshotSchema } from "./work-snapshot-schema.js";

type WorkRead = { ledger: WorkLedger; products: Record<string, string> };

export async function readWorkRecord(tx: Transaction, db: Firestore, jobId: string): Promise<WorkRead | null> {
  const parsed = workSnapshotSchema.safeParse((await tx.get(db.collection(COLLECTIONS.jobPerformedWork()).doc(jobId))).data());
  return parsed.success ? { ledger: parsed.data.ledger as WorkLedger, products: parsed.data.products } : null;
}

export async function readWarrantyFaces(tx: Transaction, db: Firestore, job: Pick<ServiceJob, "studioId" | "fitted">, record: WorkRead): Promise<WarrantyFace[]> {
  const on: Record<string, { name: string; kind: WarrantyFace["kind"]; area: FittedArea; roll?: string }> = {};
  const parts = record.ledger.lines.flatMap((line) => {
    const f = record.ledger.facts.find((x) => x.lineId === line.id), kind = f?.productKind;
    if (!f || (f.action !== "install" && f.action !== "replace") || !isPaintProtection(kind)) return [];
    const area = f.coverage as FittedArea, roll = job.fitted?.[line.id]?.roll;
    on[line.id] = { name: record.products[f.productId ?? ""] ?? line.title, kind, area, ...(roll ? { roll } : {}) };
    return [{ lineId: line.id, serviceId: line.serviceId, title: line.title, fits: { kind, area } }];
  });
  if (!parts.length) return [];
  const [config, ...services] = await Promise.all([
    tx.get(db.collection(COLLECTIONS.studioConfig()).doc(job.studioId)),
    ...[...new Set(parts.map((p) => p.serviceId))].map((id) => tx.get(db.collection(COLLECTIONS.services()).doc(id))),
  ]);
  const byId = new Map(services.filter((s) => s.exists).map((s) => [s.id, { ...(s.data() as Service), id: s.id }]));
  return warrantyFaces(parts, on, (id) => byId.get(id), (config.data() as StudioConfig | undefined)?.warrantyTerms);
}
