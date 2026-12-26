"use client";

import { useEffect, useRef, useState } from "react";
import { needsSecondApproval, removalProblem, type Booking, type ServiceJob } from "@autodeck/core";
import { approveServiceRefund, removeBookingService, type RemovalSummary } from "../lib/bookings-service";
import { formatPaise } from "../lib/format";

/** Several services on one booking: one can come off and the rest goes on. Refunds the customer is waiting for come first. */
export function RemoveServicePanel({ booking, job }: { booking: Booking; job: ServiceJob | null }) {
  const [open, setOpen] = useState(false);
  const [money, setMoney] = useState<{ waive: RemovalSummary; charge: RemovalSummary } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [warn, setWarn] = useState<string | null>(null);
  const lock = useRef(false), scope = `${booking.id}:${booking.updatedAt ?? ""}`, now = useRef(scope);
  now.current = scope;
  useEffect(() => { setOpen(false); setMoney(null); setWarn(null); }, [scope]);
  useEffect(() => { setMsg(null); }, [booking.id]);

  async function run(fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setWarn(null); setMsg(null);
    try { await fn(); } catch (e) { setWarn(e instanceof Error ? e.message : "That did not work."); } finally { lock.current = false; setBusy(false); }
  }
  const look = (serviceId: string) => run(async () => {
    const asked = now.current, ask = (feeAction: "waive" | "charge") => removeBookingService({ bookingId: booking.id, serviceId, feeAction, preview: true });
    const [waive, charge] = await Promise.all([ask("waive"), ask("charge")]);
    if (now.current === asked) setMoney({ waive, charge });
  });
  const take = (feeAction: "waive" | "charge", m: RemovalSummary) => run(async () => {
    const r = await removeBookingService({ bookingId: booking.id, serviceId: m.serviceId, feeAction, expected: { feePaise: m.feePaise, refundPaise: m.refundPaise, totalPaise: m.totalPaise } });
    setOpen(false); setMoney(null);
    setMsg(`${m.name} is off. The customer is told.${r.refundWaiting ? " The refund still needs your yes." : ""}`);
  });
  const send = (id: string) => run(async () => { await approveServiceRefund(booking.id, id); setMsg(`Refund approved.${needsSecondApproval(booking.serviceRemovals?.find((r) => r.id === id)?.refundPaise ?? 0, "admin") ? " It is a large one, so it needs one more yes in Refunds." : ""}`); });

  const waiting = (booking.serviceRemovals ?? []).filter((r) => r.status === "awaiting_admin"), sent = (booking.serviceRemovals ?? []).filter((r) => r.status === "approved");
  const can = !!job && !removalProblem(booking, { by: "admin", jobStatus: job.status, joined: Boolean(job.visitId), nowMs: Date.now() });
  const said = <>{msg ? <p className="of-said" role="status">{msg}</p> : null}{warn ? <p className="of-error" role="alert">{warn}</p> : null}</>;
  if (!can && !waiting.length && !sent.length) return msg || warn ? <section className="of-card of-strip">{said}</section> : null;
  const charged = money && money.charge.feePaise > 0;
  return (
    <>
      {waiting.map((r) => (
        <section key={r.id} className="of-card of-strip" data-testid="service-refund">
          <span><b>{`Refund ${formatPaise(r.refundPaise)}`}</b><br /><span className="of-soft">{`${r.serviceId.startsWith("price:") ? r.name : `${r.name} taken off`}${r.feePaise > 0 ? `, ${formatPaise(r.feePaise)} charged` : ""}`}</span></span>
          <button type="button" className="of-btn of-btn--main of-btn--small" disabled={busy} onClick={() => void send(r.id)}>Approve</button>
        </section>
      ))}
      {sent.map((r) => (
        <section key={r.id} className="of-card of-strip">
          <span><b>{`Refund ${formatPaise(r.refundPaise)}`}</b><br /><span className="of-soft">{`${r.name}, on its way`}</span></span>
          <button type="button" className="of-text" disabled={busy} onClick={() => void send(r.id)}>Send again</button>
        </section>
      ))}
      {!can ? said : !open ? (
        <section className="of-card of-strip"><b>{msg ?? "Take one service off"}</b><button type="button" className="of-btn of-btn--small" onClick={() => { setMsg(null); setOpen(true); }}>Choose</button>{warn ? <p className="of-error" role="alert">{warn}</p> : null}</section>
      ) : (
        <section className="of-card of-block" aria-label="Take one service off">
          <p className="of-label">{money ? `Take ${money.waive.name} off` : "Take one service off"}</p>
          {money ? (
            <>
              <p className="of-soft">{`The visit then costs ${formatPaise(money.waive.totalPaise)}.${charged ? " Who is taking it off?" : ""}`}</p>
              <div className="of-choices">
                <button type="button" disabled={busy} onClick={() => void take("waive", money.waive)}><b>{charged ? "We are" : "Take it off"}</b>{money.waive.refundPaise > 0 ? <span>{`Refund ${formatPaise(money.waive.refundPaise)}`}</span> : null}</button>
                {charged ? <button type="button" disabled={busy} onClick={() => void take("charge", money.charge)}><b>The customer is</b><span>{`Charge ${formatPaise(money.charge.feePaise)}, refund ${formatPaise(money.charge.refundPaise)}`}</span></button> : null}
              </div>
            </>
          ) : (
            <div className="of-choices">{(booking.lines ?? []).map((l) => <button key={l.serviceId} type="button" disabled={busy} onClick={() => void look(l.serviceId)}><b>{l.name}</b></button>)}</div>
          )}
          {said}
          <button type="button" className="of-text" disabled={busy} onClick={() => { setOpen(false); setMoney(null); setWarn(null); }}>Keep them all</button>
        </section>
      )}
    </>
  );
}
