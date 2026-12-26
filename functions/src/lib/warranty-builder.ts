// Builds a Warranty from the completed ServiceJob + its Service catalogue
// entry, both read at seal time (job DELIVERED). Everything is snapshotted —
// later catalogue edits must never alter an already-issued Warranty
// (doc06 §6.4 Rule 3). Warranty.id == jobId, giving deterministic,
// duplicate-proof issuance (see onAdvanceToDelivered in advanceJobStatus.ts).
import { customerServiceName, makerWarranty, termLabel, warrantyEnd, type Service, type ServiceJob, type Warranty, type WarrantyFace } from "@autodeck/core";
import { studioDate } from "./staff-days.js";

export interface BuildWarrantyParams {
  job: ServiceJob;
  service: Service;
  sealedAt: string;
  /** The line this warranty is for, whose roll number it carries. */
  lineId: string;
}

// The start is the date on the studio's own calendar: a car given back at 1 am starts that day, not the day before.
// Returns null when the service carries no warranty (e.g. a plain wash) —
// no Warranty should be issued for such jobs.
export function buildWarranty(params: BuildWarrantyParams): Warranty | null {
  const { job, service, sealedAt, lineId } = params;
  if (!service.warrantyLabel) return null;

  const startDate = studioDate(new Date(sealedAt));

  return {
    id: job.id,
    tenantId: job.tenantId,
    studioId: job.studioId,
    jobId: job.id,
    bookingId: job.bookingId,
    customerId: job.customerId,
    vehicleId: job.vehicleId,
    serviceId: service.id,
    serviceName: customerServiceName(service.name),
    warrantyLabel: service.warrantyLabel,
    coverageTerms: service.warrantyLabel,
    startDate,
    endDate: warrantyEnd(startDate, service.warrantyDurationUnit ? { value: service.warrantyDurationValue, unit: service.warrantyDurationUnit } : null),
    installerEmployeeId: job.assignedEmployeeId,
    productBatchNumber: job.fitted?.[lineId]?.roll ?? null,
    certificateUrl: null,
    qrVerificationToken: null,
    sealedAt,
    revokedAt: null,
    revokedReason: null,
  };
}

/** The card for one film or coating that really went on. With no known term it still says what was fitted and when. */
export function buildWarrantyCard(job: ServiceJob, face: WarrantyFace, sealedAt: string, id: string): Warranty {
  const startDate = studioDate(new Date(sealedAt));
  return {
    id, tenantId: job.tenantId, studioId: job.studioId, jobId: job.id, bookingId: job.bookingId ?? null, customerId: job.customerId, vehicleId: job.vehicleId,
    serviceId: face.serviceId, serviceName: customerServiceName(face.product), ...cardTerm(face, startDate),
    startDate, installerEmployeeId: job.assignedEmployeeId ?? null, productBatchNumber: face.roll,
    lineId: face.lineId, kind: face.kind, area: face.area, brand: face.brand,
    certificateUrl: null, qrVerificationToken: null, sealedAt, revokedAt: null, revokedReason: null,
  };
}
/** The part of a card that says how long. Also used when Office fills in years that were missing. */
export function cardTerm(face: Pick<WarrantyFace, "term" | "type" | "product" | "label">, startDate: string): Pick<Warranty, "term" | "warrantyLabel" | "coverageTerms" | "endDate"> {
  const { term } = face, words = face.label ?? (term ? termLabel(term) : null);
  return { term, warrantyLabel: words ?? face.type, coverageTerms: (term?.by === "maker" ? makerWarranty(face.product)?.terms : null) ?? words ?? "", endDate: warrantyEnd(startDate, term) };
}
