"use client";

// Reports: the monthly Office view - revenue by method and day, expenses by
// category, job throughput. Same server-side sources as Daily Close, so the
// numbers always agree.
import{VisitReturnTotals}from"../components/VisitReturnTotals";
import{LOCAL_VISIT_MONEY_PREVIEW}from"../lib/backend-features";
import { refundsOwedTotalText } from "../lib/refund-owed-copy";
import type { OfficeReport } from "../lib/office-service";
import { PageHead } from "./Office";
import { CATEGORY_NAME as SERVICE_KIND_NAME } from "./service-kind-names";
import { weekCompareText, type WeekCompare } from "./week-compare";
import { formatDate, formatPaise } from "../lib/format";

const CATEGORY_NAME: Record<string, string> = {
  SUPPLIES: "Supplies",
  EQUIPMENT: "Equipment",
  RENT: "Rent",
  UTILITIES: "Utilities",
  SALARY_ADVANCE: "Salary advance",
  MAINTENANCE: "Maintenance",
  MARKETING: "Marketing",
  OTHER: "Other",
};

function shiftMonth(m: string, delta: number): string {
  const [y, mo] = m.split("-").map(Number);
  const d = new Date(y!, (mo! - 1) + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
function monthLabel(m: string): string {
  const [y, mo] = m.split("-").map(Number);
  return new Date(y!, mo! - 1, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
}
function Bar({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.max(2, Math.round((value / max) * 100)) : 0;
  return <span className="ax-bar" aria-hidden="true"><span style={{ width: `${value > 0 ? pct : 0}%` }} /></span>;
}
const Chevron = ({ back }: { back?: boolean }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d={back ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} /></svg>
);
/** "₹3.62 lakh", "₹42k" or "₹850": short money for chart labels and tiles. */
export function shortRupees(paise: number): string {
  const r = Math.round(paise / 100);
  if (r >= 100000) return `₹${(r / 100000).toFixed(2).replace(/\.?0+$/, "")} lakh`;
  if (r >= 1000) return `₹${Math.round(r / 1000)}k`;
  return `₹${r.toLocaleString("en-IN")}`;
}
/** Every day of the month, so quiet days show as gaps, not missing columns. */
export function monthDays(month: string, byDay: Record<string, number>): { day: string; n: number; paise: number }[] {
  const [y, m] = month.split("-").map(Number);
  const count = new Date(Date.UTC(y!, m!, 0)).getUTCDate();
  return Array.from({ length: count }, (_, i) => { const day = `${month}-${String(i + 1).padStart(2, "0")}`; return { day, n: i + 1, paise: byDay[day] ?? 0 }; });
}

export function ReportsView(p: {
  month: string;
  report: OfficeReport | null;
  week?: WeekCompare | null;
  loading: boolean;
  error: string | null;
  onMonthChange: (month: string) => void;
}) {
  const r = p.report;
  const days = r ? monthDays(p.month, r.revenueByDay) : [];
  const categories = r ? Object.entries(r.expensesByCategory).sort(([, a], [, b]) => b - a) : [];
  const maxDay = days.reduce((m, d) => Math.max(m, d.paise), 0);
  const methods = r ? ([["Cash", r.cashPaise], ["UPI", r.upiPaise], ["Online", r.razorpayPaise], ["Bank transfer", r.bankTransferPaise]] as [string, number][]).sort((a, b) => b[1] - a[1]) : [];
  const kinds = Object.entries(r?.billedByKindPaise ?? {}).filter(([, v]) => v > 0).sort(([, a], [, b]) => b - a);
  const kindName = (k: string) => (k === "store" ? "Store" : SERVICE_KIND_NAME[k as keyof typeof SERVICE_KIND_NAME] ?? "Other");
  const maxCat = categories.reduce((m, d) => Math.max(m, d[1]), 0);
  const pct = (v: number) => (r && r.totalRevenuePaise > 0 ? `${Math.round((v / r.totalRevenuePaise) * 100)}%` : "0%");
  const perCar = r && r.jobsCompleted > 0 ? Math.round(r.totalRevenuePaise / r.jobsCompleted) : null;
  const gross = LOCAL_VISIT_MONEY_PREVIEW ? "Gross receipts" : "Taken";

  return (
    <div className="ax-page ax-rep">
      <div className="ax-rep-head">
        <PageHead eyebrow={`Money · ${monthLabel(p.month)}`} title="Reports" />
        <div className="rp-month" role="group" aria-label="Month">
          <button type="button" className="ax-button" aria-label="Previous month" onClick={() => p.onMonthChange(shiftMonth(p.month, -1))}><Chevron back /></button>
          <span className="rp-month-label" aria-live="polite">{monthLabel(p.month)}</span>
          <button type="button" className="ax-button" aria-label="Next month" onClick={() => p.onMonthChange(shiftMonth(p.month, 1))}><Chevron /></button>
        </div>
      </div>
      {r && refundsOwedTotalText(r.refundsOwedPaise, r.refundsOwedCount, r.refundsOwedTruncated) ? <p className="ax-status-msg" data-testid="refunds-owed-total">{refundsOwedTotalText(r.refundsOwedPaise, r.refundsOwedCount, r.refundsOwedTruncated)}</p> : null}
      {r&&LOCAL_VISIT_MONEY_PREVIEW?<VisitReturnTotals value={r.serviceReturns}/>:null}
      {p.error && <p className="ax-status-msg ax-status-msg--warn" role="alert">{p.error}</p>}

      {p.loading ? (
        [0, 1, 2].map((i) => <div key={i} className="ax-skel ax-skel--row" />)
      ) : !r ? null : (
        <>
          <div className="ax-rep-tiles">
            <div className="ax-rep-tile"><span className="ax-rep-k">{gross}</span><span className="ax-rep-v">{formatPaise(r.totalRevenuePaise)}</span><span className="ax-rep-s">{r.paymentCount} payments{r.refundsPaidPaise ? `, ${formatPaise(r.refundsPaidPaise)} refunded` : ""}</span></div>
            <div className="ax-rep-tile"><span className="ax-rep-k">Cars handed over</span><span className="ax-rep-v">{r.jobsCompleted}</span><span className="ax-rep-s">{r.jobsCreated} came in{r.jobsCancelled ? `, ${r.jobsCancelled} cancelled` : ""}</span></div>
            <div className="ax-rep-tile"><span className="ax-rep-k">Per car</span><span className="ax-rep-v">{perCar === null ? "-" : formatPaise(perCar)}</span><span className="ax-rep-s">on average</span></div>
            <div className="ax-rep-tile"><span className="ax-rep-k">Spent</span><span className="ax-rep-v">{formatPaise(r.expensesPaise)}</span><span className="ax-rep-s">{LOCAL_VISIT_MONEY_PREVIEW ? "Receipts - returns - expenses" : r.refundsPaidPaise ? "Left after refunds and spending" : "Left after spending"} {formatPaise(r.netPaise)}</span></div>
          </div>

          {p.week ? <p className="ax-note" data-testid="week-compare" style={{ margin: "0 0 16px" }}>Last 7 days: <strong>{formatPaise(p.week.thisWeek)}</strong>. {weekCompareText(p.week)}{p.week.lastWeek > 0 ? ` (${formatPaise(p.week.lastWeek)})` : ""}.</p> : null}
          <div className="ax-detail">
            <div className="ax-detail-main">
              <section className="ax-panel">
                <h2 className="ax-close-h">Money in, by day</h2>
                {maxDay === 0 ? (
                  <p className="ax-note">No completed payments this month.</p>
                ) : (
                  <div className="ax-rep-chart" role="img" aria-label={`Money in each day of ${monthLabel(p.month)}`}>
                    {days.map((d) => (
                      <div key={d.day} className="ax-rep-col" title={`${formatDate(d.day)}: ${formatPaise(d.paise)}`}>
                        <span className="ax-rep-amt">{d.paise === maxDay ? shortRupees(d.paise) : ""}</span>
                        <span className="ax-rep-bar" style={{ height: `${d.paise > 0 ? Math.max(4, Math.round((d.paise / maxDay) * 100)) : 0}%` }} data-best={d.paise === maxDay ? "1" : undefined} />
                        <span className="ax-rep-day">{d.n === 1 || d.n % 5 === 0 ? d.n : ""}</span>
                      </div>
                    ))}
                  </div>
                )}
                {maxDay > 0 ? <p className="ax-note">Best day: {formatDate(days.find((d) => d.paise === maxDay)!.day)}, {formatPaise(maxDay)}.</p> : null}
              </section>
              {r.billedByKindPaise ? (
                <section className="ax-panel">
                  <h2 className="ax-close-h">Billed, by kind of service</h2>
                  {kinds.length ? (
                    <ul className="rp-list">
                      {kinds.map(([kind, paise]) => <li key={kind} className="rp-row"><span className="rp-name">{kindName(kind)}</span><Bar value={paise} max={kinds[0]![1]} /><span className="rp-amt">{formatPaise(paise)}</span></li>)}
                    </ul>
                  ) : <p className="ax-note">No bills dated this month.</p>}
                  <p className="ax-note">Counts bills by their date, so it can differ from the money taken this month.</p>
                </section>
              ) : null}
            </div>

            <div className="ax-detail-side">
              <section className="ax-panel">
                <h2 className="ax-close-h">How it was paid</h2>
                <ul className="rp-list">
                  {methods.map(([name, amt]) => (
                    <li key={name} className="rp-row"><span className="rp-name">{name}</span><Bar value={amt} max={r.totalRevenuePaise} /><span className="rp-amt">{pct(amt)}</span></li>
                  ))}
                </ul>
              </section>

              <section className="ax-panel">
                <h2 className="ax-close-h">Spent on</h2>
                {categories.length === 0 ? (
                  <p className="ax-note">No expenses recorded this month.</p>
                ) : (
                  <ul className="rp-list">
                    {categories.map(([cat, amount]) => (
                      <li key={cat} className="rp-row"><span className="rp-name">{CATEGORY_NAME[cat] ?? cat}</span><Bar value={amount} max={maxCat} /><span className="rp-amt">{formatPaise(amount)}</span></li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
