"use client";

// One pickup or drop: agree the time and fee on a call, write it here, close it when the car is moved.
import { useState, type ReactNode } from "react";
import { PICKUP_FREE_ROAD_METERS, PICKUP_ROAD_RATE_PER_KM_PAISE, type retainedTransportLabel } from "@autodeck/core";
import { RetainedTransportActions } from "../components/RetainedTransportActions";
import { formatPaise } from "../lib/format";
import { doneLegLines, outstandingLegNote } from "../lib/pickup-leg-display";
import type { PickupRequestRow } from "../lib/pickup-service";
import { Named, Note, Row, Rows } from "./office-kit";
import { SidePanel } from "./SidePanel";
import { Said, useSaving } from "./use-saving";

export type PickupStatus = PickupRequestRow["status"];
export const PICKUP_KIND = { pickup: "Pick up", drop: "Drop back", both: "Pick up and drop back" } as const;
/** What the visit's booking and the journey record say about a request. Locked: nothing can be answered here. */
export type PickupState = { actionable: boolean; note: string | null; locked?: boolean; retained: Parameters<typeof retainedTransportLabel>[0] | null };
export type PickupAnswer = { status: PickupStatus; note: string; agreed: { agreedPickupAt?: string; agreedDropAt?: string }; feePaise?: number };

