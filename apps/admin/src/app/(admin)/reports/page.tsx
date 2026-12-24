"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FIRST_STUDIO_ID, type Expense } from "@autodeck/core";
import { getOfficeReport, type OfficeReport } from "../../../lib/office-service";
import { useAdminAuth } from "../../../lib/auth-context";
import { shiftDay, studioToday } from "../../../lib/format";
import { weekCompare, type WeekCompare } from "../../../experience/week-compare";
import { ReportsView } from "../../../experience/ReportsView";
import { MonthBillsDownload } from "../../../components/month-bills-download";
import { SpendPanel } from "../../../experience/MoneyView";
import { createExpense, deleteExpense, listenToExpenses, updateExpense } from "../../../lib/expense-service";
import { readableErrorMessage } from "@autodeck/ui/readable-error";

export default function ReportsPage() {
  const generation = useRef(0);
  const { claims } = useAdminAuth();
  const [month, setMonth] = useState(() => studioToday().slice(0, 7));
  const [report, setReport] = useState<OfficeReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const studioId = claims?.studioId ?? FIRST_STUDIO_ID;

  const refresh = useCallback(async () => {
    const version = ++generation.current;
    setLoading(true);
    setError(null);
    setReport(null);
    try {
      const result = await getOfficeReport(studioId, month);
      if (version !== generation.current) return;
      if (result.studioId !== studioId || result.month !== month) throw Error("Report scope needs review.");
      setReport(result);
    } catch (err) {
      if (version === generation.current) {
        setReport(null);
        setError(readableErrorMessage(err instanceof Error ? err.message : undefined, "Couldn't build the report. Check your connection and try again.") ?? "Couldn't build the report.");
      }
    } finally {
      if (version === generation.current) setLoading(false);
    }
  }, [studioId, month]);

  // This month only: the last seven days against the week before, which can start in the month before.
  const [week, setWeek] = useState<WeekCompare | null>(null);
  useEffect(() => {
    const today = studioToday();
    setWeek(null);
    if (!report || report.month !== today.slice(0, 7)) return undefined;
    let alive = true;
    const before = shiftDay(today, -13).slice(0, 7);
    const earlier = before === report.month ? Promise.resolve({}) : getOfficeReport(studioId, before).then((r) => r.revenueByDay);
    earlier.then((days) => { if (alive) setWeek(weekCompare({ ...days, ...report.revenueByDay }, today)); }, () => undefined);
    return () => { alive = false; };
  }, [report, studioId]);

  useEffect(() => {
    void refresh();
    return () => { generation.current++; };
  }, [refresh]);

  // Every entry behind "What went out". A change moves the totals too, so the month is read again after a save.
  const [expenses, setExpenses] = useState<Expense[] | null>(null);
  useEffect(() => {
    setExpenses(null);
    return claims ? listenToExpenses(claims.tenantId, studioId, month, setExpenses, () => setExpenses(null)) : undefined;
  }, [claims, studioId, month]);
  const [spend, setSpend] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const entry = expenses?.find((e) => e.id === spend) ?? null;
  const today = studioToday();
  const changed = useRef(false);
  const saved = async (work: Promise<unknown>) => { await work; changed.current = true; };
  const shut = () => { setOpen(false); if (changed.current) { changed.current = false; void refresh(); } };

  return (
    <>
    <ReportsView
      month={month}
      report={report}
      week={week}
      loading={loading}
      error={error}
      onMonthChange={setMonth}
      now={today.slice(0, 7)}
      expenses={expenses}
      onExpense={(id) => { setSpend(id); setOpen(true); }}
      onAdd={() => { setSpend(null); setOpen(true); }}
    >
      <MonthBillsDownload month={month} />
    </ReportsView>
    <SpendPanel key={entry?.id ?? `new:${month}`} entry={entry} today={month === today.slice(0, 7) ? today : `${month}-01`} open={open} onClose={shut}
      onAdd={(s) => saved(createExpense({ studioId, amount: s.amountPaise, category: s.category, paidVia: s.paidVia, date: s.date, ...(s.vendor ? { vendor: s.vendor } : {}), ...(s.notes ? { notes: s.notes } : {}) }))}
      onChange={(e, patch) => saved(updateExpense({ expenseId: e.id, ...patch }))} onDelete={(e) => saved(deleteExpense(e.id))} />
    </>
  );
}
