'use client';
import { useEffect, useState } from 'react';
import { httpsCallable } from 'firebase/functions';
import { finalChecksForServices, type FinalCheck, type Service, type ServiceJob } from '@autodeck/core';
import { functions } from '../lib/firebase';
import { useAdminAuth } from '../lib/auth-context';
import { getService } from '../lib/bookings-service';

function when(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

/** The same checks as the studio app, from the same catalogue. Admin sees who ticked and when, and can tick too. */
export function JobFinalChecks({ job }: { job: ServiceJob }) {
  const { user, claims } = useAdminAuth();
  const [services, setServices] = useState<Service[]>([]);
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);
  const key = [job.serviceId, ...(job.lines ?? []).map((l) => l.serviceId)].join('|');
  useEffect(() => {
    let alive = true;
    setServices([]);
    const ids = [...new Set(key.split('|').filter(Boolean))];
    void Promise.all(ids.map((id) => getService(id))).then((list) => { if (alive) setServices(list.filter((s): s is Service => !!s)); }).catch(() => { if (alive) setServices([]); });
    return () => { alive = false; };
  }, [key]);
  const checks: FinalCheck[] = services.length ? finalChecksForServices(services) : [];
  if (!user || !claims || claims.tenantId !== job.tenantId) return null;
  if (!['IN_PROGRESS', 'QUALITY_CHECK', 'READY_FOR_DELIVERY', 'DELIVERED'].includes(job.status) || checks.length === 0) return null;
  const ticks = job.finalChecks ?? {};
  const on = (id: string) => (id in pending ? pending[id]! : Boolean(ticks[id]));
  const done = checks.filter((c) => on(c.id)).length;
  const canTick = job.status !== 'DELIVERED' && ['admin', 'superadmin'].includes(claims.role);
  async function toggle(id: string) {
    const next = !on(id);
    setError(null);
    setPending((p) => ({ ...p, [id]: next }));
    try {
      await httpsCallable(functions, 'saveJobFinalChecks')({ jobId: job.id, tick: next ? [id] : [], untick: next ? [] : [id] });
    } catch {
      setError('Could not save that check. Try again.');
    } finally {
      setPending((p) => { const { [id]: _drop, ...rest } = p; return rest; });
    }
  }
  return (
    <section className="ax-panel" aria-label="Final checks">
      <p className="ax-label">Final checks</p>
      <p className="ax-note">{done} of {checks.length} done. The customer sees these ticks as they happen.</p>
      <ul style={{ listStyle: 'none', margin: '12px 0 0', padding: 0, display: 'grid', gap: 10 }}>
        {checks.map((c) => {
          const t = ticks[c.id];
          return (
            <li key={c.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
              <input type="checkbox" checked={on(c.id)} disabled={!canTick} onChange={() => void toggle(c.id)} aria-label={c.label} style={{ width: 20, height: 20, marginTop: 2, accentColor: '#e8742a' }} />
              <span>
                <span>{c.label}</span>
                {on(c.id) && t ? <span className="ax-note" style={{ display: 'block' }}>{t.byName}, {when(t.at)}</span> : null}
              </span>
            </li>
          );
        })}
      </ul>
      {error ? <p role="alert" className="ax-note">{error}</p> : null}
    </section>
  );
}
