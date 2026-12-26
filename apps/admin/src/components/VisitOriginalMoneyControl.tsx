"use client";

// Money on one service of a joined booking: cancel it, and give back what was paid the way it was paid.
// The exact decision is saved before it is sent, so a lost answer is checked, never sent as a new one.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { httpsCallable } from "firebase/functions";
import { VisitCancellationChargeReceipt } from "./VisitCancellationChargeReceipt";
import { assertConnectedVisitTarget } from "../lib/connected-visit-release";
import { RETAINED_TRANSPORT_PREVIEW } from "../lib/use-retained-transport-preview";
import { useAdminAuth } from "../lib/auth-context";
import { formatPaise } from "../lib/format";
import { parseOriginalMoneyCommand, parseOriginalMoneyReview, type OriginalMoneyReview as Review } from "../lib/original-money-review";

type Leg = "pickup" | "drop";
type Online = { returnedPaise: number; waitingPaise: number; notSentPaise: number };
const HOW: Record<string, string> = { cash: "in cash", upi_manual: "by UPI", bank_transfer: "by bank transfer" };
const NOTE = { cancel: "Cancelled by the office", approve: "Refund approved by the office", manual: "Money handed back by the office" };
const legWord = (leg: Leg) => (leg === "pickup" ? "Pickup" : "Drop");
const online = (raw: unknown): Online | null => {
  const o = raw as Online | null | undefined;
  return o && [o.returnedPaise, o.waitingPaise, o.notSentPaise].every((n) => Number.isSafeInteger(n) && n >= 0) ? o : null;
};

