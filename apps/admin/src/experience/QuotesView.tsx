"use client";

// Prices: what the office must price or check, what customers have to answer, and how each one ended.
import type { ReactNode } from "react";
import { priceEnded, type Booking, type QuotePhase } from "@autodeck/core";
import { formatDate, formatPaise, formatTime } from "../lib/format";
import type { GaragePriceRow } from "../lib/office-queues";
import type { ServiceQuote } from "../lib/quotes-service";
import { Chips } from "./floor-view";
import { sentAt } from "./garage-quotes";
import { Note, Row, Rows } from "./office-kit";
import { quoteCar, quoteWork } from "./quote-panels";

export type QuoteShow = "price" | "answer" | "checkup" | "yes" | "no";
export const QUOTE_PHASES: Record<QuoteShow, QuotePhase[]> = { price: ["requested", "inspection_completed"], answer: ["offered"], checkup: ["inspection_arrived", "inspection_confirmed", "inspection_requested"], yes: ["accepted", "visit_booked"], no: ["declined"] };
const EMPTY: Record<QuoteShow, [string, string]> = { price: ["No prices to send", "New questions show up here."], answer: ["Nobody has to answer", "Prices you send wait here."], checkup: ["No free check-ups", "Cars coming for a free check show here."], yes: ["No yes yet", ""], no: ["Nobody said no", ""] };

export type QuoteOpen = { kind: "garage" | "sent" | "service" | "asked"; id: string };
export function QuotesView(p: { show: QuoteShow; onShow: (s: QuoteShow) => void; garage: GaragePriceRow[] | null; sent: Booking[] | null; /** Bookings waiting for a first price. */ asked: Booking[] | null; carOf: (b: Booking) => string; quotes: ServiceQuote[] | null; more: boolean; onMore: () => void; error: ReactNode; onOpen: (o: QuoteOpen) => void }) {
  const garage = p.show === "price" ? p.garage : [], sent = p.show === "answer" ? p.sent : [], asked = p.show === "price" ? p.asked : [];
  const loading = !p.error && (!garage || !sent || !asked || !p.quotes);
  const rows = [
    ...(garage ?? []).map((r) => <Row key={r.draft.id} onPress={() => p.onOpen({ kind: "garage", id: r.draft.id })} title={r.car} sub={`Garage, ${formatPaise(r.subtotalPaise)}, ${sentAt(r.draft.submittedAt)}`} end="Check" tone="go" />),
    ...(asked ?? []).map((b) => <Row key={b.id} onPress={() => p.onOpen({ kind: "asked", id: b.id })} title={p.carOf(b)} sub={`Booked, ${formatDate(b.scheduledAt)}, ${formatTime(b.scheduledAt)}`} end="Price" tone="go" />),
    ...(sent ?? []).map((b) => <Row key={b.id} onPress={() => p.onOpen({ kind: "sent", id: b.id })} title={p.carOf(b)} sub={`Garage, ${formatPaise(b.totalAmount)}, ${sentAt(b.updatedAt)}`} end="Answer" />),
    ...(p.quotes ?? []).map((q) => (
      <Row key={q.id} onPress={() => p.onOpen({ kind: "service", id: q.id })} title={quoteCar(q)} sub={[quoteWork(q), q.customer?.name ?? "", q.offer ? formatPaise(q.offer.totalPaise) : ""].filter(Boolean).join(", ")}
        end={p.show === "price" ? (q.draft?.state === "with_office" ? "Check" : "Price") : priceEnded(q, Date.now()) ? "Ended" : p.show === "answer" ? "Answer" : p.show === "checkup" ? (q.phase === "inspection_arrived" ? "Here" : q.phase === "inspection_confirmed" ? "Coming" : "Not confirmed") : q.phase === "accepted" ? "Not booked yet" : q.phase === "visit_booked" ? "Booked" : "Open"} tone={p.show === "price" ? "go" : p.show === "yes" ? (q.phase === "accepted" ? "late" : "ok") : "act"} />
    )),
  ];
  return (
    <div className="of-page">
      <h1 className="of-only-read">Quotes</h1>
      <div className="of-tools-row"><Chips label="Show" value={p.show} options={[["price", "To price"], ["answer", "With customers"], ["checkup", "Check-ups"], ["yes", "Said yes"], ["no", "Said no"]]} onPick={p.onShow} /></div>
      {p.error ? <p className="of-error" role="alert">{p.error}</p> : null}
      {rows.length ? <Rows>{rows}</Rows> : loading ? <p className="of-soft" role="status">Loading</p> : p.error ? null : <Note title={EMPTY[p.show][0]}>{EMPTY[p.show][1]}</Note>}
      {p.more ? <button type="button" className="of-btn" onClick={p.onMore}>Show earlier</button> : null}
    </div>
  );
}
