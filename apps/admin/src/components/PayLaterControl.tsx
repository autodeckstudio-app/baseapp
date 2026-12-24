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
  if (!open && !msg && !mayGoHomeUnpaid(job)) return <section className="of-card of-strip"><b>Take the car before paying</b><button type="button" className="of-btn of-btn--small" onClick={() => setOpen(true)}>Allow</button></section>;
  return (
    <section className="of-card of-block">
      <p className="of-label">Pay later</p>
      {msg ? <p role="alert" className="of-soft">{msg}</p> : null}
      {mayGoHomeUnpaid(job) ? (
        <>
          <p className="of-soft">{`This car can go home before paying. ${what} will wait in Payments until it is paid.`}{job.payLater?.note ? ` Note: ${job.payLater.note}` : ""}</p>
          <button type="button" className="of-btn" disabled={busy} onClick={() => void save(false)}>{busy ? "Saving" : "Ask for payment first"}</button>
        </>
      ) : open ? (
        <form onSubmit={(e) => { e.preventDefault(); void save(true); }}>
          <p className="of-soft">{`The car can go home now. ${what} will wait in Payments, and you get a reminder every morning until it is paid.`}</p>
          <label className="of-named"><span>Note</span><input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="Will pay on Friday" /></label>
          <div className="of-acts">
            <button type="submit" className="of-btn of-btn--main" disabled={busy}>{busy ? "Saving" : "Allow pay later"}</button>
            <button type="button" className="of-btn" disabled={busy} onClick={() => setOpen(false)}>Go back</button>
          </div>
        </form>
      ) : null}
    </section>
  );
}
