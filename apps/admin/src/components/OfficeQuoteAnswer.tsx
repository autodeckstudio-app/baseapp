"use client";
// Customer not on the app: the office records their yes or no (phone, WhatsApp or at the counter). The server checks
// the exact price shown here and logs who answered, how and why.
import { useState } from "react";
import { QUOTE_CHANNEL_LABEL, type Booking } from "@autodeck/core";
import { AnswerCard } from "../experience/office-answer";
import { officeAnswerQuote } from "../lib/bookings-service";

export function OfficeQuoteAnswer({ booking }: { booking: Booking }) {
  const [msg, setMsg] = useState<string | null>(null);
  const by = booking.quoteAnsweredByOffice;
  return (
    <>
      {booking.quoteStatus === "quoted"
        ? <AnswerCard amount={booking.totalAmount} save={async (yes, channel, note) => { await officeAnswerQuote({ bookingId: booking.id, expectedTotalPaise: booking.totalAmount, expectedUpdatedAt: booking.updatedAt, decision: yes ? "approved" : "declined", channel, note }); setMsg(yes ? "Saved. The team can start." : "Saved. They are told to collect the car."); }} />
        : booking.quoteStatus === "declined" ? <p className="of-soft">They said no and were told to collect the car. Once it is collected, cancel this booking below.</p> : null}
      {booking.quoteStatus !== "quoted" && by ? <p className="of-soft">Answered {QUOTE_CHANNEL_LABEL[by.channel].toLowerCase()}{by.note && by.note !== QUOTE_CHANNEL_LABEL[by.channel] ? `: ${by.note}` : ""}</p> : null}
      {msg ? <p className="of-soft" role="status">{msg}</p> : null}
    </>
  );
}
