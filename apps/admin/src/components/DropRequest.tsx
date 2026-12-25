"use client";

// One quiet button that ends something in two taps: tap, then yes. Nothing to type.
import { useState } from "react";

/** `act` throws when it was not saved. */
export function DropRequest({ word, ask, yes, done, act }: { word: string; ask: string; yes: string; done: string; act: () => Promise<unknown> }) {
  const [step, setStep] = useState<"idle" | "ask" | "done">("idle");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  async function go() {
    if (busy) return;
    setBusy(true); setProblem("");
    try { await act(); setStep("done"); }
    catch (e) { setProblem(e instanceof Error && e.message ? e.message : "That was not saved. Refresh and try again."); }
    finally { setBusy(false); }
  }
  if (step === "done") return <p role="status" className="of-soft">{done}</p>;
  if (step === "idle") return <button type="button" className="of-btn of-btn--small of-drop" onClick={() => setStep("ask")}>{word}</button>;
  return (
    <div className="of-drop-ask" role="group" aria-label={word}>
      <p className="of-soft">{ask}</p>
      <div className="of-reach">
        <button type="button" disabled={busy} onClick={() => { setStep("idle"); setProblem(""); }}>Keep it</button>
        <button type="button" data-main disabled={busy} onClick={() => void go()}>{busy ? "Saving" : yes}</button>
      </div>
      {problem ? <p role="alert" className="of-error">{problem}</p> : null}
    </div>
  );
}

export const CANNOT_QUOTE = "The studio cannot take this work";
/** Says no to a price request that came with a booking. It leaves every list and the customer is told. */
export function DropPriceRequest({ bookingId, drop, onDone }: { bookingId: string; drop: (input: { bookingId: string; reason: string; feeAction: "waive" }) => Promise<unknown>; onDone?: () => void }) {
  return <DropRequest word="Say no" ask="The request closes and the customer is told." yes="Yes, say no" done="Closed. The customer is told." act={async () => { await drop({ bookingId, reason: CANNOT_QUOTE, feeAction: "waive" }); onDone?.(); }} />;
}
