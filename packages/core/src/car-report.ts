// Car history report (owner design "History", Dec 2026). The customer shares a link to a read-only page
// that lists every finished visit for one car, so a buyer can see how it was looked after. Prices are
// shown only when the customer turns them on. Built on the server only, from AutoDeck's own records.

import { isPpc } from "./service-homes.js";
export const CAR_REPORT_DAYS = 90;

export interface CarReportVisit {
  date: string; // ISO
  services: string[];
  totalPaise: number | null; // null when prices are hidden
}

export interface CarReportCover {
  label: string; // "Ceramic coating"
  until: string; // ISO date
}

export interface CarReport {
  car: { make: string; model: string; year: number | null; plate: string | null };
  since: string | null; // first finished visit
  visitCount: number;
  visits: CarReportVisit[]; // newest first
  cover: CarReportCover[];
  showPrices: boolean;
  generatedAt: string;
}

/** What the customer's app knows about its own share link. */
export interface CarReportLinkState {
  token: string | null;
  showPrices: boolean;
  expiresAt: string | null;
}

type JobIn = { id: string; status: string; sealedAt: string | null; createdAt: string; totalAmount?: number; lines?: { name: string }[] };
type InvoiceIn = { jobId: string; status: string; total: number; lineItems?: { description?: string; serviceName?: string }[] };
type ProtectionIn = { kind: string; provider?: string | null; expiryDate: string | null; status: string; source?: string };

const FEE = /^(pickup|drop) fee$/i;
const COVER_LABEL: Record<string, string> = { ceramic: "Ceramic coating", ppf: "Paint protection film", extended_warranty: "Extended warranty" };

function servicesFor(job: JobIn, invoice: InvoiceIn | undefined): string[] {
  const out: string[] = [];
  const add = (n?: string | null) => { const t = (n ?? "").trim(); if (t && !FEE.test(t) && !out.includes(t)) out.push(t); };
  for (const li of invoice?.lineItems ?? []) add(li.serviceName ?? li.description);
  if (out.length === 0) for (const l of job.lines ?? []) add(l.name);
  return out.length ? out : ["Service visit"];
}

/** Builds the shared page from the server's records. Only delivered visits count; void bills are ignored. */
export function buildCarReport(i: {
  vehicle: { make: string; model: string; year: number | null; registrationNumber: string | null };
  jobs: JobIn[];
  invoices: InvoiceIn[];
  protections: ProtectionIn[];
  showPrices: boolean;
  now: Date;
}): CarReport {
  const done = i.jobs
    .filter((j) => j.status === "DELIVERED")
    .map((j) => ({ j, at: j.sealedAt ?? j.createdAt }))
    .sort((a, b) => b.at.localeCompare(a.at));
  const visits = done.map(({ j, at }) => {
    const inv = i.invoices.find((x) => x.jobId === j.id && x.status !== "void" && x.status !== "draft");
    const total = inv ? inv.total : typeof j.totalAmount === "number" && Number.isInteger(j.totalAmount) ? j.totalAmount : null;
    return { date: at, services: servicesFor(j, inv), totalPaise: i.showPrices ? total : null };
  });
  const today = i.now.toISOString().slice(0, 10);
  const cover = i.protections
    .flatMap((p) => {
      const label = p.kind === "ceramic" && isPpc(p.provider) ? "Paint protection coating" : COVER_LABEL[p.kind];
      const until = p.expiryDate?.slice(0, 10);
      const ok = (p.source ?? "autodeck") === "autodeck" && p.status !== "expired" && label && until && until >= today;
      return ok ? [{ label, until }] : [];
    })
    .sort((a, b) => a.label.localeCompare(b.label));
  return {
    car: { make: i.vehicle.make, model: i.vehicle.model, year: i.vehicle.year, plate: i.vehicle.registrationNumber },
    since: done.at(-1)?.at ?? null,
    visitCount: visits.length,
    visits,
    cover,
    showPrices: i.showPrices,
    generatedAt: i.now.toISOString(),
  };
}
