"use client";
// The office lets this car go home before it is paid for. No day limit; the amount waits in Payments, "to collect".
import { useState } from "react";
import { jobDuePaise, mayGoHomeUnpaid, type ServiceJob } from "@autodeck/core";
import { useAdminAuth } from "../lib/auth-context";
import { setPayLater } from "../lib/to-collect";
import { formatPaise } from "../lib/format";

export function PayLaterControl({ job }: { job: ServiceJob }) {
  const { user, claims, loading } = useAdminAuth();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const allowed = !loading && !!user && claims?.role === "admin" && claims.tenantId === job.tenantId;
  const due = jobDuePaise(job);
  if (!allowed || due <= 0 || job.cashReconciliationId || !["VEHICLE_RECEIVED", "IN_PROGRESS", "QUALITY_CHECK", "READY_FOR_DELIVERY"].includes(job.status)) return null;
  async function save(allow: boolean) {
    if (busy) return;
    setBusy(true); setMsg(null);
    try { await setPayLater(job.id, allow, allow ? note : ""); setOpen(false); setNote(""); }
    catch (e) { setMsg(e instanceof Error && e.message ? e.message : "Could not save that. Try again."); }
    finally { setBusy(false); }
  }
  const what = job.visitId ? "Everything still to pay on this visit" : formatPaise(due);
  return (
    <section className="ax-panel">
      <p className="ax-label">Pay later</p>
      {msg ? <p role="alert" className="ax-note">{msg}</p> : null}
      {mayGoHomeUnpaid(job) ? (
        <>
          <p className="ax-note">{`This car can go home before paying. ${what} will wait in Payments until it is paid.`}{job.payLater?.note ? ` Note: ${job.payLater.note}` : ""}</p>
          <button type="button" className="ax-button" disabled={busy} onClick={() => void save(false)}>{busy ? "Saving" : "Ask for payment first"}</button>
        </>
      ) : open ? (
        <form onSubmit={(e) => { e.preventDefault(); void save(true); }}>
          <p className="ax-note">{`The car can go home now. ${what} will wait in Payments, and you get a reminder every morning until it is paid.`}</p>
          <label className="ax-form-row"><span>Note (optional)</span><input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="Will pay on Friday" /></label>
          <div className="ax-panel-actions">
            <button type="submit" className="ax-button ax-button--primary" disabled={busy}>{busy ? "Saving" : "Allow pay later"}</button>
            <button type="button" className="ax-button" disabled={busy} onClick={() => setOpen(false)}>Go back</button>
          </div>
        </form>
      ) : <button type="button" className="ax-button" onClick={() => setOpen(true)}>Customer pays later</button>}
    </section>
  );
}
