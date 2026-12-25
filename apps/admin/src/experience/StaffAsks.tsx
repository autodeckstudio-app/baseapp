"use client";

// What the team is waiting for: days off and extra time. Each is answered where it stands.
import { useState } from "react";
import { timeText, type StaffAsk } from "@autodeck/core";
import { formatDayLong } from "../lib/format";
import { Row, Rows, Sec } from "./office-kit";
import { TimePick } from "./staff-fields";
import { Said, useSaving } from "./use-saving";

export interface AskAnswers {
  leave: (id: string, answer: "paid" | "unpaid" | "declined") => Promise<unknown>;
  overtime: (employeeId: string, date: string, yes: boolean, minutes: number) => Promise<unknown>;
}
const keyOf = (a: StaffAsk) => (a.kind === "leave" ? a.id : `${a.employeeId}${a.date}`);

export function StaffAsks({ asks, answer }: { asks: readonly StaffAsk[]; answer: AskAnswers }) {
  const { busy, said, run } = useSaving();
  const [open, setOpen] = useState<string | null>(null);
  const done = (work: () => Promise<unknown>, words: string) => { if (!busy) void run(work, words).then((ok) => { if (ok) setOpen(null); }); };
  if (!asks.length) return said ? <Said said={said} /> : null;
  return (
    <Sec title="Waiting for your answer">
      <Said said={said} />
      <Rows>{asks.map((a) => (
        <div key={keyOf(a)}>
          <Row title={a.kind === "leave" ? `${a.name}, time off` : `${a.name}, ${timeText(a.minutes)} extra`} sub={[a.kind === "leave" ? [...new Set([a.from, a.to])].map(formatDayLong).join(" to ") : formatDayLong(a.date), a.note].filter(Boolean).join(". ")} end={open === keyOf(a) ? "Close" : "Answer"} tone="act" onPress={() => setOpen(open === keyOf(a) ? null : keyOf(a))} />
          {open !== keyOf(a) ? null : a.kind === "leave" ? (
            <div className="of-in of-answer">
              <button type="button" className="of-go" disabled={busy} onClick={() => done(() => answer.leave(a.id, "paid"), `${a.name} knows: yes, paid.`)}>Yes, paid</button>
              <div className="of-price-time">
                <button type="button" className="of-btn" disabled={busy} onClick={() => done(() => answer.leave(a.id, "unpaid"), `${a.name} knows: yes, not paid.`)}>Yes, not paid</button>
                <button type="button" className="of-btn" disabled={busy} onClick={() => done(() => answer.leave(a.id, "declined"), `${a.name} knows: no.`)}>No</button>
              </div>
            </div>
          ) : <OvertimeAnswer minutes={a.minutes} busy={busy} onAnswer={(yes, m) => done(() => answer.overtime(a.employeeId, a.date, yes, m), yes ? `${timeText(m)} is added to ${a.name}'s pay.` : `${a.name} knows: no.`)} />}
        </div>
      ))}</Rows>
    </Sec>
  );
}

/** Yes or no to extra time, with the time open to change. */
export function OvertimeAnswer({ minutes, busy, onAnswer }: { minutes: number; busy: boolean; onAnswer: (yes: boolean, minutes: number) => void }) {
  const [m, setM] = useState(minutes);
  return (
    <div className="of-in of-answer">
      <div className="of-price-time"><TimePick value={m} disabled={busy} onPick={setM} /><button type="button" className="of-btn" disabled={busy} onClick={() => onAnswer(false, m)}>No</button></div>
      <button type="button" className="of-go" disabled={busy} onClick={() => onAnswer(true, m)}>{`Yes, pay ${timeText(m)}`}</button>
    </div>
  );
}
