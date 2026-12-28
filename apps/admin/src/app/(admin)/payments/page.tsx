"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { FIRST_STUDIO_ID, vehicleSnapshotLabel, type Customer, type Expense, type Invoice, type Payment } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { useAdminAuth } from "../../../lib/auth-context";
import { listenToPayments, PAYMENTS_LIST_LIMIT, refundPayment, confirmReceivedPayment, clearPayment } from "../../../lib/payments-service";
import { createExpense, deleteExpense, listenToExpenses, updateExpense } from "../../../lib/expense-service";
import { getOrdersDesk } from "../../../lib/orders-service";
import { useRecords } from "../../../lib/use-labels";
import { useToCollect } from "../../../lib/to-collect";
import { StaffAlertsNotice } from "../../../components/StaffAlertsNotice";
import { studioToday } from "../../../lib/format";
import { carFromRecord, noCar } from "../../../lib/office-today";
import { carOfJob, heldForOrders, type HeldForOrders, MONEY_FILTERS, moneyRows, payerName, spentOn, takenOn, type BillFacts, type MoneyFilter, type MoneyRow } from "../../../lib/office-money";
import { DuePanel, MoneyView, PaymentPanel } from "../../../experience/MoneyView";
import { SpendPanel } from "../../../experience/SpendPanel";
import { CloseDayPanel } from "../../../experience/CloseDayPanel";
import { RefundWorkPanel } from "../../../experience/RefundWorkPanel";
import { Note } from "../../../experience/office-kit";
import { listRefundWork, runRefundOutbox, reconcileRefundClaims, refundActionsEnabled, decideRefundRequest } from "../../../lib/refund-work-service";
import { runRefundAction } from "../../../lib/refund-work-actions";
import { createRefundWorkCycle, type RefundWorkCycle } from "../../../lib/refund-work-cycle";

type Person = { name: string; phone: string };
const personFrom = (d: unknown): Person => ({ name: (d as Customer).name ?? "Customer", phone: (d as Customer).phone ?? "" });
const billFrom = (d: unknown): BillFacts => ({ no: (d as Invoice).invoiceNumber ?? "", car: vehicleSnapshotLabel((d as Invoice).vehicleSnapshot ?? null) || "" });
const noPerson = (): Person => ({ name: "Customer", phone: "" });
const noBill = (): BillFacts => ({ no: "", car: "" });

