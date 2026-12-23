"use client";

// Daily Close: end-of-day cash reconciliation. Expected figures come from the
// server (completed payments minus cash expenses); the Office counts the
// drawer and closes the day. Re-closing recomputes and is audited.
// Only cash is counted by hand: UPI, online and bank payments are recorded by the app.
import { refundsOwedTotalText } from "../lib/refund-owed-copy";
import { useState } from "react";
import type { DailyClose } from "@autodeck/core";
import type { DayAggregates } from "../lib/office-service";
import { PageHead } from "./Office";
import { formatPaise, formatDateTime, formatDayLong } from "../lib/format";

/** "Matches", "₹100 more" or "₹100 short", for the counted cash against what the app expects. */
export function cashDifference(variancePaise: number): { text: string; ok: boolean } {
  if (variancePaise === 0) return { text: "Matches", ok: true };
  return { text: `${formatPaise(Math.abs(variancePaise))} ${variancePaise > 0 ? "more" : "short"}`, ok: false };
}

/** How the expected drawer cash was worked out, only when something was taken off. */
export function cashWorking(live: Pick<DayAggregates, "cashPaise" | "cashExpensesPaise" | "cashRefundsPaidPaise">): string {
  const less = [
    live.cashExpensesPaise > 0 ? `${formatPaise(live.cashExpensesPaise)} spent` : null,
    live.cashRefundsPaidPaise ? `${formatPaise(live.cashRefundsPaidPaise)} refunded` : null,
  ].filter(Boolean);
  return less.length ? ` (cash taken ${formatPaise(live.cashPaise)}, less ${less.join(" and ")})` : "";
}

export function DailyCloseView(p: {
  date: string;
  today?: string;
  close: DailyClose | null;
  live: DayAggregates | null;
  loading: boolean;
  busy: boolean;
  error: string | null;
  message: string | null;
  onDateChange: (date: string) => void;
  onClose: (countedCashPaise: number, notes: string, reclose: boolean) => void;
}) {
  const [counted, setCounted] = useState("");
  const [notes, setNotes] = useState("");
  const countedRupees = Number(counted);
  const countedOk = Number.isFinite(countedRupees) && countedRupees >= 0 && counted !== "";
  const expected = p.close?.expectedCashPaise ?? p.live?.expectedCashPaise ?? 0;
  const variance = countedOk ? Math.round(countedRupees * 100) - expected : null;
  const diff = variance === null ? null : cashDifference(variance);
  // A drawer that does not match needs a word on why before the day closes.
  const needsNote = variance !== null && variance !== 0;
  const canClose = !p.busy && countedOk && !!p.live && (!needsNote || notes.trim().length > 0);
  const isToday = !p.today || p.date === p.today;

  if (p.loading) return <div className="ax-panel" role="status">Loading daily close...</div>;
  const live = p.live;
  const digital: [string, number][] = live ? [["UPI", live.upiPaise], ["Online", live.razorpayPaise], ["Bank transfer", live.bankTransferPaise]] : [];
  const refunds = live ? refundsOwedTotalText(live.refundsOwedPaise, live.refundsOwedCount, live.refundsOwedTruncated) : null;
  return (
    <div className="ax-page ax-close">
      <div className="ax-close-head">
        <PageHead eyebrow={formatDayLong(p.date)} title={p.close ? "Day closed" : "Close the day"} />
        <label className="ax-close-past">
          <span>{isToday ? "Past days" : "Day"}</span>
          <input type="date" value={p.date} max={p.today} onChange={(e) => e.target.value && p.onDateChange(e.target.value)} aria-label="Pick a day" />
        </label>
      </div>
      {refunds ? <p className="ax-status-msg" data-testid="refunds-owed-total">{refunds}</p> : null}
      {p.error && <p className="ax-status-msg ax-status-msg--warn" role="alert">{p.error}</p>}
      {p.message && <p className="ax-status-msg">{p.message}</p>}

      <div className="ax-detail">
        <div className="ax-detail-main">
          <section className="ax-panel">
            <h2 className="ax-close-h">Count the money</h2>
            <div className="ax-close-row ax-close-row--cash">
              <div className="ax-close-what">
                <span className="ax-close-name">Cash in drawer</span>
                <span className="ax-sub">App says {formatPaise(expected)}{live ? cashWorking(live) : ""}</span>
              </div>
              <input className="ax-close-count" value={counted} onChange={(e) => setCounted(e.target.value.replace(/[^\d.]/g, ""))} placeholder="Counted ₹" inputMode="decimal" aria-label="Counted cash in rupees" disabled={p.busy} />
              {diff ? <span className={`ax-close-tag ${diff.ok ? "is-ok" : "is-off"}`} role="status">{diff.text}</span> : <span className="ax-close-tag is-wait">Count it</span>}
            </div>
            {digital.map(([name, paise]) => (
              <div key={name} className="ax-close-row">
                <div className="ax-close-what"><span className="ax-close-name">{name}</span><span className="ax-sub">Recorded by the app</span></div>
                <span className="ax-close-amt">{formatPaise(paise)}</span>
              </div>
            ))}
          </section>

          {p.close && (
            <section className="ax-panel">
              <span className="ax-label">Closed · {formatDateTime(p.close.closedAt)}{p.close.closeCount > 1 ? ` · closed ${p.close.closeCount} times` : ""}</span>
              <p className="ax-note">
                Counted {formatPaise(p.close.countedCashPaise)} against {formatPaise(p.close.expectedCashPaise)}:{" "}
                <strong className={p.close.variancePaise === 0 ? "ax-success" : "ax-danger"}>{cashDifference(p.close.variancePaise).text}</strong>.
                {p.close.notes ? ` Note: ${p.close.notes}` : ""}
              </p>
            </section>
          )}
        </div>

        <div className="ax-detail-side">
          <section className="ax-panel">
            <h2 className="ax-close-h">{isToday ? "Today" : "That day"}</h2>
            <dl className="ax-close-sum">
              <div><dt>Payments</dt><dd>{live?.paymentCount ?? 0}</dd></div>
              <div><dt>Taken</dt><dd>{formatPaise(live?.totalRevenuePaise ?? 0)}</dd></div>
              {live?.refundsPaidPaise ? <div><dt>Refunded</dt><dd>{formatPaise(live.refundsPaidPaise)}</dd></div> : null}
              <div><dt>Expenses</dt><dd>{formatPaise(live?.expensesPaise ?? 0)}</dd></div>
            </dl>
            {needsNote ? (
              <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Why the cash is different" aria-label="Note" disabled={p.busy} className="ax-close-note" />
            ) : null}
            <button
              type="button"
              className="ax-close-btn"
              disabled={!canClose}
              onClick={() => { p.onClose(Math.round(countedRupees * 100), notes.trim(), p.close !== null); setCounted(""); setNotes(""); }}
            >
              {p.close ? "Close again" : needsNote ? "Close with a note" : "Close the day"}
            </button>
            <p className="ax-note">Closing saves the day's numbers. Payments or expenses added later show only if you close again.</p>
          </section>
        </div>
      </div>
    </div>
  );
}
