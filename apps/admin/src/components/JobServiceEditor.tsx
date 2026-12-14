'use client';
// Admin change of this job's main service before work, payment or invoice.
// Used for phone bookings and anything the studio cannot change on its own.
// The server re-checks everything and prices it. Only this job changes: the
// catalogue and the price sheet are never touched.
import { useEffect, useRef, useState } from "react";
import { httpsCallable } from "firebase/functions";
import { rupeesToPaise } from "@autodeck/core";
import type { Service, ServiceJob } from "@autodeck/core";
import { functions } from "../lib/firebase";
import { formatPaise } from "../lib/format";
import { getServiceCatalogue, calculateServicePrice } from "../lib/catalogue-service";

const rupees = (p: number) => (p / 100).toFixed(2).replace(/\.00$/, "");
const OPEN = ["PENDING_VEHICLE", "STANDBY", "VEHICLE_RECEIVED"];
type In = { jobId: string; serviceId: string; reason: string; expectedUpdatedAt: string; pricePaise?: number };

/** Hidden, not disabled, whenever the server would refuse for a reason visible on the job itself. */
export function serviceChangeLocked(job: ServiceJob): boolean {
  const j = job as ServiceJob & { invoiceId?: string; visitInvoiceId?: string; settlementKind?: string; visitId?: string; cashReconciliationId?: string; offlineSettlement?: unknown; combinedPayment?: unknown };
  return job.paymentStatus !== "unpaid" || !!j.invoiceId || !!j.visitInvoiceId || !!j.settlementKind || !!j.visitId || !!j.cashReconciliationId || !!j.offlineSettlement || !!j.combinedPayment
    || !OPEN.includes(job.status) || Object.keys(job.finalChecks ?? {}).length > 0;
}

export function JobServiceEditor({ job, onClose, onDone }: { job: ServiceJob; onClose: () => void; onDone: (message: string) => void }) {
  const [services, setServices] = useState<Service[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pickedId, setPickedId] = useState("");
  const [catalogPaise, setCatalogPaise] = useState<number | null>(null);
  const [price, setPrice] = useState("");
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const current = useRef("");

  useEffect(() => {
    let alive = true;
    void getServiceCatalogue().then((l) => { if (alive) setServices(l); }).catch(() => { if (alive) setLoadError("Could not load services. Try again."); });
    return () => { alive = false; };
  }, []);

  const choices = (services ?? []).filter((s) => s.id !== job.serviceId && s.active && s.priceOnRequest !== true && s.catalogueEntryKind !== "enquiry" && !s.customerMenu?.bookingMode).sort((a, b) => a.name.localeCompare(b.name));
  const typed = price.trim() === "" ? null : rupeesToPaise(price);
  const badPrice = price.trim() !== "" && typed === null;
  const ok = !!pickedId && choices.some((s) => s.id === pickedId) && !badPrice && why.trim().length >= 3 && !busy;

  function pick(id: string) {
    current.current = id; setPickedId(id); setCatalogPaise(null); setPrice(""); setMsg(null);
    if (!id) return;
    // Prefill from the server's pricing engine for this car; never computed here.
    void calculateServicePrice(id, job.priceBreakdown.vehicleCategory).then((r) => {
      const p = r.breakdown.basePrice + r.breakdown.scopeAdjustment;
      if (current.current === id) { setCatalogPaise(p); setPrice((cur) => (cur.trim() === "" ? rupees(p) : cur)); }
    }).catch(() => undefined);
  }

  async function save() {
    setBusy(true); setMsg(null);
    try {
      const pricePaise = typed !== null && typed !== catalogPaise ? typed : undefined;
      const fn = httpsCallable<In, { jobId: string; serviceId: string; totalAmount: number }>(functions, "changeJobService");
      const r = await fn({ jobId: job.id, serviceId: pickedId, reason: why.trim(), expectedUpdatedAt: job.updatedAt, ...(pricePaise !== undefined ? { pricePaise } : {}) });
      onDone(`Service changed. New total ${formatPaise(r.data.totalAmount)}.`);
    } catch (e) { setMsg(e instanceof Error && e.message ? e.message : "Not saved. Try again."); }
    finally { setBusy(false); }
  }

  return (
    <section className="ax-panel" aria-label="Change service">
      <span className="ax-label">Change service</span>
      <p className="ax-label">Only this job changes. The catalogue and price sheet are not touched. Job total now {formatPaise(job.totalAmount)}.</p>
      {loadError ? <p className="ax-status-msg ax-status-msg--warn" role="alert">{loadError}</p> : null}
      <label style={{ display: "block", marginTop: 8 }}>
        <span className="ax-label">New service</span>
        <select value={pickedId} onChange={(e) => pick(e.target.value)} aria-label="New service" disabled={services === null}>
          <option value="">{services === null && !loadError ? "Loading services…" : "Choose a service"}</option>
          {choices.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </label>
      {pickedId ? (
        <label style={{ display: "block", marginTop: 8 }}>
          <span className="ax-label">New price{catalogPaise !== null ? ` (catalogue ₹${rupees(catalogPaise)} for this car)` : " (leave empty for the catalogue price)"}</span>
          <input inputMode="decimal" value={price} placeholder={catalogPaise !== null ? rupees(catalogPaise) : "Catalogue price"} onChange={(e) => setPrice(e.target.value)} aria-label="New price in rupees" />
          {badPrice ? <span className="ax-status-msg ax-status-msg--warn" role="alert">Enter an amount in rupees.</span> : null}
        </label>
      ) : null}
      <label style={{ display: "block", marginTop: 8 }}>
        <span className="ax-label">Reason (kept in the audit log)</span>
        <input value={why} onChange={(e) => setWhy(e.target.value)} aria-label="Reason for the service change" />
      </label>
      <div style={{ marginTop: 12, display: "flex", gap: 8 }}>
        <button className="ax-button" disabled={!ok} onClick={() => void save()}>{busy ? "Saving…" : "Change service"}</button>
        <button className="ax-button" onClick={onClose}>Cancel</button>
      </div>
      {msg ? <p className="ax-status-msg ax-status-msg--warn" role="alert">{msg}</p> : null}
    </section>
  );
}
