"use client";
import { useState } from "react";
import { normaliseGiftCode } from "@autodeck/core";
import { Sec } from "./office-kit";

export type GiftChanged = { ok: true; text: string } | { ok: false; message: string };
type Change = (code: string) => Promise<GiftChanged>;

/** Change a gift by its code: 30 more days, or stop it for good (asks once more). The page supplies both; no gift id or buyer is ever shown here. */
export function GiftChange({ stop, more }: { stop: Change; more: Change }) {
  const [code, setCode] = useState("");
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<GiftChanged | null>(null);
  const good = normaliseGiftCode(code);

  async function run(change: Change) {
    if (busy || !good) return;
    setBusy(true); setSaid(null);
    try {
      const r = await change(good);
      setSaid(r);
      if (r.ok) setCode("");
    } finally { setBusy(false); setSure(false); }
  }

  return (
    <Sec title="Change a gift">
      <div className="of-write">
        <input className="of-field" aria-label="Code of the gift to change" value={code} autoComplete="off" maxLength={40} placeholder="GW-XXXX-XXXX" disabled={busy} onChange={(e) => { setCode(e.target.value); setSure(false); setSaid(null); }} />
        {code && !good ? <p className="of-soft" role="alert">Enter GW followed by 8 code characters, without 0, 1, I or O.</p> : null}
        {sure ? (
          <div className="of-answer" role="group" aria-label="Confirm">
            <b>Stop this gift for good? This cannot be undone.</b>
            <p className="of-soft">No money goes back through the app.</p>
            <div className="of-pair">
              <button type="button" className="of-btn" disabled={busy} onClick={() => setSure(false)}>Keep it</button>
              <button type="button" className="of-go" disabled={busy} onClick={() => void run(stop)}>{busy ? "Saving" : "Yes, stop it"}</button>
            </div>
          </div>
        ) : (
          <div className="of-pair">
            <button type="button" className="of-btn" disabled={busy || !good} onClick={() => setSure(true)}>Stop this gift</button>
            <button type="button" className="of-go" disabled={busy || !good} onClick={() => void run(more)}>{busy ? "Saving" : "Add 30 days"}</button>
          </div>
        )}
        {said ? said.ok ? <p className="of-ok" role="status">{said.text}</p> : <p className="of-error" role="alert">{said.message}</p> : null}
      </div>
    </Sec>
  );
}