export function VisitOriginalMoneyControl({ visitId, jobId, name = "this service", others = "", onBack, onChanged }: {
  visitId: string; jobId: string; name?: string; others?: string; onBack?: () => void; onChanged: () => void;
}) {
  const { claims, user } = useAdminAuth();
  const allowed = RETAINED_TRANSPORT_PREVIEW && !!user && !!claims && claims.role === "admin";
  const identity = allowed ? JSON.stringify([user.uid, claims.tenantId, visitId, jobId]) : null;
  const current = useRef<{ identity: string | null; active: boolean }>({ identity, active: true });
  if (current.current.identity !== identity) current.current = { identity, active: true };
  const [r, setR] = useState<Review | null>(null);
  /** The same cancel when it is our side: nothing is charged. Only read when the customer would pay something. */
  const [ours, setOurs] = useState<Review | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<any>(null);
  const [ready, setReady] = useState(false);
  const [retired, setRetired] = useState(false);
  const [unusedLegs, setUnusedLegs] = useState<Leg[]>([]);
  const [sent, setSent] = useState<Online | null>(null);
  const lock = useRef(false);
  const storageKey = identity ? "autodeck.local-original-money." + identity : null;

  useEffect(() => {
    const mine = current.current;
    mine.active = true; lock.current = false;
    setBusy(false); setReady(false); setR(null); setOurs(null); setRetired(false); setUnusedLegs([]); setPending(null); setError(null); setSent(null);
    if (storageKey) {
      try {
        const raw = localStorage.getItem(storageKey);
        const saved = raw ? parseOriginalMoneyCommand(JSON.parse(raw), visitId, jobId) : null;
        setPending(saved); setReady(true);
        if (!saved) void run(async (live) => { await look(live); });
      } catch { setError("We could not read the last step on this computer. Try another browser."); }
    }
    return () => { mine.active = false; };
  }, [identity]);

  /** One thing at a time, and nothing from an earlier person or car lands here. */
  async function run(work: (live: () => boolean) => Promise<void>, problem = "That did not load. Try again.") {
    if (!identity || lock.current) return;
    const mine = current.current, live = () => current.current === mine && mine.active;
    lock.current = true; setBusy(true); setError(null);
    try { await work(live); } catch { if (live()) setError(problem); } finally { if (live()) { lock.current = false; setBusy(false); } }
  }
  async function call(name_: string, data: unknown): Promise<any> {
    const sdk = await import("../lib/firebase");
    if (!allowed) throw Error("Not allowed");
    assertConnectedVisitTarget(sdk);
    return (await httpsCallable(sdk.functions, name_)(data)).data;
  }
  async function look(live: () => boolean, legs?: Leg[]): Promise<Review | null> {
    setR(null); setOurs(null);
    const ask_ = async (our: boolean) => parseOriginalMoneyReview(await call("reviewVisitService", { visitId, jobId, ...(legs ? { unusedLegs: legs } : {}), ...(our ? { ours: true } : {}) }), visitId, jobId);
    const next = await ask_(false), free = next.kind === "cancellation_review" && next.feePaise ? await ask_(true) : null;
    if (!live()) return null;
    setR(next); setOurs(free);
    return next;
  }
  /** Save the exact decision, send it, then forget it only once the server said yes. */
  async function send(live: () => boolean, extra: Record<string, unknown>) {
    if (!storageKey) throw Error("No place to save");
    const command = parseOriginalMoneyCommand({ visitId, jobId, confirmed: true, ...extra }, visitId, jobId);
    localStorage.setItem(storageKey, JSON.stringify(command));
    setPending(command);
    const answer = await call("executeVisitService", command);
    if (!live()) return false;
    localStorage.removeItem(storageKey);
    setPending(null);
    const o = online(answer?.online);
    if (o) setSent(o);
    return true;
  }
  const LOST = "We did not get an answer. Check it before you try again.";
  const approve = (live: () => boolean, review: Review) => send(live, { action: "approve", progressToken: review.progressToken, note: NOTE.approve });

  const cancel = (action: string, review = r) => void run(async (live) => {
    if (!review) return;
    if (!(await send(live, { action, reviewToken: review.reviewToken, operationId: crypto.randomUUID(), note: NOTE.cancel, ...(review.transport ? { transport: review.transport } : {}), ...(review === ours ? { ours: true } : {}) }))) return;
    // The button said how much goes back, so the refund is approved with the same tap.
    const after = await look(live);
    if (after?.kind === "return_review" && after.status === "awaiting_admin" && after.returnPaise === review.returnPaise && await approve(live, after)) await look(live);
    if (live()) onChanged();
  }, LOST);
  const giveBack = () => void run(async (live) => { if (r && await approve(live, r)) { await look(live); if (live()) onChanged(); } }, LOST);
  const handed = (entryKey: string) => void run(async (live) => {
    if (r && await send(live, { action: "record_manual", progressToken: r.progressToken, entryKey, note: NOTE.manual })) { await look(live); if (live()) onChanged(); }
  }, LOST);
  const checkOnline = () => void run(async (live) => {
    const o = online(await call("sendVisitRefund", { visitId, jobId, confirmed: true }));
    if (!live()) return;
    setSent(o); await look(live); if (live()) onChanged();
  }, "Razorpay did not answer. Try again.");
  const checkSaved = () => void run(async (live) => {
    const answer = await call("reconcileVisitService", pending);
    if (!live()) return;
    if (!answer || answer.visitId !== visitId || answer.jobId !== jobId || !["completed", "retired"].includes(answer.state)) throw Error("Unclear");
    if (answer.state === "retired") { setRetired(true); return; }
    if (storageKey) localStorage.removeItem(storageKey);
    setPending(null); await look(live); if (live()) onChanged();
  }, LOST);
  const startAgain = () => void run(async (live) => {
    if (storageKey) localStorage.removeItem(storageKey);
    setPending(null); setRetired(false); await look(live); if (live()) onChanged();
  });

  if (!allowed) return null;
  const goesOn = others ? ` ${others} goes on.` : "";
  const ask = (text: string, yes: string, go: () => void) => <>
    <p className="of-soft">{text}</p>
    <div className="of-reach of-reach--main">{onBack ? <button type="button" disabled={busy} onClick={onBack}>Keep it</button> : null}<button type="button" data-main disabled={busy} onClick={go}>{busy ? "Saving" : yes}</button></div>
  </>;

  let body: ReactNode = null;
  if (!ready) body = null;
  else if (pending && !busy) body = retired
    ? ask("Something changed, so that was not done.", "Look again", startAgain)
    : ask("We are not sure the last step went through.", "Check now", checkSaved);
  else if (!r) body = busy ? <p className="of-soft">Checking</p> : <button type="button" className="of-btn" onClick={() => void run(async (live) => { await look(live); })}>Try again</button>;
  else if (r.kind === "charge_cancellation_review") {
    body = ask(`Cancel ${name}? They still pay ${formatPaise(r.transportPaise ?? 0)} for the trip.${r.receivedPaise ? ` ${formatPaise(r.receivedPaise)} is already paid.` : ""}${goesOn}`, "Yes, cancel", () => cancel("cancel_charge"));
  } else if (r.kind === "charge_review") body = <VisitCancellationChargeReceipt key={r.reviewToken} review={r} onChanged={() => { void run(async (live) => { await look(live); }); onChanged(); }} />;
  else if (r.kind === "benefit_result" || r.kind === "benefit_review") {
    const done = r.kind === "benefit_result";
    const back = r.benefit === "covered" ? (done ? "Their free wash is back in the Club." : "Their free wash goes back to the Club.")
      : r.decision === "restore_original_gift" ? (done ? "They can use the gift again." : "They can use the gift again after this.")
      : r.decision === "keep_refunded" ? "The gift was already refunded." : "The gift is no longer valid, so nothing goes back.";
    body = done ? <p className="of-soft">{`Cancelled. ${back}`}</p> : ask(`Cancel ${name}? ${back}${goesOn}`, "Yes, cancel", () => cancel(r.benefit === "covered" ? "cancel_covered" : "cancel_gift"));
  } else if (r.kind === "transport_choice") body = <>
    <p className="of-soft">Which trip is not needed now?</p>
    {(r.retainedLegs ?? []).map((leg) => {
      const past = !!r.completedLegs?.includes(leg);
      return <label key={leg} className="of-tick"><input type="checkbox" checked={unusedLegs.includes(leg)} disabled={busy || past} onChange={(e) => setUnusedLegs((v) => (e.target.checked ? [...v, leg] : v.filter((l) => l !== leg)))} /><span>{legWord(leg)}{past ? ", already done" : ""}</span></label>;
    })}
    <div className="of-reach of-reach--main">{onBack ? <button type="button" disabled={busy} onClick={onBack}>Keep it</button> : null}<button type="button" data-main disabled={busy} onClick={() => void run(async (live) => { await look(live, unusedLegs); })}>Next</button></div>
  </>;
  else if (r.kind === "cancellation_review") {
    const trip = r.transportDetails?.retainedPaise ? ` The trip costs ${formatPaise(r.transportDetails.retainedPaise)}.` : "";
    const go = (review: Review) => cancel(review.execution === "retained_partial" ? "cancel_retained" : "cancel", review);
    body = r.feeDuePaise
      ? <p className="of-soft">{`They still owe ${formatPaise(r.feeDuePaise)} for the trip on ${name}. Take that first.`}</p>
      : ours ? <>
        <p className="of-soft">{`Cancel ${name}? They paid ${formatPaise(r.paidPaise)}.${trip}${goesOn} Who is cancelling?`}</p>
        <div className="of-choices">
          <button type="button" disabled={busy} onClick={() => go(ours)}><b>We are</b><span>{`Refund ${formatPaise(ours.returnPaise)}`}</span></button>
          <button type="button" disabled={busy} onClick={() => go(r)}><b>The customer is</b><span>{`Charge ${formatPaise(r.feePaise ?? 0)}, refund ${formatPaise(r.returnPaise)}`}</span></button>
        </div>
        {onBack ? <button type="button" className="of-text" disabled={busy} onClick={onBack}>Keep it</button> : null}
      </> : ask(`Cancel ${name}? ${r.returnPaise > 0 ? `${formatPaise(r.returnPaise)} goes back to them.` : "Nothing goes back."}${trip}${goesOn}`, r.returnPaise > 0 ? `Cancel, give back ${formatPaise(r.returnPaise)}` : "Yes, cancel", () => go(r));
  } else if (r.status === "awaiting_admin") body = <div className="of-strip"><b>{`${formatPaise(r.returnPaise)} to give back`}</b><button type="button" className="of-btn of-btn--small" disabled={busy} onClick={giveBack}>{busy ? "Sending" : "Give it back"}</button></div>;
  else {
    const byHand = (r.entries ?? []).filter((e) => e.method !== "razorpay_payment_link" && e.returnPaise > 0 && e.returnedPaise === 0);
    const waiting = r.onlineDuePaise ?? 0;
    body = <>
      {r.returnedPaise > 0 ? <p className="of-soft">{`${formatPaise(r.returnedPaise)} given back.`}</p> : null}
      {byHand.map((e) => <div className="of-strip" key={e.key}><b>{`${formatPaise(e.returnPaise)} to give back ${HOW[e.method] ?? "by hand"}`}</b><button type="button" className="of-btn of-btn--small" disabled={busy} onClick={() => handed(e.key)}>I gave it back</button></div>)}
      {waiting > 0 ? <div className="of-strip"><span><b>{`${formatPaise(waiting)} online`}</b><small>{sent?.notSentPaise ? "Razorpay did not take it. Check your Razorpay balance." : "Razorpay has not confirmed it yet."}</small></span><button type="button" className="of-btn of-btn--small" disabled={busy} onClick={checkOnline}>{busy ? "Checking" : sent?.notSentPaise ? "Send again" : "Check now"}</button></div> : null}
    </>;
  }
  return <>{error ? <p role="alert" className="of-error">{error}</p> : null}{body}</>;
}
