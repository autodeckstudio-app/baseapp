'use client';
// Office cancel for a job at any stage before hand-back (QA D1, D2). Two taps, nothing to type;
// server refuses when money was taken (refund first) and writes the audit entry.
import { useState } from 'react';
import { httpsCallable } from 'firebase/functions';
import type { ServiceJob } from '@autodeck/core';
import { functions } from '../lib/firebase';
import { useAdminAuth } from '../lib/auth-context';

export function JobCancelControl({ job, onDone }: { job: ServiceJob; onDone?: () => void }) {
  const { user, claims, loading } = useAdminAuth();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const allowed = !loading && !!user && claims?.tenantId === job.tenantId && ['admin'].includes(claims.role);
  if (!allowed || job.visitId || job.status === 'DELIVERED' || job.status === 'CANCELLED') return null;
  if (job.bookingId && (job.status === 'PENDING_VEHICLE' || job.status === 'STANDBY')) return null; // booking cancel handles these
  async function send() {
    setBusy(true); setMsg(null);
    try {
      const r = (await httpsCallable(functions, 'cancelStartedJob')({ jobId: job.id, reason: 'Cancelled by the office' })).data as { bayHeld?: boolean };
      setOpen(false);
      setMsg(r.bayHeld ? 'Cancelled. The bay is kept until the car has left.' : 'Cancelled.');
      onDone?.();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'That was not saved. Try again.');
    } finally { setBusy(false); }
  }
  if (!open && !msg) return <section className="of-card of-strip"><b>Cancel this visit</b><button type="button" className="of-btn of-btn--small" onClick={() => setOpen(true)}>Cancel</button></section>;
  return (
    <section className="of-card of-block">
      <p className="of-label">Cancel this visit</p>
      {msg ? <p role="status" className="of-soft">{msg}</p> : null}
      {open ? (
        <>
          <p className="of-soft">Work has started. If they paid, give the money back first.</p>
          <div className="of-reach">
            <button type="button" disabled={busy} onClick={() => setOpen(false)}>Keep it</button>
            <button type="button" data-main disabled={busy} onClick={() => void send()}>{busy ? 'Cancelling' : 'Yes, cancel'}</button>
          </div>
        </>
      ) : null}
    </section>
  );
}
