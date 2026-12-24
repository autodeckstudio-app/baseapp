'use client';
// Office cancel for a job at any stage before hand-back (QA D1, D2). Reason required, confirm step,
// server refuses when money was taken (refund first) and writes the audit entry.
import { useState } from 'react';
import { httpsCallable } from 'firebase/functions';
import type { ServiceJob } from '@autodeck/core';
import { functions } from '../lib/firebase';
import { useAdminAuth } from '../lib/auth-context';

export function JobCancelControl({ job, onDone }: { job: ServiceJob; onDone?: () => void }) {
  const { user, claims, loading } = useAdminAuth();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const allowed = !loading && !!user && claims?.tenantId === job.tenantId && ['admin'].includes(claims.role);
  if (!allowed || job.visitId || job.status === 'DELIVERED' || job.status === 'CANCELLED') return null;
  if (job.bookingId && (job.status === 'PENDING_VEHICLE' || job.status === 'STANDBY')) return null; // booking cancel handles these
  async function send() {
    setBusy(true); setMsg(null);
    try {
      const r = (await httpsCallable(functions, 'cancelStartedJob')({ jobId: job.id, reason: reason.trim() })).data as { bayHeld?: boolean };
      setOpen(false); setReason('');
      setMsg(r.bayHeld ? 'Job cancelled. The bay stays held until you confirm the car has left.' : 'Job cancelled.');
      onDone?.();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Could not cancel this job.');
    } finally { setBusy(false); }
  }
  if (!open && !msg) return <section className="of-card of-strip"><b>Cancel this visit</b><button type="button" className="of-btn of-btn--small" onClick={() => setOpen(true)}>Cancel</button></section>;
  return (
    <section className="of-card of-block">
      <p className="of-label">Cancel this visit</p>
      {msg ? <p role="status" className="of-soft">{msg}</p> : null}
      {open ? (
        <form onSubmit={(e) => { e.preventDefault(); if (reason.trim().length >= 3) void send(); }}>
          <label className="of-named"><span>Why is it being cancelled?</span><input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} /></label>
          <p className="of-soft">If they paid, give the money back first.</p>
          <div className="of-acts">
            <button type="submit" className="of-btn" disabled={busy || reason.trim().length < 3}>{busy ? 'Cancelling' : 'Cancel the visit'}</button>
            <button type="button" className="of-btn" disabled={busy} onClick={() => setOpen(false)}>Keep it</button>
          </div>
        </form>
      ) : null}
    </section>
  );
}
