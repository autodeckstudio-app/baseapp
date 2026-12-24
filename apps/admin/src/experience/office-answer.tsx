"use client";

// A customer who is not in the app answers by phone, on WhatsApp or at the counter: the office records it.
import { useState } from "react";
import { QUOTE_CHANNEL_LABEL, type VisitIntakeRead } from "@autodeck/core";
import { answerVisitIntake, type AnswerChannel } from "../lib/visit-intake-service";
import { formatPaise } from "../lib/format";

export function OfficeAnswer({ intake, onAnswered }: { intake: VisitIntakeRead; onAnswered: (next: VisitIntakeRead) => void }) {
  const [channel, setChannel] = useState<AnswerChannel>("phone");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  if (intake.status !== "offered" || intake.totalAmount === null) return null;
  async function answer(decision: "accepted" | "declined") {
    if (note.trim().length < 3) { setProblem("Write who said it and when."); return; }
    setBusy(true); setProblem("");
    try { onAnswered(await answerVisitIntake(intake, decision, channel, note.trim())); }
    catch (e) { setProblem(e instanceof Error && e.message ? e.message : "That was not saved. Refresh and try again."); }
    finally { setBusy(false); }
  }
  return (
    <div className="of-card of-answer">
      <b>{`Did they answer ${formatPaise(intake.totalAmount)}?`}</b>
      <select className="of-field" aria-label="How they answered" value={channel} onChange={(e) => setChannel(e.target.value as AnswerChannel)}>
        {Object.entries(QUOTE_CHANNEL_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
      <input className="of-field" aria-label="Who said it and when" placeholder="Who said it and when" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="of-reach">
        <button type="button" disabled={busy} onClick={() => void answer("declined")}>They said no</button>
        <button type="button" data-main disabled={busy} onClick={() => void answer("accepted")}>{busy ? "Saving" : "They said yes"}</button>
      </div>
      {problem ? <p role="alert" className="of-error">{problem}</p> : null}
    </div>
  );
}
