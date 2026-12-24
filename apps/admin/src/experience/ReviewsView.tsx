"use client";

import { useState } from "react";
import { formatDate } from "../lib/format";
import type { ReviewRow } from "../lib/office-queues";
import { Note, Reach, Row, Rows } from "./office-kit";
import { firstName, reviewOrder, reviewSummary } from "./reviews";
import { SidePanel } from "./SidePanel";
import { Said, useSaving } from "./use-saving";

type Person = { name: string; phone: string };
const stars = (n: number) => <span className="of-stars" role="img" aria-label={`${n} of 5`}>{"★★★★★".slice(0, n)}<i>{"★★★★★".slice(n)}</i></span>;

/** The customer sees the reply on their visit and gets an alert. */
export function ReviewPanel({ row: r, person, open, onClose, reply }: { row: ReviewRow | null; person: Person | undefined; open: boolean; onClose: () => void; reply: (id: string, text: string) => Promise<unknown> }) {
  const [text, setText] = useState(r?.officeReply?.text ?? "");
  const { busy, said, run } = useSaving();
  if (!r) return null;
  const visit = r.bookingId ? `/bookings/${r.bookingId}` : r.jobId ? `/jobs/${r.jobId}` : null, ok = text.trim().length >= 2 && text.trim() !== r.officeReply?.text;
  return (
    <SidePanel open={open} title={person?.name || "Customer"} sub={`${r.rating} of 5, ${formatDate(r.createdAt)}`} onClose={onClose}
      foot={<button type="button" className="of-go" disabled={busy || !ok} onClick={() => void run(() => reply(r.id, text.trim()), "Sent. They see it on their visit.")}>{busy ? "Sending" : r.officeReply ? "Change the reply" : "Send reply"}</button>}>
      {person?.phone ? <Reach phone={person.phone} name={person.name || "the customer"} /> : null}
      <Note title={r.comment || "No words, only the rating"} />
      <textarea className="of-field" rows={4} maxLength={500} aria-label="Your reply" placeholder={`Write to ${firstName(person?.name) ?? "the customer"}`} value={text} onChange={(e) => setText(e.target.value)} />
      <Said said={said} />
      {visit ? <Rows><Row href={visit} title="This visit" sub="What was done, who did it" end="Open" /></Rows> : null}
    </SidePanel>
  );
}

export function ReviewsView({ rows, error, people, reply }: { rows: ReviewRow[] | null; error: string; people: Record<string, Person>; reply: (id: string, text: string) => Promise<unknown> }) {
  const [at, setAt] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const all = rows ?? [], picked = all.find((r) => r.id === at) ?? null, summary = reviewSummary(all);
  return (
    <div className="of-page">
      <h1 className="of-only-read">Reviews</h1>
      {summary ? <p className="of-soft">{summary}</p> : null}
      {error ? <p role="alert" className="of-error">{error}</p> : !rows ? <p role="status" className="of-soft">Loading</p> : !all.length ? <Note title="No reviews yet">They show up after a customer collects the car.</Note> : null}
      {all.length ? <Rows>{reviewOrder(all).map((r) => (
        <Row key={r.id} onPress={() => { setAt(r.id); setOpen(true); }} pic={stars(r.rating)} title={(r.customerId && people[r.customerId]?.name) || "Customer"} sub={r.comment || formatDate(r.createdAt)} end={r.officeReply ? "Replied" : "Reply"} tone={r.officeReply ? "ok" : r.rating <= 3 ? "go" : "act"} />
      ))}</Rows> : null}
      <ReviewPanel key={at ?? ""} row={picked} person={picked?.customerId ? people[picked.customerId] : undefined} open={open && !!picked} onClose={() => setOpen(false)} reply={reply} />
    </div>
  );
}
