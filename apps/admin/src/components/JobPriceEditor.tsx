'use client';
// Admin edit of this job's line prices (up or down) until a payment or invoice exists.
// The server re-checks everything. The catalogue and Sheet are not changed.
import { useState } from "react";
import { httpsCallable } from "firebase/functions";
import { rupeesToPaise } from "@autodeck/core";
import type { ApprovalRequest, ServiceJob } from "@autodeck/core";
import { functions } from "../lib/firebase";
import { formatPaise } from "../lib/format";

const rupees = (p: number) => (p / 100).toFixed(2).replace(/\.00$/, "");
type In = { jobId: string; reason: string; mainPaise?: number; addOns?: { id: string; pricePaise: number }[]; extras?: { approvalId: string; unitPaise: number }[] };

export function JobPriceEditor({ job, approvals }: { job: ServiceJob; approvals: ApprovalRequest[] }) {
  const j = job as ServiceJob & { invoiceId?: string; visitInvoiceId?: string; settlementKind?: string; offlineSettlement?: { appliedPaise: number; officeReturnDuePaise: number } };
  const partialPaid = job.paymentStatus === "partial" && (j.offlineSettlement?.appliedPaise ?? 0) > 0 && !j.offlineSettlement?.officeReturnDuePaise;
  const locked = (job.paymentStatus !== "unpaid" && !partialPaid) || ["DELIVERED", "CANCELLED"].includes(job.status) || !!j.invoiceId || !!j.visitInvoiceId || !!j.settlementKind || Boolean(job.combinedPayment);
  const [open, setOpen] = useState<string | null>(null);
  const [vals, setVals] = useState<Record<string, string>>({});
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  if (locked) return null;

  const pb = job.priceBreakdown;
  const approved = approvals.filter((a) => a.status === "approved");
  const rows = [
    { key: "main", label: "Main service", current: pb.basePrice + pb.scopeAdjustment },
    ...pb.addOns.map((a) => ({ key: `a:${a.id}`, label: a.name, current: a.price })),
    ...approved.map((a) => ({ key: `x:${a.id}`, label: `${a.serviceName ?? "Added service"}${a.quantity > 1 ? ` (each, x${a.quantity})` : ""}`, current: a.unitPrice })),
  ];
  const parsed = rows.map((r) => {
    const raw = vals[r.key];
    if (raw === undefined || raw.trim() === "") return { ...r, next: null as number | null, bad: false };
    const p = rupeesToPaise(raw);
    return { ...r, next: p, bad: p === null };
  });
  const changed = parsed.filter((r) => r.next !== null && r.next !== r.current);
  const ok = changed.length > 0 && !parsed.some((r) => r.bad) && why.trim().length >= 3;

  async function save() {
    setBusy(true); setMsg(null);
    try {
      const main = changed.find((r) => r.key === "main");
      const addOns = changed.filter((r) => r.key.startsWith("a:")).map((r) => ({ id: r.key.slice(2), pricePaise: r.next as number }));
      const extras = changed.filter((r) => r.key.startsWith("x:")).map((r) => ({ approvalId: r.key.slice(2), unitPaise: r.next as number }));
      const fn = httpsCallable<In, { jobId: string }>(functions, "setJobPrices");
      await fn({ jobId: job.id, reason: why.trim(), ...(main ? { mainPaise: main.next as number } : {}), ...(addOns.length ? { addOns } : {}), ...(extras.length ? { extras } : {}) });
      setOpen(null); setVals({}); setWhy(""); setMsg("Price updated.");
    } catch (e) { setMsg(e instanceof Error && e.message ? e.message : "Not saved. Try again."); }
    finally { setBusy(false); }
  }

  if (open === null) {
    return (
      <section className="of-card of-block">
        {rows.map((r) => (
          <div className="of-kv" key={r.key}>
            <span className="of-label">{r.label}</span>
            <span className="of-acts">
              {formatPaise(r.current)}
              <button type="button" aria-label={`Edit ${r.label} price`} title="Edit price" className="of-link" onClick={() => setOpen(r.key)}>Change</button>
            </span>
          </div>
        ))}
        {msg ? <p className="of-said" role="status">{msg}</p> : null}
      </section>
    );
  }
  return (
    <section className="of-card of-block">
      <span className="of-label">Change the price</span>
      <p className="of-soft">Only for this visit. {partialPaid ? `The customer has already paid ${formatPaise(j.offlineSettlement!.appliedPaise)}. You can only raise the price, and they pay the difference.` : "You can change it until they pay."} Now {formatPaise(job.totalAmount)}.</p>
      {parsed.map((r) => (
        <label className="of-named" key={r.key}>
          <span className="of-label">{r.label} (now {formatPaise(r.current)})</span>
          <input inputMode="decimal" autoFocus={r.key === open} value={vals[r.key] ?? ""} placeholder={rupees(r.current)} onChange={(e) => setVals((v) => ({ ...v, [r.key]: e.target.value }))} aria-label={`${r.label} price in rupees`} />
          {r.bad ? <span className="of-error" role="alert">Enter an amount in rupees.</span> : null}
        </label>
      ))}
      <label className="of-named">
        <span className="of-label">Why?</span>
        <input value={why} onChange={(e) => setWhy(e.target.value)} aria-label="Reason for the price change" />
      </label>
      <div className="of-acts">
        <button className="of-btn" disabled={!ok || busy} onClick={() => void save()}>{busy ? "Saving" : "Save prices"}</button>
        <button className="of-btn" onClick={() => { setOpen(null); setMsg(null); }}>Cancel</button>
      </div>
      {msg ? <p className="of-error" role="alert">{msg}</p> : null}
    </section>
  );
}
