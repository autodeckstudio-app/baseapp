"use client";
import React, { useState } from "react";
import { normaliseGiftCode } from "@autodeck/core";
import { Sec } from "./office-kit";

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
        setDone(`Gift ending ${outcome.tail} is stopped. It can no longer be used.`);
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
    <Sec title="Stop a gift">
      <div className="of-write">
        <input className="of-field" aria-label="Code of the gift to stop" value={code} autoComplete="off" maxLength={40} placeholder="GW-XXXX-XXXX" disabled={busy} onChange={(e) => { setCode(e.target.value); setConfirming(false); setDone(null); setError(null); }} />
        <input className="of-field" aria-label="Why stop it" value={reason} maxLength={300} placeholder="Why stop it?" disabled={busy} onChange={(e) => { setReason(e.target.value); setConfirming(false); }} />
        <p className="of-soft">Only for an unused gift, such as one bought by mistake. No money goes back through the app.</p>
        {code && !normalised ? <p className="of-soft" role="alert">Enter GW followed by 8 code characters, without 0, 1, I or O.</p> : null}
        {confirming ? (
          <div className="of-answer" role="group" aria-label="Confirm">
            <b>Stop this gift for good? This cannot be undone.</b>
            <div className="of-pair">
              <button type="button" className="of-btn" disabled={busy} onClick={() => setConfirming(false)}>Keep it</button>
              <button type="button" className="of-go" disabled={busy} onClick={() => void submit()}>{busy ? "Saving" : "Yes, stop it"}</button>
            </div>
          </div>
        ) : <button type="button" className="of-btn" disabled={busy || !normalised || !reason.trim()} onClick={() => setConfirming(true)}>Stop this gift</button>}
        {error ? <p className="of-error" role="alert">{error}</p> : null}
        {done ? <p className="of-ok" role="status">{done}</p> : null}
      </div>
    </Sec>
  );
}
