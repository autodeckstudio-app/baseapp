"use client";
// Customer not on the app: the office records their yes or no (phone, WhatsApp or at the counter). The server checks
// the exact price shown here and logs who answered, how and why.
import { useState } from "react";
import { httpsCallable } from "firebase/functions";
import type { Booking } from "@autodeck/core";
import { functions } from "../lib/firebase";
import { formatPaise } from "../lib/format";

const CHANNELS = { phone: "On the phone", whatsapp: "On WhatsApp", in_person: "At the counter" } as const;
type Channel = keyof typeof CHANNELS;

export function OfficeQuoteAnswer({ booking }: { booking: Booking }) {
  const [channel, setChannel] = useState<Channel>("phone");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  if (booking.quoteStatus !== "quoted") {
    const by = booking.quoteAnsweredByOffice;
    return <>{booking.quoteStatus === "declined" ? <p className="ax-note">Customer said no. The customer was told to collect the car. Once it is collected, cancel this booking below with no charge.</p> : null}{by ? <p className="ax-note">Answer recorded by the office ({CHANNELS[by.channel].toLowerCase()}): {by.note}</p> : null}</>;
  }

  async function answer(decision: "approved" | "declined") {
    if (note.trim().length < 3) { setMsg("Write who said it, for example: Rakesh said yes on a call at 4 pm."); return; }
    setBusy(true); setMsg(null);
    try {
      await httpsCallable(functions, "officeAnswerQuote")({ bookingId: booking.id, expectedTotalPaise: booking.totalAmount, expectedUpdatedAt: booking.updatedAt, decision, channel, note: note.trim() });
      setMsg(decision === "approved" ? "Saved. Staff can start the work." : "Saved. The customer is told to collect the car.");
    } catch (e) { setMsg(e instanceof Error && e.message ? e.message : "Not saved. Refresh and try again."); }
    finally { setBusy(false); }
  }
  return (
    <div className="ax-panel" style={{ marginTop: 12 }}>
      <strong>Customer not on the app?</strong>
      <p className="ax-note">Record their answer to the price of {formatPaise(booking.totalAmount)}.</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
        <select className="ax-input" value={channel} onChange={(e) => setChannel(e.target.value as Channel)}>{Object.entries(CHANNELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <input className="ax-input" style={{ flex: 1, minWidth: 200 }} maxLength={300} placeholder="Who said it and when" value={note} onChange={(e) => setNote(e.target.value)} />
        <button type="button" className="ax-button ax-button--primary" disabled={busy} onClick={() => void answer("approved")}>Customer said yes</button>
        <button type="button" className="ax-button" disabled={busy} onClick={() => void answer("declined")}>Customer said no</button>
      </div>
      {msg ? <p className="ax-note" role="status">{msg}</p> : null}
    </div>
  );
}
