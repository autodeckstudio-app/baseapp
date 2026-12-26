"use client";

// Money, month: what came in each day, what brought it in, how it was paid and what went out.
// Same server figures as Close the day, so the numbers always agree.
import { OfficeIcon } from "./OfficeIcon";
import { useState, type ReactNode } from "react";
import type { Expense } from "@autodeck/core";
import { VisitReturnTotals } from "../components/VisitReturnTotals";
import { LOCAL_VISIT_MONEY_PREVIEW } from "../lib/backend-features";
import { refundsOwedTotalText } from "../lib/refund-owed-copy";
import type { OfficeReport } from "../lib/office-service";
import { expenseRow, SPENT_ON } from "../lib/office-money";
import { CATEGORY_NAME as SERVICE_KIND_NAME } from "./service-kind-names";
import { weekCompareText, type WeekCompare } from "./week-compare";
import { formatDate, formatPaise } from "../lib/format";
import { Note, Row, Rows, Sec, Way } from "./office-kit";
import { MoneySwitch } from "./MoneyView";

const WEEKDAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export function shiftMonth(m: string, delta: number): string {
  const [y = 0, mo = 1] = m.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1 + delta, 1)).toISOString().slice(0, 7);
}
export const monthLabel = (m: string): string => new Date(`${m}-01T12:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
/** Every day of the month, so quiet days show as gaps, not missing columns. */
export function monthDays(month: string, byDay: Record<string, number>): { day: string; n: number; paise: number }[] {
  const [y = 0, m = 1] = month.split("-").map(Number);
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: count }, (_, i) => { const day = `${month}-${String(i + 1).padStart(2, "0")}`; return { day, n: i + 1, paise: byDay[day] ?? 0 }; });
}

export function ReportsView(p: {
  month: string; /** This month, the last one to offer. */ now: string;
  report: OfficeReport | null; week?: WeekCompare | null; loading: boolean; error: string | null;
  /** This month's entries; null while loading or when they could not load. */
  expenses: Expense[] | null; onExpense: (id: string) => void; onAdd: () => void;
  onMonthChange: (month: string) => void; children?: ReactNode;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const [allOut, setAllOut] = useState(false);
  const r = p.report;
  const days = r ? monthDays(p.month, r.revenueByDay) : [];
  const best = days.reduce((m, d) => Math.max(m, d.paise), 0);
  const on = days.find((d) => d.day === picked);
  const methods = r ? ([["UPI", r.upiPaise], ["Cash", r.cashPaise], ["Online", r.razorpayPaise], ["Bank", r.bankTransferPaise]] as [string, number][]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]) : [];
  const kinds = Object.entries(r?.billedByKindPaise ?? {}).filter(([, v]) => v > 0).sort(([, a], [, b]) => b - a);
  const kindName = (k: string) => (k === "store" ? "Store" : SERVICE_KIND_NAME[k as keyof typeof SERVICE_KIND_NAME] ?? "Other");
  const out = r ? Object.entries(r.expensesByCategory).filter(([, v]) => v > 0).sort(([, a], [, b]) => b - a) : [];
  const owed = r ? refundsOwedTotalText(r.refundsOwedPaise, r.refundsOwedCount, r.refundsOwedTruncated) : null;
  const top = (list: [string, number][]) => list[0]?.[1] || 1;
  const entries = p.expenses ?? [];
  const back = r?.comingBack, most = Math.max(0, ...(back?.weekdays ?? []));
  const busy = back && most ? WEEKDAY[back.weekdays.indexOf(most)] : null;

  return (
    <div className="of-page">
      <h1 className="of-only-read">{`Money in ${monthLabel(p.month)}`}</h1>
      <div className="of-tools-row of-tools-row--ends">
        <MoneySwitch at="month" />
        <div className="of-month" role="group" aria-label="Month">
          <button type="button" className="of-round" aria-label="Month before" onClick={() => { setPicked(null); p.onMonthChange(shiftMonth(p.month, -1)); }}><OfficeIcon name="back" size={18} /></button>
          <b aria-live="polite">{monthLabel(p.month)}</b>
          <button type="button" className="of-round" aria-label="Next month" disabled={p.month >= p.now} onClick={() => { setPicked(null); p.onMonthChange(shiftMonth(p.month, 1)); }}><OfficeIcon name="next" size={18} /></button>
        </div>
      </div>
      {p.error ? <Note title="The month could not load">{p.error}</Note> : p.loading || !r ? <p role="status" className="of-soft">Loading</p> : (
        <div className="of-cols of-cols--flat">
          <div className="of-stack">
            <section className="of-card of-taken" aria-label="Money taken">
              <strong>{formatPaise(on ? on.paise : r.totalRevenuePaise)}</strong>
              <small>{on ? formatDate(on.day) : p.week ? `taken. Last 7 days ${formatPaise(p.week.thisWeek)}, ${weekCompareText(p.week).toLowerCase()}` : `taken, ${r.paymentCount} ${r.paymentCount === 1 ? "payment" : "payments"}`}</small>
              {best ? (
                <>
                  <div className="of-days" role="group" aria-label="Money taken each day">{days.map((d) => <button key={d.day} type="button" aria-label={`${formatDate(d.day)}, ${formatPaise(d.paise)}`} aria-pressed={d.day === picked} onClick={() => setPicked(d.day === picked ? null : d.day)}><i style={{ transform: `scaleY(${d.paise ? Math.max(0.03, d.paise / best) : 0})` }} /></button>)}</div>
                  <div className="of-axis" aria-hidden="true"><span>1</span><span>{Math.round(days.length / 2)}</span><span>{days.length}</span></div>
                </>
              ) : null}
            </section>
            <div className="of-facts-row">
              <div className="of-card"><b>{r.jobsCompleted}</b><small>{`${r.jobsCompleted === 1 ? "car" : "cars"} given back`}</small></div>
              <div className="of-card"><b>{r.jobsCompleted ? formatPaise(Math.round(r.totalRevenuePaise / r.jobsCompleted / 100) * 100) : "-"}</b><small>a car, on average</small></div>
              <div className="of-card"><b>{formatPaise(r.netPaise)}</b><small>{r.refundsPaidPaise ? "left after refunds and spending" : "left after spending"}</small></div>
            </div>
            {LOCAL_VISIT_MONEY_PREVIEW ? <VisitReturnTotals value={r.serviceReturns} /> : null}
            {owed ? <p className="of-soft" data-testid="refunds-owed-total">{owed}</p> : null}
            <Sec title="What went out" end={<button type="button" className="of-link" onClick={p.onAdd}>Add</button>}>
              {entries.length ? <><Rows>{entries.slice(0, allOut ? entries.length : 8).map((e) => { const x = expenseRow(e); return <Row key={e.id} onPress={() => p.onExpense(e.id)} title={x.title} sub={x.sub} end={x.end} tone="plain" />; })}</Rows>{!allOut && entries.length > 8 ? <button type="button" className="of-more" onClick={() => setAllOut(true)}>{`Show all ${entries.length}`}</button> : null}</>
                : <Note title={p.expenses ? "Nothing spent yet" : r.expensesPaise ? "The entries could not load" : "Nothing spent yet"} />}
            </Sec>
          </div>
          <div className="of-stack">
            {back ? <Sec title="Who came back"><div className="of-card of-ways">{back.within.map((w) => <Way key={w.days} name={`Within ${w.days} days${w.open ? ", still counting" : ""}`} end={`${w.people} of ${back.people}`} part={back.people ? w.people / back.people : 0} />)}
              <p className="of-soft">{`Joined the Club: ${back.clubJoined}. Club washes: ${back.clubWashes}.${busy ? ` Busiest day: ${busy}.` : ""}`}</p></div></Sec> : null}
            {r.billedByKindPaise ? <Sec title="What brought it in">{kinds.length ? <div className="of-card of-ways">{kinds.map(([k, v]) => <Way key={k} name={kindName(k)} end={formatPaise(v)} part={v / top(kinds)} />)}<p className="of-soft">From bills dated this month, so it can differ from money taken.</p></div> : <Note title="No bills this month" />}</Sec> : null}
            {methods.length ? <Sec title="How it was paid"><div className="of-card of-ways">{methods.map(([k, v]) => <Way key={k} name={k} end={formatPaise(v)} part={v / top(methods)} />)}{r.refundsPaidPaise ? <Way name="Given back" end={`- ${formatPaise(r.refundsPaidPaise)}`} part={r.refundsPaidPaise / top(methods)} /> : null}</div></Sec> : null}
            {out.length ? <Sec title="Spent on"><div className="of-card of-ways">{out.map(([k, v]) => <Way key={k} name={SPENT_ON[k as keyof typeof SPENT_ON] ?? "Other"} end={formatPaise(v)} part={v / top(out)} />)}</div></Sec> : null}
            {p.children}
          </div>
        </div>
      )}
    </div>
  );
}
