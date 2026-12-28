"use client";

// Close the day: count the cash drawer against what the app expects. UPI, online and bank money is recorded by the
// app, so only cash is counted by hand. The numbers come from the server; closing again recomputes and is logged.
import { useCallback, useEffect, useRef, useState } from "react";
import type { DailyClose } from "@autodeck/core";
import { getDailyClose, performDailyClose, type DayAggregates } from "../lib/office-service";
import { refundsOwedTotalText } from "../lib/refund-owed-copy";
import type { HeldForOrders } from "../lib/office-money";
import { formatDateTime, formatDayLong, formatPaise } from "../lib/format";
import { HeldRow } from "./MoneyView";
import { Note, Row, Rows } from "./office-kit";
import { SidePanel } from "./SidePanel";
import { Said, useSaving } from "./use-saving";

/** "Matches", "₹100 more" or "₹100 short", for the counted cash against what the app expects. */
export function cashDifference(variancePaise: number): { text: string; ok: boolean } {
  if (variancePaise === 0) return { text: "Matches", ok: true };
  return { text: `${formatPaise(Math.abs(variancePaise))} ${variancePaise > 0 ? "more" : "short"}`, ok: false };
}

type Day = { date: string; close: DailyClose | null; live: DayAggregates };
export function CloseDayPanel({ open, studioId, today, duePaise, held, onClose, onDue }: { open: boolean; studioId: string; today: string; /** Still to collect; null when not known. */ duePaise: number | null; held?: HeldForOrders | null; onClose: () => void; onDue: () => void }) {
  const [date, setDate] = useState(today);
  const [day, setDay] = useState<Day | "failed" | null>(null);
  const [counted, setCounted] = useState("");
  const [why, setWhy] = useState("");
  const { busy, said, run } = useSaving();
  const turn = useRef(0);
  const read = useCallback(async () => {
    const mine = ++turn.current;
    try { const r = await getDailyClose(studioId, date); if (mine === turn.current) setDay({ date, ...r }); }
    catch { if (mine === turn.current) setDay("failed"); }
  }, [studioId, date]);
  useEffect(() => { if (!open) return undefined; setDay(null); void read(); return () => { turn.current++; }; }, [open, read]);

  const at = day && day !== "failed" && day.date === date ? day : null;
  const live = at?.live;
  const paise = Math.round(Number(counted) * 100);
  const isCounted = counted.trim() !== "" && Number.isSafeInteger(paise) && paise >= 0;
  // Always against what the app expects now: closing again recomputes on the server the same way.
  const diff = isCounted && live ? cashDifference(paise - live.expectedCashPaise) : null;
  const ready = !busy && !!live && !!diff && (diff.ok || why.trim().length > 0);
  const owed = live ? refundsOwedTotalText(live.refundsOwedPaise, live.refundsOwedCount, live.refundsOwedTruncated) : null;
  const line = (name: string, amount: number | undefined, minus = false) => (amount ? <div><span>{name}</span><span>{`${minus ? "- " : ""}${formatPaise(amount)}`}</span></div> : null);
  return (
    <SidePanel open={open} title={at?.close ? "Day closed" : "Close the day"} sub={formatDayLong(date)} onClose={onClose}>
      <input className="of-field" type="date" aria-label="Which day" max={today} disabled={busy} value={date} onChange={(e) => { if (e.target.value) { setDate(e.target.value); setCounted(""); setWhy(""); } }} />
      {day === "failed" ? <Note title="The day could not load">Close this and open it again.</Note> : !live ? <p role="status" className="of-soft">Loading</p> : (
        <>
          {at?.close ? <Note title={`Counted ${formatPaise(at.close.countedCashPaise)}. ${cashDifference(at.close.variancePaise).text}.`}>{`${formatDateTime(at.close.closedAt)}${at.close.closeCount > 1 ? `, closed ${at.close.closeCount} times` : ""}${at.close.notes ? `. ${at.close.notes}` : ""}`}</Note> : null}
          <div className="of-card of-sum">
            <div><span>Cash taken</span><span>{formatPaise(live.cashPaise)}</span></div>
            {line("Cash spent", live.cashExpensesPaise, true)}{line("Cash given back", live.cashRefundsPaidPaise, true)}
            <div className="of-sum-all"><span>Should be in the drawer</span><b>{formatPaise(live.expectedCashPaise)}</b></div>
          </div>
          <form className="of-write" onSubmit={(e) => { e.preventDefault(); if (!ready) return; void run(async () => { const r = await performDailyClose({ studioId, date, countedCashPaise: paise, ...(why.trim() ? { notes: why.trim() } : {}), ...(at?.close ? { reclose: true } : {}) }); await read(); return r; }, (r) => `Day closed. ${cashDifference(r.variancePaise).text}.`).then((ok) => { if (ok) { setCounted(""); setWhy(""); } }); }}>
            <input className="of-field" inputMode="decimal" aria-label="Counted cash in rupees" placeholder="Count the drawer, ₹" disabled={busy} value={counted} onChange={(e) => setCounted(e.target.value.replace(/[^\d.]/g, ""))} />
            {diff ? <p role="status" className={diff.ok ? "of-ok" : "of-error"}>{diff.text}</p> : null}
            {diff && !diff.ok ? <input className="of-field" aria-label="Why the cash is different" placeholder="Why it is different" maxLength={300} disabled={busy} value={why} onChange={(e) => setWhy(e.target.value)} /> : null}
            <Said said={said} />
            <button type="submit" className="of-go" disabled={!ready}>{busy ? "Saving" : at?.close ? "Close again" : "Close the day"}</button>
          </form>
          <div className="of-card of-sum">
            {line("UPI", live.upiPaise)}{line("Online", live.razorpayPaise)}{line("Bank", live.bankTransferPaise)}
            <div className="of-sum-all"><span>{`Taken in all, ${live.paymentCount} ${live.paymentCount === 1 ? "payment" : "payments"}`}</span><b>{formatPaise(live.totalRevenuePaise)}</b></div>
            {line("Given back", live.refundsPaidPaise, true)}{line("Spent", live.expensesPaise, true)}
          </div>
          {duePaise ? <Rows><Row onPress={onDue} title="Still to collect" end={formatPaise(duePaise)} tone="late" /></Rows> : null}
          <HeldRow held={held} />
          {owed ? <p className="of-soft" data-testid="refunds-owed-total">{owed}</p> : null}
          <p className="of-soft">Money added later counts only if you close again.</p>
        </>
      )}
    </SidePanel>
  );
}
