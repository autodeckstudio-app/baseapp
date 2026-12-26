"use client";

// A customer who is not in the app answers by phone, on WhatsApp or at the counter: the office records it.
import { useState } from "react";
import { QUOTE_CHANNEL_LABEL, type VisitIntakeRead } from "@autodeck/core";
import { answerVisitIntake, type AnswerChannel } from "../lib/visit-intake-service";
import { formatPaise } from "../lib/format";

/** Yes or no to one price, with who said it. `save` throws when it was not stored. */
export function AnswerCard({ amount, save }: { amount: number; save: (yes: boolean, channel: AnswerChannel, note: string) => Promise<unknown> }) {
  const [channel, setChannel] = useState<AnswerChannel>("phone");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  async function answer(yes: boolean) {
    if (busy) return;
    setBusy(true); setProblem("");
    // The server keeps who saved it and when; how they answered is the note.
    try { await save(yes, channel, QUOTE_CHANNEL_LABEL[channel]); }
    catch (e) { setProblem(e instanceof Error && e.message ? e.message : "That was not saved. Refresh and try again."); }
    finally { setBusy(false); }
  }
  return (
    <div className="of-card of-answer">
      <b>{`Did they answer ${formatPaise(amount)}?`}</b>
      <select className="of-field" aria-label="How they answered" value={channel} onChange={(e) => setChannel(e.target.value as AnswerChannel)}>
        {Object.entries(QUOTE_CHANNEL_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
      <div className="of-reach">
        <button type="button" disabled={busy} onClick={() => void answer(false)}>They said no</button>
        <button type="button" data-main disabled={busy} onClick={() => void answer(true)}>{busy ? "Saving" : "They said yes"}</button>
      </div>
      {problem ? <p role="alert" className="of-error">{problem}</p> : null}
    </div>
  );
}

export function OfficeAnswer({ intake, onAnswered }: { intake: VisitIntakeRead; onAnswered: (next: VisitIntakeRead) => void }) {
  if (intake.status !== "offered" || intake.totalAmount === null) return null;
  return <AnswerCard amount={intake.totalAmount} save={async (yes, channel, note) => onAnswered(await answerVisitIntake(intake, yes ? "accepted" : "declined", channel, note))} />;
}
