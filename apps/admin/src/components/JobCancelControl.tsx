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
  const allowed = !loading && !!user && claims?.tenantId === job.tenantId && ['admin', 'superadmin'].includes(claims.role);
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
  return (
    <section className="ax-panel">
      <p className="ax-label">Cancel job</p>
      {msg ? <p role="status" className="ax-note">{msg}</p> : null}
      {open ? (
        <form onSubmit={(e) => { e.preventDefault(); if (reason.trim().length >= 3) void send(); }}>
          <label className="ax-form-row"><span>Why is it being cancelled?</span><input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} /></label>
          <p className="ax-note">If money was taken, refund it from Payments first. An unpaid bill on this job is voided.</p>
          <div className="ax-panel-actions">
            <button type="submit" className="ax-button ax-button--danger" disabled={busy || reason.trim().length < 3}>{busy ? 'Cancelling' : 'Cancel job'}</button>
            <button type="button" className="ax-button" disabled={busy} onClick={() => setOpen(false)}>Keep job</button>
          </div>
        </form>
      ) : <button type="button" className="ax-button" onClick={() => setOpen(true)}>Cancel this job</button>}
    </section>
  );
}