export function formatAgreed(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}, ${d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true })}`;
}

type Form = { pickup: string; drop: string; fee: string; note: string };
/** Yes needs the time agreed on the call, and a fee when the customer shared no location. */
export function pickupYes(r: PickupRequestRow, f: Form): PickupAnswer | { error: string } {
  const agreed: PickupAnswer["agreed"] = {};
  if (r.kind !== "drop") { if (!f.pickup.trim()) return { error: "Choose the pickup time you agreed on the call." }; agreed.agreedPickupAt = f.pickup.trim(); }
  if (r.kind !== "pickup") { if (!f.drop.trim()) return { error: "Choose the drop time you agreed on the call." }; agreed.agreedDropAt = f.drop.trim(); }
  const fee = f.fee.trim();
  if ((r.feePaise === null || r.feePaise === undefined) && fee !== "") {
    const n = Math.round(Number(fee) * 100);
    if (!Number.isFinite(n) || n < 0 || n > 100000) return { error: "Write the fee in rupees, up to 1,000." };
    return { status: "CONFIRMED", note: f.note, agreed, feePaise: n };
  }
  return { status: "CONFIRMED", note: f.note, agreed };
}

const feeLine = (r: PickupRequestRow, kept: boolean) => {
  if (typeof r.feePaise !== "number") return { fee: "Not known yet", sub: "No location shared. Ask on the call" };
  const taken = r.feePaise > 0 && (r.status === "CONFIRMED" || r.status === "DONE");
  return { fee: r.feePaise === 0 ? "Free" : formatPaise(r.feePaise), sub: [typeof r.distanceKm === "number" ? `${r.distanceKm} km by road` : "", !kept && taken && r.feeBilled ? "On the bill" : ""].filter(Boolean).join(", "), missed: !kept && taken && !r.feeBilled };
};

export function PickupPanel({ row: r, state, car, open, onClose, reach, scope, save }: { row: PickupRequestRow | null; state: PickupState; car: string; open: boolean; onClose: () => void; reach?: ReactNode; scope: string; save: (r: PickupRequestRow, a: PickupAnswer) => Promise<unknown> }) {
  const [f, setF] = useState<Form>({ pickup: "", drop: "", fee: "", note: r?.staffNote ?? "" });
  const [problem, setProblem] = useState("");
  const { busy, said, run } = useSaving();
  if (!r) return null;
  const kept = state.retained, live = !kept && !state.locked && (r.status === "REQUESTED" || r.status === "CONFIRMED"), fee = feeLine(r, !!kept);
  const answer = (a: PickupAnswer | { error: string }, done: string) => { if (busy) return; if ("error" in a) { setProblem(a.error); return; } setProblem(""); void run(() => save(r, a), done); };
  const plain = (status: PickupStatus): PickupAnswer => ({ status, note: f.note, agreed: {} });
  const askedPickup = r.requestedPickupTime || r.preferredTime;
  const agreed = r.status !== "REQUESTED";
  const legs = doneLegLines(r, formatAgreed), left = kept ? null : outstandingLegNote(r);
  const times = [
    ...(r.kind !== "drop" && askedPickup ? [["Pickup asked", askedPickup]] : []), ...(r.kind !== "pickup" && r.requestedDropTime ? [["Drop asked", r.requestedDropTime]] : []),
    ...(agreed && !kept?.unusedLegs.includes("pickup") && r.agreedPickupAt ? [["Pickup agreed", formatAgreed(r.agreedPickupAt)]] : []), ...(agreed && !kept?.unusedLegs.includes("drop") && r.agreedDropAt ? [["Drop agreed", formatAgreed(r.agreedDropAt)]] : []),
    ...legs,
  ] as [string, string][];
  return (
    <SidePanel open={open} title={PICKUP_KIND[r.kind]} sub={car} onClose={onClose}
      foot={!live ? null : r.status === "REQUESTED"
        ? <button type="button" className="of-go" disabled={busy || !state.actionable} onClick={() => answer(pickupYes(r, f), "Planned. They are told in the app.")}>{busy ? "Saving" : "Yes, we will come"}</button>
        : <button type="button" className="of-go" disabled={busy || !state.actionable} onClick={() => answer(plain("DONE"), "Done.")}>{busy ? "Saving" : "The car is moved"}</button>}>
      {reach}
      {state.note ? <Note title="Look at the booking first">{state.note}</Note> : null}
      <Note title="Address">{r.address}</Note>
      <Rows>
        {times.map(([k, v]) => <Row key={k} title={k} end={v} tone="plain" />)}
        <Row title={kept ? "Original quote" : "Fee"} sub={fee.sub} end={fee.fee} tone="plain" />
      </Rows>
      {fee.missed && (state.actionable || r.status === "DONE") ? <p className="of-error" role="note">This fee is not on the bill, which was already made or paid. Collect it before you go on.</p> : null}
      {left ? <p className="of-soft">{left}</p> : null}
      {live && r.status === "REQUESTED" ? (
        <div className="of-write of-write--wide">
          {r.kind !== "drop" ? <Named name="Pickup time you agreed"><input type="datetime-local" className="of-field" value={f.pickup} onChange={(e) => setF({ ...f, pickup: e.target.value })} /></Named> : null}
          {r.kind !== "pickup" ? <Named name="Drop time you agreed"><input type="datetime-local" className="of-field" value={f.drop} onChange={(e) => setF({ ...f, drop: e.target.value })} /></Named> : null}
          {typeof r.feePaise !== "number" ? <Named name="Fee in rupees" hint={`Free up to ${PICKUP_FREE_ROAD_METERS / 1000} km each way, then ₹${PICKUP_ROAD_RATE_PER_KM_PAISE / 100} a km`}><input className="of-field" inputMode="numeric" value={f.fee} onChange={(e) => setF({ ...f, fee: e.target.value })} /></Named> : null}
        </div>
      ) : null}
      {live ? <Named name="Note for the customer"><input className="of-field" maxLength={300} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Named> : r.staffNote ? <Note title="Note for the customer">{r.staffNote}</Note> : null}
      {problem ? <p role="alert" className="of-error">{problem}</p> : null}
      <Said said={said} />
      {kept?.placement === "active" ? <RetainedTransportActions key={scope + JSON.stringify(kept)} requestId={r.id} /> : null}
      <Rows>
        <Row href={`/bookings/${r.bookingId}`} title="This visit" sub="Car, customer, bill" end="Open" />
        {live ? <Row onPress={() => answer(plain("DECLINED"), "They are told we cannot come.")} title="We cannot do this one" end="Say no" /> : null}
      </Rows>
    </SidePanel>
  );
}
