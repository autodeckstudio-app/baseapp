"use client";

// No-show review for a booking the close-time sweep auto-cancelled: contact
// log, then an explicit resolution. The server surfaces the delegated-policy
// candidates (flat Rs 100 / 20% / waiver) and preselects none - the admin
// picks one, sees the exact refund, and confirms. Money moves
// only through the refund outbox reservation, never inline here.
import { useEffect, useState } from "react";
import type { Booking } from "@autodeck/core";
import { getNoShowResolution, recordNoShowContact, previewNoShowResolution, resolveNoShow, type NoShowResolutionState, type NoShowPreview } from "../lib/bookings-service";
import { formatPaise } from "../lib/format";

const CHANNELS = [
  { key: "phone", label: "Phone call" },
  { key: "whatsapp", label: "WhatsApp" },
  { key: "in_person", label: "In person" },
] as const;

// Truthful staff-facing text for each refund-request state. Money states stay
// distinct and never outrun the evidence: the integration subscribes only to
// the provider's refund.created (acceptance) event, so no code path observes
// terminal provider settlement - nothing here may say "Completed".
const REFUND_STATE_LABEL: Record<string, string> = {
  reserved: "Ready, not sent yet",
  submitted: "Sent to Razorpay",
  accepted: "On its way",
  ambiguous: "Unclear. Check it in Razorpay",
  projected: "On its way, and in your books",
  failed: "Did not go through. Check it in Razorpay",
};

function ResolvedNoShow({ bookingId, fallbackResolution }: { bookingId: string; fallbackResolution: string }) {
  const [state, setState] = useState<NoShowResolutionState | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  useEffect(() => {
    let live = true;
    getNoShowResolution(bookingId).then((v) => { if (live) setState(v); }).catch(() => { if (live) setLoadFailed(true); });
    return () => { live = false; };
  }, [bookingId]);
  const resolution = state?.resolution ?? fallbackResolution;
  const chargePaise = state?.chargePaise ?? 0;
  const hasRefundRequest = Boolean(state?.refundRequestId);
  const refundText = !state
    ? "Checking the refund status..."
    : loadFailed || (hasRefundRequest && state.refundStatus === null)
      ? "Refund recorded; status unavailable right now."
      : null;
  return (
    <section className="of-card of-block">
      <span className="of-label">No-show</span>
      <div className="of-kv"><span>Resolution</span><span>{resolution}</span></div>
      {resolution === "charge" ? <div className="of-kv"><span>Charge kept</span><span>{formatPaise(chargePaise)}</span></div> : null}
      {state && hasRefundRequest && state.refundStatus !== null ? (
        <div className="of-kv"><span>Refund</span><span>{state.refundAmountPaise !== null ? `${formatPaise(state.refundAmountPaise)} - ` : ""}{REFUND_STATE_LABEL[state.refundStatus] ?? "Status unavailable right now."}</span></div>
      ) : null}
      {refundText && (hasRefundRequest || !state) ? <div className="of-kv"><span>Refund</span><span>{refundText}</span></div> : null}
    </section>
  );
}

export function NoShowPanel({ booking, onError }: { booking: Booking; onError: (m: string | null) => void }) {
  const [preview, setPreview] = useState<NoShowPreview | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [channel, setChannel] = useState<"phone" | "whatsapp" | "in_person">("phone");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const resolved = (booking as { noShowResolution?: string }).noShowResolution;
  const contactLog = ((booking as { noShowContactLog?: Array<{ at: string; channel: string; note: string }> }).noShowContactLog) ?? [];

  useEffect(() => {
    if (resolved) return;
    previewNoShowResolution(booking.id).then(setPreview).catch((e) => onError(e instanceof Error ? e.message : "Could not load the no-show preview."));
  }, [booking.id, resolved, onError]);

  async function saveContact() {
    setBusy(true);
    try {
      await recordNoShowContact(booking.id, channel, note.trim().length >= 3 ? note.trim() : "Reached the customer");
      setNote("");
      onError(null);
      window.location.reload();
    } catch (e) { onError(e instanceof Error ? e.message : "Could not record the contact."); }
    finally { setBusy(false); }
  }

  async function confirm() {
    if (!preview || !picked) return;
    const candidate = preview.candidates.find((c) => c.key === picked);
    if (!candidate) return;
    setBusy(true);
    try {
      await resolveNoShow({
        bookingId: booking.id,
        resolution: candidate.key === "waive" ? "waive" : "charge",
        chargePaise: candidate.chargePaise,
        reason: candidate.key === "waive" ? "Refunded by the office" : "Did not come",
      });
      setDone(booking.combinedPayment?"Saved. Approve the refund on this page.":"Saved. The refund is ready, not sent yet.");
      onError(null);
    } catch (e) { onError(e instanceof Error ? e.message : "Could not resolve the no-show."); }
    finally { setBusy(false); }
  }

  // Paid knowing that a missed visit is not refunded: the money stays unless the admin decides to give it back.
  const keptAll = preview?.rule === "all";
  const nothingPaid = preview?.capturedPaise === 0;
  const candidates = (preview?.candidates ?? []).filter((c) => !keptAll || c.key === "waive");

  if (resolved) return <ResolvedNoShow bookingId={booking.id} fallbackResolution={resolved} />;

  return (
    <section className="of-card of-block">
      <span className="of-label">Did not come</span>
      <p className="of-soft">{nothingPaid ? "The car did not come, so the booking ended at closing time. Nothing was paid online." : keptAll ? `The car did not come, so the booking ended at closing time. ${formatPaise(preview.capturedPaise)} was paid and stays with AutoDeck. Refund it only if you choose to.` : `The car did not come, so the booking ended at closing time. ${preview?.policyNote ?? ""}`}</p>

      {contactLog.length > 0 ? (
        <div className="of-in">
          {contactLog.map((c, i) => <p key={i} className="of-soft">{new Date(c.at).toLocaleString("en-IN")} · {c.channel} · {c.note}</p>)}
        </div>
      ) : <p className="of-soft">No contact recorded yet.</p>}

      <div className="of-acts">
        <select className="of-field" value={channel} onChange={(e) => setChannel(e.target.value as typeof channel)}>
          {CHANNELS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
        </select>
        <input className="of-field" aria-label="What was said" placeholder="What was said, if you like" value={note} onChange={(e) => setNote(e.target.value)} />
        <button type="button" className="of-btn" disabled={busy} onClick={() => void saveContact()}>Save the call</button>
      </div>

      {done ? <p role="status">{done}</p> : nothingPaid ? null : preview ? (
        <div className="of-in">
          {candidates.map((c) => (
            <button key={c.key} type="button" className={picked === c.key ? "of-btn of-btn--main" : "of-btn"} aria-pressed={picked === c.key} disabled={busy} onClick={() => setPicked(c.key)}>
              {keptAll ? `Refund ${formatPaise(c.refundPaise)} anyway` : <>{c.key === "flat_rs100" ? "Charge ₹100" : c.key === "pct_20" ? "Charge 20%" : c.key === "service_20" ? "Keep 20% service only" : "Waive the charge"}: keep {formatPaise(c.chargePaise)}, refund {formatPaise(c.refundPaise)}</>}
            </button>
          ))}
          {picked ? (
            <>
              <button type="button" className="of-btn of-btn--main" disabled={busy} onClick={() => void confirm()}>{keptAll ? "Yes, refund" : "Yes, save"}</button>
            </>
          ) : null}
        </div>
      ) : <p role="status">Loading</p>}
    </section>
  );
}
