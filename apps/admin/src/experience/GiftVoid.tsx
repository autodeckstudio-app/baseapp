"use client";
import React, { useState } from "react";
import { normaliseGiftCode } from "@autodeck/core";

export type GiftVoidOutcome = { ok: true; tail: string } | { ok: false; message: string };

/**
 * Admin: void an unused gift by its code. A voided gift never works again, so
 * the action asks twice and needs a reason (kept in the audit log). The page
 * supplies the adapter; this component never sees gift ids or buyer details.
 */
export function GiftVoid({ onVoid }: { onVoid: (code: string, reason: string) => Promise<GiftVoidOutcome> }) {
  const [code, setCode] = useState("");
  const [reason, setReason] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const normalised = normaliseGiftCode(code);

  async function submit() {
    if (busy || !normalised || !reason.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const outcome = await onVoid(normalised, reason.trim());
      if (outcome.ok) {
        setDone(`Gift ending ${outcome.tail} is void. It can no longer be used.`);
        setCode("");
        setReason("");
      } else {
        setError(outcome.message);
      }
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  }

  return (
    <section className="ax-panel ax-gift-void" aria-label="Void a gift">
      <span className="ax-label">Void a gift</span>
      <p className="ax-note">For an unused gift that should not work any more, for example one bought by mistake. Gifts are not refunded through the app.</p>
      <div className="ax-form-section">
        <label className="ax-form-row">
          <span>Gift code</span>
          <input value={code} autoComplete="off" maxLength={40} placeholder="GW…" disabled={busy} onChange={(e) => { setCode(e.target.value); setConfirming(false); setDone(null); setError(null); }} />
        </label>
        <label className="ax-form-row">
          <span>Reason</span>
          <input value={reason} maxLength={300} placeholder="Why this gift is being voided" disabled={busy} onChange={(e) => { setReason(e.target.value); setConfirming(false); }} />
        </label>
        {code && !normalised ? <p className="ax-note" role="alert">Enter GW followed by 8 code characters, without 0, 1, I or O.</p> : null}
        {confirming ? (
          <div className="ax-confirm-panel" role="group" aria-label="Confirm void">
            <span>Void this gift for good? This cannot be undone.</span>
            <div className="ax-confirm-buttons">
              <button type="button" className="ax-button ax-button--danger" disabled={busy} onClick={() => void submit()}>{busy ? "Voiding" : "Void gift"}</button>
              <button type="button" className="ax-button" disabled={busy} onClick={() => setConfirming(false)}>Keep it</button>
            </div>
          </div>
        ) : (
          <button type="button" className="ax-button ax-button--danger" disabled={busy || !normalised || !reason.trim()} onClick={() => setConfirming(true)}>Void gift</button>
        )}
        {error ? <p className="ax-status-msg ax-status-msg--warn" role="alert">{error}</p> : null}
        {done ? <p className="ax-status-msg" role="status">{done}</p> : null}
      </div>
    </section>
  );
}