function PaymentsPageContent() {
  const { claims, user } = useAdminAuth();
  const router = useRouter();
  const today = studioToday();
  const studioId = claims?.studioId ?? FIRST_STUDIO_ID;
  const [payments, setPayments] = useState<Payment[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [expenses, setExpenses] = useState<Expense[] | null>(null);
  const [filter, setFilter] = useState<MoneyFilter>("all");
  const [search, setSearch] = useState("");
  const [max, setMax] = useState(PAYMENTS_LIST_LIMIT);
  const [open, setOpen] = useState<MoneyRow["open"] | null>(null);
  const [panel, setPanel] = useState<"row" | "spend" | "close" | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  // Links from Today, Add and old addresses open one filter, one payment or one panel.
  const searchParams = useSearchParams();
  useEffect(() => {
    const q = searchParams.get("search"), show = searchParams.get("show");
    if (q) setSearch(q);
    if (MONEY_FILTERS.some(([v]) => v === show)) setFilter(show as MoneyFilter);
    if (searchParams.get("add") === "out") { setOpen(null); setPanel("spend"); }
    if (searchParams.get("close")) setPanel("close");
  }, [searchParams]);
  const shut = useCallback(() => { setPanel(null); if (searchParams.get("add") || searchParams.get("close")) router.replace("/payments"); }, [router, searchParams]);
  // Identity-scoped review cycle (login, tenant switch AND logout all reset
  // it): a delayed response from a previous identity can never repopulate
  // the new identity's rows, surface its error, or move its spinner, and a
  // fresh identity never sends the previous cycle's known claim ids.
  const cycleRef = useRef<RefundWorkCycle | null>(null);
  if (cycleRef.current === null) cycleRef.current = createRefundWorkCycle(listRefundWork);
  const cycle = cycleRef.current;
  const [, setCycleTick] = useState(0);
  useEffect(() => cycle.subscribe(() => setCycleTick((t) => t + 1)), [cycle]);
  const { accum: legacyAccum, work: refundWork, loading: refundWorkLoading, error: refundWorkError } = cycle.getState();
  const [runningOutbox, setRunningOutbox] = useState(false);
  const [reconciling, setReconciling] = useState(false);

  useEffect(() => {
    // Identity change resets the cycle AND the action surface: a stale
    // action's callbacks are generation-guarded no-ops, so without this
    // reset the new identity would inherit a stuck Running/Reconciling
    // spinner and the previous identity's result message.
    setRunningOutbox(false);
    setReconciling(false);
    setMessage(null);
    cycle.reset(!!claims);
  }, [claims?.tenantId, user?.uid, cycle]);

  function handleReconcileClaims() {
    void runRefundAction(
      cycle,
      reconcileRefundClaims,
      (r) => `Checked. ${r.projected + r.converged + r.alreadyAccounted} settled, ${r.held + r.released} still to look at${r.exhausted ? "" : ". There are older ones too"}.`,
      "Refunds could not be checked. Try again.",
      { setBusy: setReconciling, setMessage },
    );
  }

  function handleRunOutbox() {
    void runRefundAction(
      cycle,
      runRefundOutbox,
      (r) => `${r.submitted + r.projected} refunds sent${r.failed ? `, ${r.failed} on hold` : ""}.`,
      "Refunds could not be sent. Try again.",
      { setBusy: setRunningOutbox, setMessage },
    );
  }

  // Unmount: pending list/action callbacks become no-ops, nothing setStates
  // into a dead view.
  useEffect(() => () => cycle.dispose(), [cycle]);

  useEffect(() => {
    if (!claims) return undefined;
    return listenToPayments(
      claims.tenantId,
      (data) => {
        setFailed(false);
        setPayments(data);
      },
      () => setFailed(true),
      max,
    );
  }, [claims, max]);

  useEffect(() => (claims ? listenToExpenses(claims.tenantId, studioId, today.slice(0, 7), setExpenses, () => setExpenses(null)) : undefined), [claims, studioId, today]);

  // Money paid ahead on orders is shown on its own line; without it the page still works.
  const [held, setHeld] = useState<HeldForOrders | null>(null);
  useEffect(() => { let on = true; getOrdersDesk().then((d) => { if (on) setHeld(heldForOrders(d.orders)); }).catch(() => undefined); return () => { on = false; }; }, []);
  const toCollect = useToCollect();
  const due = useMemo(() => toCollect.list?.entries ?? [], [toCollect.list]);
  const paid = useMemo(() => payments ?? [], [payments]);
  const people = useRecords(COLLECTIONS.customers(), useMemo(() => [...paid.map((p) => p.customerId ?? ""), ...due.map((e) => e.job.customerId)], [paid, due]), personFrom, noPerson);
  const bills = useRecords(COLLECTIONS.invoices(), useMemo(() => paid.map((p) => p.invoiceId ?? ""), [paid]), billFrom, noBill);
  const cars = useRecords(COLLECTIONS.vehicles(), useMemo(() => due.map((e) => e.job.vehicleId), [due]), carFromRecord, noCar);
  const names = useMemo(() => Object.fromEntries(Object.entries(people).map(([id, p]) => [id, p.name])), [people]);

  const [decidingId, setDecidingId] = useState<string | null>(null);
  async function handleDecide(requestId: string, decision: "approve" | "decline", note: string) {
    setDecidingId(requestId);
    setMessage(null);
    try {
      await decideRefundRequest(requestId, decision, note);
      setMessage(decision === "approve" ? "Refund confirmed. It is being sent." : "Refund declined. It stays on hold.");
      await cycle.refresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not save the decision.");
    } finally {
      setDecidingId(null);
    }
  }
  /** The server checks role, amount and state again; the page only asks. */
  async function refund(payment: Payment, reason: string): Promise<string> {
    const r = await refundPayment(payment.id, reason);
    await cycle.refresh();
    return r.awaitingSecondApproval ? "Above ₹5,000 we ask once more. Confirm it in Refunds." : "Done. The money is on its way back.";
  }

  const now = Date.now();
  const rows = payments ? moneyRows({ payments, expenses: expenses ?? [], due, today, now, names, bills, cars }, filter, search) : null;
  const payment = open?.kind === "paid" ? paid.find((p) => p.id === open.id) ?? null : null;
  const entry = open?.kind === "due" ? due.find((e) => e.key === open.id) ?? null : null;
  const expense = open?.kind === "out" ? expenses?.find((e) => e.id === open.id) ?? null : null;
  const work = refundWork ? { ...refundWork, legacyClaims: [...legacyAccum.values()] } : refundWork;
  const openRefunds = work ? work.requests.length + work.reviewPayments.length + work.legacyClaims.length : 0;
  return (
    <>
      <MoneyView
        rows={rows} error={failed} filter={filter} onFilter={setFilter} search={search} onSearch={setSearch}
        taken={takenOn(paid, today)} due={toCollect.list ? toCollect.list.totalPaise : null} spent={spentOn(expenses ?? [], today)} held={held}
        onOpen={(o) => { setOpen(o); setPanel(o.kind === "out" ? "spend" : "row"); }}
        onAdd={() => { setOpen(null); setPanel("spend"); }}
        onClose={() => setPanel("close")}
        onMore={paid.length >= max && (search.trim() || filter === "refunds" || filter === "check") ? () => setMax((m) => m + PAYMENTS_LIST_LIMIT) : undefined}
        notices={<>
          {search.trim() || filter === "out" || filter === "collect" ? null : <StaffAlertsNotice place="money" />}
          {toCollect.failed ? <Note title="Money to collect could not load">Refresh to try again.</Note> : null}
          {message ? <p role="status" className="of-soft">{message}</p> : null}
        </>}
        refunds={filter === "refunds" || (filter === "all" && !search.trim() && (openRefunds > 0 || refundWorkError)) ? (
          <RefundWorkPanel
            work={work}
            loading={refundWorkLoading}
            error={refundWorkError}
            running={runningOutbox}
            reconciling={reconciling}
            actionsEnabled={refundActionsEnabled}
            onReconcile={() => void handleReconcileClaims()}
            onContinueScan={() => void cycle.refresh()}
            names={names}
            onRun={() => void handleRunOutbox()}
            decidingId={decidingId}
            onDecide={(id, d, n) => void handleDecide(id, d, n)}
            onOpenInvoice={(id) => router.push(`/invoices/${id}`)}
          />
        ) : null}
      />
      <DuePanel entry={entry} car={entry ? carOfJob(entry.job, cars) : ""} person={entry ? people[entry.job.customerId] : undefined} now={now} open={panel === "row" && !!entry} onClose={shut} />
      <PaymentPanel key={payment?.id ?? "none"} payment={payment} name={payment ? payerName(payment, names) : ""} car={payment?.invoiceId ? bills[payment.invoiceId]?.car ?? "" : ""} bill={payment?.invoiceId ? bills[payment.invoiceId]?.no ?? "" : ""}
        open={panel === "row" && !!payment} onClose={shut} act={{ confirm: confirmReceivedPayment, clear: clearPayment, refund }} />
      <SpendPanel key={expense?.id ?? "new"} entry={expense} today={today} open={panel === "spend"} onClose={shut}
        onAdd={(s) => createExpense(studioId, s)}
        onChange={(e, patch) => updateExpense({ expenseId: e.id, ...patch })} onDelete={(e) => deleteExpense(e.id)} />
      <CloseDayPanel open={panel === "close"} studioId={studioId} today={today} duePaise={toCollect.list?.totalPaise ?? null} held={held} onClose={shut} onDue={() => { shut(); setFilter("collect"); }} />
    </>
  );
}

/** useSearchParams requires a Suspense boundary for static prerendering in
 * production builds (Next 15 CSR-bailout rule). */
export default function PaymentsPage() {
  return (
    <Suspense fallback={<p className="of-soft">Loading</p>}>
      <PaymentsPageContent />
    </Suspense>
  );
}
