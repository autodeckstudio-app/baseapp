"use client";
import { useEffect, useRef, useState } from "react";
import { httpsCallable } from "firebase/functions";
import { functions } from "../lib/firebase";
import { useAdminAuth } from "../lib/auth-context";
import { formatDateTime, formatPaise } from "../lib/format";
type Method = "cash" | "upi_manual" | "bank_transfer";
type Receipt = { id: string; createdAt: string; method: Method; receivedPaise: number; appliedPaise: number; officeReturnDuePaise: number };
type Obligation = { id: string; status: string; amountPaise: number; kind?: string };
type Review = { cancelled: boolean; receipts: Receipt[]; obligations: Obligation[]; balanceDuePaise: number; officeReturnDuePaise: number };
const METHOD: Record<Method, string> = { cash: "cash", upi_manual: "UPI", bank_transfer: "bank transfer" };
/** Actual receipt register only. No provider collection, refund or automatic credit. */
export function OfflineReceiptPanel({ jobId, version = "", onlyIfUsed = false }: { jobId: string; /** The job's last change: a new price or payment reads the amount again and keeps what is typed. */ version?: string; /** A joined visit takes its money in one place, so this shows only what was already written here. */ onlyIfUsed?: boolean }) {
 const { user, claims } = useAdminAuth();
 const scope = [jobId, user?.uid, claims?.tenantId, claims?.role].join("|");
 const liveScope = useRef(scope); liveScope.current = scope;
 const generation = useRef(0), lock = useRef(false);
 const key = useRef<{ intent: string; key: string } | null>(null);
 const [resolved, setResolved] = useState("");
 const [review, setReview] = useState<Review | null>(null), [error, setError] = useState<string | null>(null);
 const [busy, setBusy] = useState(false), [amount, setAmount] = useState(""), [method, setMethod] = useState<Method>("cash"), [reference, setReference] = useState("");
 const [note, setNote] = useState(""), [returnMethod, setReturnMethod] = useState<Method>("cash");
 const allowed = !!user && ["admin"].includes(claims?.role ?? "");
 const current = review && resolved === scope && allowed ? review : null;
 async function load() {
  const expected = scope, n = generation.current;
  try {
   const result = await httpsCallable<{ jobId: string }, Review>(functions, "getOfflineReceiptReview")({ jobId });
   if (liveScope.current !== expected || generation.current !== n) return;
   setReview(result.data); setResolved(expected); setError(null);
  } catch (e) { if (liveScope.current === expected && generation.current === n) { setReview(null); setResolved(""); setError(e instanceof Error ? e.message : "Could not load receipts."); } }
 }
 useEffect(() => {
  generation.current++; lock.current = false; key.current = null;
  setReview(null); setResolved(""); setError(null); setBusy(false); setAmount(""); setReference(""); setNote(""); setMethod("cash");
  if (allowed) void load();
  return () => { generation.current++; };
 }, [scope, allowed]);
 const seen = useRef(version);
 useEffect(() => { if (seen.current === version) return; seen.current = version; if (allowed && !lock.current) void load(); }, [version]);
 const typed = /^\d+(?:\.\d{1,2})?$/.test(amount.trim()) && Number(amount) > 0 ? Math.round(Number(amount) * 100) : null;
 async function record() {
  if (!current || current.cancelled || current.balanceDuePaise <= 0 || lock.current || liveScope.current !== scope) return;
  if (typed === null) { setError("Enter the amount actually received."); return; }
  const receivedPaise = typed;
  const intent = JSON.stringify([scope, receivedPaise, method, reference.trim()]);
  if (key.current && key.current.intent !== intent) { setError("The last payment may be saved already. Save the same amount again, or tap Check again first."); return; }
  if (!key.current) key.current = { intent, key: crypto.randomUUID() };
  const expected = scope, n = generation.current;
  lock.current = true; setBusy(true);
  try {
   await httpsCallable(functions, "recordOfflineReceipt")({ jobId, receiptKey: key.current.key, receivedPaise, method, reference: reference.trim() });
   if (liveScope.current !== expected || generation.current !== n) return;
   key.current = null; setAmount(""); await load();
  } catch (e) { if (liveScope.current === expected && generation.current === n) setError(e instanceof Error ? e.message : "We could not tell if that was saved. Save the same amount again."); }
  finally { if (liveScope.current === expected && generation.current === n) { lock.current = false; setBusy(false); } }
 }
 async function returned(receiptId: string) {
  if (!current || lock.current || note.trim().length < 3 || liveScope.current !== scope) return;
  const obligation = current.obligations.find(o => o.id === receiptId && o.status === "due" && o.amountPaise > 0 && o.amountPaise <= current.officeReturnDuePaise);
  if (!obligation) return;
  const expected = scope, n = generation.current;
  lock.current = true; setBusy(true);
  try {
   await httpsCallable(functions, "settleOfflineReturn")({ receiptId, note: note.trim(), method: returnMethod });
   if (liveScope.current !== expected || generation.current !== n) return;
   setNote(""); await load();
  } catch (e) { if (liveScope.current === expected && generation.current === n) setError(e instanceof Error ? e.message : "Could not record return."); }
  finally { if (liveScope.current === expected && generation.current === n) { lock.current = false; setBusy(false); } }
 }
 if (!allowed) return null;
 if (current && !error && current.balanceDuePaise <= 0 && !current.receipts.length && current.officeReturnDuePaise <= 0) return null; // nothing was or can be paid in parts
 const toSort = !!error || !!current && (current.receipts.length > 0 || current.officeReturnDuePaise > 0);
 if (onlyIfUsed && !toSort) return null;
 return <details className="of-card of-block" open={toSort || undefined}>
  <summary>Paid in parts</summary>
  {error && <p role="alert">{error}</p>}
  {current ? <>
   {current.cancelled && <p className="of-soft">Visit cancelled. Write it here once the money is given back.</p>}
   <div className="of-kv"><span>Still to pay</span><span>{formatPaise(current.balanceDuePaise)}</span></div>
   {current.officeReturnDuePaise > 0 && <div className="of-kv"><span>To give back</span><span>{formatPaise(current.officeReturnDuePaise)}</span></div>}
   {current.receipts.map(r => <p className="of-soft" key={r.id}>{formatPaise(r.receivedPaise)} by {METHOD[r.method]}, {formatDateTime(r.createdAt)}{r.officeReturnDuePaise > 0 ? `. ${formatPaise(r.officeReturnDuePaise)} too much` : ""}</p>)}
   {current.balanceDuePaise > 0 && !current.cancelled && <>
    <label className="of-named">Amount in rupees<input aria-label="Actual amount received" value={amount} inputMode="decimal" onChange={e => setAmount(e.target.value)} /></label>
    <label className="of-named">Paid with<select value={method} onChange={e => setMethod(e.target.value as Method)}><option value="cash">Cash</option><option value="upi_manual">UPI</option><option value="bank_transfer">Bank transfer</option></select></label>
    <label className="of-named">Reference<input value={reference} onChange={e => setReference(e.target.value)} /></label>
    <div className="of-acts"><button className="of-btn" disabled={busy || typed === null} onClick={() => void record()}>{typed === null ? "Save payment" : `Save payment of ${formatPaise(typed)}`}</button></div>
   </>}
   {current.officeReturnDuePaise > 0 && <>
    <p className="of-soft">Give the money back first, then write it here. This does not send money.</p>
    <label className="of-named">Given back with<select value={returnMethod} onChange={e => setReturnMethod(e.target.value as Method)}><option value="cash">Cash</option><option value="upi_manual">UPI</option><option value="bank_transfer">Bank transfer</option></select></label>
    <label className="of-named">How was it given back?<input aria-label="Return evidence note" value={note} onChange={e => setNote(e.target.value)} /></label>
    {current.obligations.filter(o => o.status === "due" && o.amountPaise > 0 && o.amountPaise <= current.officeReturnDuePaise).map(o => <button className="of-btn" disabled={busy || note.trim().length < 3} key={o.id} onClick={() => void returned(o.id)}>{o.kind === "cancellation" ? "Cancelled visit, gave back" : "Paid too much, gave back"} {formatPaise(o.amountPaise)}</button>)}
   </>}
  </> : <p>Loading</p>}
  <button type="button" className="of-link" disabled={busy} onClick={() => void load()}>Check again</button>
 </details>;
}
