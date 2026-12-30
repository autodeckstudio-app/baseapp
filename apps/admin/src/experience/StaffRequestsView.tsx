"use client";

// Questions the team asked the office. Only a yes to "pay later" changes anything on a car.
import { useState } from "react";
import { isPayLaterRequest, isStaffProblem, PAY_LATER_PREFIX, staffProblemText } from "@autodeck/core";
import { formatPaise } from "../lib/format";
import { DECISION_NOTE, STATUS_WORDS, targetLink, type OfficeRequestRow } from "../lib/office-request-rules";
import { Chips } from "./floor-view";
import { Named, Note, Row, Rows } from "./office-kit";
import { SidePanel } from "./SidePanel";
import { Said, useSaving } from "./use-saving";

/** The car a question is about, as read now: whose it is and what is still to pay. */
export type AskedCar = { car: string; who: string; duePaise: number };
type Decide = (r: OfficeRequestRow, yes: boolean, note: string) => Promise<unknown>;
type Show = "pending" | "decided" | "all";
const ABOUT = { job: "About a car", booking: "About a booking", pickup_request: "About a pickup", none: "A question" } as const;
const titleOf = (r: OfficeRequestRow) => (isStaffProblem(r) ? "Problem reported" : isPayLaterRequest(r) ? "Can they pay later?" : ABOUT[r.targetType] ?? "A question");
const wordsOf = (r: OfficeRequestRow) => (isStaffProblem(r) ? staffProblemText(r.reason) : isPayLaterRequest(r) ? r.reason.slice(PAY_LATER_PREFIX.length).trim() : r.reason);
const carLine = (c: AskedCar | undefined) => [c?.car, c?.who].filter(Boolean).join(", ");
const endOf = (r: OfficeRequestRow) => (r.status === "pending" ? "Answer" : isStaffProblem(r) ? "Seen" : STATUS_WORDS[r.status] ?? r.status);

export function RequestPanel({ row: r, car, open, onClose, decide }: { row: OfficeRequestRow | null; car?: AskedCar | undefined; open: boolean; onClose: () => void; decide: Decide }) {
  const [note, setNote] = useState("");
  const { busy, said, run } = useSaving();
  if (!r) return null;
  const problem = isStaffProblem(r), later = isPayLaterRequest(r), waiting = r.status === "pending", link = targetLink(r);
  const due = later && car?.duePaise ? formatPaise(car.duePaise) : null;
  const answer = (yes: boolean) => { if (!busy) void run(() => decide(r, yes, note.trim()), problem ? "Marked as seen." : later && yes ? "They can take the car. The money waits in Payments." : "The team can see your answer."); };
  return (
    <SidePanel open={open} title={titleOf(r)} sub={waiting ? "Waiting for you" : endOf(r)} onClose={onClose}
      foot={waiting ? <button type="button" className="of-go" disabled={busy} onClick={() => answer(true)}>{busy ? "Saving" : problem ? "I have seen it" : later ? (due ? `Yes, ${due} later` : "Yes, pay later") : "Yes"}</button> : null}>
      {carLine(car) ? <Rows><Row title={car!.car} sub={car!.who} end={due ? `${due} to pay` : ""} /></Rows> : null}
      <Note title={wordsOf(r) || "No words"}>{typeof r.amountPaise === "number" ? `They wrote ${formatPaise(r.amountPaise)}. This answer does not charge or refund it.` : later && waiting ? "The car goes home. The money waits in Payments until it is paid." : ""}</Note>
      {waiting ? <Named name="Note for the team"><input className="of-field" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} /></Named> : r.responseNote ? <Note title="Your note">{r.responseNote}</Note> : null}
      <Said said={said} />
      {link || (waiting && !problem) ? (
        <Rows>
          {link ? <Row href={link.href} title={r.targetType === "pickup_request" ? "Pickups" : r.targetType === "booking" ? "This booking" : "This car"} end="Open" /> : null}
          {waiting && !problem ? <Row onPress={() => answer(false)} title="Not this time" end="Say no" /> : null}
        </Rows>
      ) : null}
      {waiting && !problem && !later ? <p className="of-soft">{DECISION_NOTE}</p> : null}
    </SidePanel>
  );
}

export function StaffRequestsView({ rows, cars = {}, error, decide }: { rows: OfficeRequestRow[] | null; /** By job id. */ cars?: Record<string, AskedCar>; error: string; decide: Decide }) {
  const [show, setShow] = useState<Show>("pending");
  const [at, setAt] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const shown = (rows ?? []).filter((r) => show === "all" || (show === "pending") === (r.status === "pending")), picked = rows?.find((r) => r.id === at) ?? null;
  return (
    <div className="of-page">
      <h1 className="of-only-read">Staff requests</h1>
      <div className="of-tools-row"><Chips label="Show" value={show} options={[["pending", "To answer"], ["decided", "Answered"], ["all", "All"]]} onPick={setShow} /></div>
      {error ? <p role="alert" className="of-error">{error}</p> : !rows ? <p role="status" className="of-soft">Loading</p>
        : shown.length ? <Rows>{shown.map((r) => <Row key={r.id} onPress={() => { setAt(r.id); setOpen(true); }} title={titleOf(r)} sub={[carLine(cars[r.targetId ?? ""]), wordsOf(r)].filter(Boolean).join(". ")} end={endOf(r)} tone={r.status === "pending" ? "go" : r.status === "rejected" ? "late" : "ok"} />)}</Rows>
        : <Note title={show === "pending" ? "The team is not waiting for you" : "None here"}>{show === "pending" ? "Their questions show up here." : ""}</Note>}
      <RequestPanel key={at ?? ""} row={picked} car={cars[picked?.targetId ?? ""]} open={open && !!picked} onClose={() => setOpen(false)} decide={decide} />
    </div>
  );
}
