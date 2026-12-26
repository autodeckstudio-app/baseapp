"use client";

// Work we must order, for a customer the Office is with: half is taken now and it goes on the list to order.
import { useState } from "react";
import { BOOKING_RULES, orderPayment, type BookingRuleSet } from "@autodeck/core";
import { formatPaise } from "../lib/format";
import type { HalfPaid } from "../lib/orders-service";
import { Said, useSaving } from "./use-saving";

export function TakeHalf({ totalPaise, rules = BOOKING_RULES, take }: { totalPaise: number; rules?: BookingRuleSet; take: (method: HalfPaid) => Promise<unknown> }) {
  const [done, setDone] = useState(false);
  const { busy, said, run } = useSaving();
  const pay = orderPayment(totalPaise, rules);
  const go = (method: HalfPaid) => { if (!busy && !done) void run(() => take(method), "Saved. It is on the list to order.").then(setDone); };
  return (
    <div className="of-card of-answer">
      <b>{`Take ${formatPaise(pay.payNowPaise)} now`}</b>
      <p className="of-soft">{`${rules.orderPercent}% pays for the product. ${formatPaise(pay.balancePaise)} is paid before they take the car. They pick a time once it is here.`}</p>
      {done ? null : <div className="of-reach" role="group" aria-label="How they paid"><button type="button" disabled={busy} onClick={() => go("cash")}>Paid in cash</button><button type="button" disabled={busy} onClick={() => go("upi_manual")}>Paid by UPI</button></div>}
      <Said said={said} />
    </div>
  );
}
