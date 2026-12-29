"use client";

// One customer on one page: what is next, their cars, visits, bills, Club and messages.
// Anything that changes something opens in the side panel (customer-panels.tsx).
import { useState, type ReactNode } from "react";
import { orderWord } from "./booking-needs";
import { warrantyView, needsNewTime, noTimeYet, orderOnItsWay, toCollect, carLook, type AuditLog, type Booking, type Customer, type Invoice, type Membership, type Notification, type Payment, type Protection, type Service, type ServiceJob, type Vehicle, type Warranty } from "@autodeck/core";
import { customerServiceBalance } from "../lib/customer-money-summary";
import { formatDate, formatDateTime, formatPaise, formatPlate, studioToday } from "../lib/format";
import { methodLabel, statusLabel } from "../lib/status-label";
import { CarPanel, ClubPanel, DetailsPanel, FetchPanel, GiftPanel, MovePanel, PrivatePhotoRow, type CarActions, type ContactPatch, type PaidBy, type PickupAsk, type Plan, type Slot } from "./customer-panels";
import { billWord } from "./InvoicesView";
import { CarPic, Fold, Head, Note, Reach, Row, Rows, Sec, Way } from "./office-kit";
import { Said, useSaving } from "./use-saving";

export type { ContactPatch, NewCar, VehiclePatch } from "./customer-panels";
export interface CustomerData {
  customer: Customer;
  vehicles: Vehicle[];
  bookings: Booking[];
  jobs: ServiceJob[];
  memberships: Membership[];
  payments: Payment[];
  invoices: Invoice[];
  notifications: Notification[];
  audit: AuditLog[];
  warranties: Warranty[];
  protections: Array<Protection & { vehicleId: string }>;
}

/** Old notifications were stored with a broken rupee sign ("â ¹590"). Repair it for display. */
export function fixRupee(text?: string | null): string {
  if (!text) return "";
  return text.replace(/â[\u0080-\u00bf\s]{0,4}(?=\d)/g, "\u20b9");
}

type Props = CarActions & {
  d: CustomerData; services?: Service[]; plans?: Plan[] | undefined; archivedCars?: Vehicle[]; messages?: ReactNode;
  onBack: () => void; onBook?: (() => void) | undefined; onSave?: (patch: ContactPatch) => Promise<void>;
  onSellMembership?: ((planId: string, by: PaidBy, ref: string) => Promise<void>) | undefined; onUpgradeMembership?: ((planId: string, by: PaidBy, ref: string) => Promise<void>) | undefined;
  onSellGift?: ((by: "cash" | "bank_transfer", ref: string) => Promise<{ code: string; amountPaise: number }>) | undefined;
  onLoadSlots?: ((b: Booking) => Promise<Slot[]>) | undefined; onReschedule?: ((b: Booking, slot: Slot) => Promise<void>) | undefined; onRequestPickup?: ((b: Booking, a: PickupAsk) => Promise<void>) | undefined;
  onRestoreCar?: (vehicleId: string) => Promise<void>;
  onRemove?: (() => void) | undefined;
  /** They asked to delete their account: the day it is erased. */
  leavingOn?: string | null;
};
type Panel = { kind: "details" | "club" | "gift" } | { kind: "car"; car: Vehicle | null } | { kind: "move"; booking: Booking } | { kind: "fetch"; booking: Booking };
const SOME = 5, LOG = 30;

export function CustomerView(p: Props) {
  const { d } = p, c = d.customer, today = studioToday();
  const [panel, setPanel] = useState<{ n: number; at: Panel } | null>(null), [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  const back = useSaving();
  const show = (at: Panel) => { setPanel((was) => ({ n: (was?.n ?? 0) + 1, at })); setOpen(true); };
  const shell = { open, onClose: () => setOpen(false) };

  const serviceName = (id: string) => p.services?.find((s) => s.id === id)?.name ?? "Service";
  const carOf = (id: string, snap?: { registrationNumber?: string | null; make?: string | null; model?: string | null; color?: string | null } | null) => d.vehicles.find((x) => x.id === id) ?? snap ?? null;
  const carName = (v: { make?: string | null; model?: string | null } | null) => [v?.make, v?.model].filter(Boolean).join(" ") || "Car";
  const upcoming = d.bookings.filter((b) => ["PENDING", "CONFIRMED"].includes(b.status) && (Date.parse(b.scheduledAt) > Date.now() || noTimeYet(b) || needsNewTime(b))).sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  const next = new Set(upcoming.map((b) => b.id));
  // One row per visit: a booking that became a job shows once, as the job, and one still to come only under Coming up. Walk-ins are jobs with no booking.
  const asJob = new Set(d.jobs.map((j) => j.bookingId).filter(Boolean) as string[]);
  const line = (x: Booking | ServiceJob, href: string) => {
    const car = carOf(x.vehicleId, x.vehicleSnapshot);
    return { id: href, at: x.scheduledAt, status: x.status as string, amount: x.totalAmount, href, car, title: [serviceName(x.serviceId), ...(x.priceBreakdown?.addOns ?? []).map((a) => a.name)].join(" + ") };
  };
  const visits = [...d.bookings.filter((b) => !asJob.has(b.id) && !next.has(b.id)).map((b) => line(b, `/bookings/${b.id}`)), ...d.jobs.filter((j) => j.status !== "PENDING_VEHICLE" || !next.has(j.bookingId ?? "")).map((j) => line(j, `/jobs/${j.id}`))].sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""));
  const log = [
    ...d.audit.map((a) => ({ id: `a-${a.id}`, at: a.createdAt, title: statusLabel(a.action), body: "", who: statusLabel(a.performedByRole) })),
    ...d.notifications.map((n) => ({ id: `n-${n.id}`, at: n.createdAt, title: `Sent: ${fixRupee(n.title) || "message"}`, body: fixRupee(n.body), who: n.readAt ? "Read" : "Not read" })),
  ].sort((x, y) => (x.at < y.at ? 1 : -1));

  const paid = d.payments.filter((x) => x.status === "completed").reduce((s, x) => s + x.amount, 0);
  const due = customerServiceBalance(c, d.jobs, d.payments, d.invoices), done = d.jobs.filter((j) => j.status === "DELIVERED").length;
  // A car that is ready, or a visit with several services, has no numbered bill until it is paid. It shows here with what is left to pay.
  const billed = new Set(d.invoices.filter((i) => i.status !== "void").map((i) => i.jobId));
  const unpaid = toCollect(d.jobs.filter((j) => ["READY_FOR_DELIVERY", "DELIVERED"].includes(j.status) && !billed.has(j.id)).map((j) => ({ ...j, status: "DELIVERED" as const }))).entries;
  const active = d.memberships.find((m) => m.status === "active"), now = active ? p.plans?.find((x) => x.id === active.planId) : undefined;
  const plans = active ? (now ? (p.plans ?? []).filter((x) => x.priceInPaise > now.priceInPaise) : []) : p.plans ?? [];
  const sell = active ? p.onUpgradeMembership : p.onSellMembership;
  const at = panel?.at;
  const money = d.payments.map((x) => ({ id: x.id, at: x.createdAt, title: methodLabel(x.method), end: formatPaise(x.amount), ok: x.status === "completed", word: statusLabel(x.status) })).sort((a, b) => b.at.localeCompare(a.at));

  return (
    <div className="of-page">
      <Head title={c.name || "No name yet"} sub={[active ? `${statusLabel(active.tier)} member` : "", `Since ${formatDate(c.createdAt)}`].filter(Boolean).join(", ")} onBack={p.onBack}>{p.onBook ? <button type="button" className="of-go of-go--small" onClick={p.onBook}>Book a visit</button> : null}</Head>
      <div className="of-cols of-cols--flat">
        <div className="of-stack">
          {p.leavingOn ? <Note title="Asked to delete the account">Their details are erased on {formatDate(p.leavingOn)}. They can stop this in their app during the first 7 days.</Note> : null}
          <div className="of-facts-row">
            <div className="of-card"><b>{due.needsReview && !due.duePaise ? "Check" : formatPaise(due.duePaise)}</b><small>{due.needsReview ? `To pay, ${due.needsReview} to check` : "To pay"}</small></div>
            <div className="of-card"><b>{formatPaise(paid)}</b><small>Paid so far</small></div>
            <div className="of-card"><b>{done}</b><small>{done === 1 ? "Visit done" : "Visits done"}</small></div>
          </div>
          {upcoming.length ? (
            <Sec title="Coming up">
              {upcoming.map((b) => {
                const car = carOf(b.vehicleId, b.vehicleSnapshot);
                return (
                  <div key={b.id} className="of-card of-visit">
                    <Row href={`/bookings/${b.id}`} pic={<CarPic look={carLook(car)} />} title={orderWord(b) ?? (needsNewTime(b) ? "Needs a new time" : formatDateTime(b.scheduledAt))} sub={`${serviceName(b.serviceId)}, ${carName(car)}`} end="Open" />
                    {orderOnItsWay(b) || (noTimeYet(b) && b.status === "PENDING") ? null : <div className="of-reach">
                      {p.onLoadSlots && p.onReschedule ? <button type="button" onClick={() => show({ kind: "move", booking: b })}>{noTimeYet(b) ? "Pick a time" : "Change time"}</button> : null}
                      {p.onRequestPickup && !noTimeYet(b) ? <button type="button" onClick={() => show({ kind: "fetch", booking: b })}>Pickup</button> : null}
                    </div>}
                  </div>
                );
              })}
            </Sec>
          ) : null}
          <Sec title="Cars" end={p.onAddCar ? <button type="button" className="of-link" onClick={() => show({ kind: "car", car: null })}>Add a car</button> : null}>
            {d.vehicles.length ? <Rows>{d.vehicles.map((v) => <Row key={v.id} onPress={() => show({ kind: "car", car: v })} pic={<CarPic look={carLook(v)} />} title={carName(v)} sub={formatPlate(v.registrationNumber ?? "")} end="Open" />)}</Rows> : <Note title="No car yet" />}
          </Sec>
          <Sec title="Visits">
            {visits.length ? <Rows>{visits.slice(0, all ? undefined : SOME).map((v) => <Row key={v.id} href={v.href} title={v.title} sub={`${formatDate(v.at)}, ${carName(v.car)}${v.status === "DELIVERED" ? "" : `, ${statusLabel(v.status)}`}`} end={v.status === "CANCELLED" ? "Cancelled" : formatPaise(v.amount)} tone="plain" />)}</Rows> : <Note title="No visits yet" />}
            {visits.length > SOME && !all ? <div className="of-day"><button type="button" className="of-more" onClick={() => setAll(true)}>{`Show all ${visits.length}`}</button></div> : null}
          </Sec>
          <Sec title="Bills">
            {d.invoices.length || unpaid.length ? <Rows>{unpaid.map((b) => <Row key={b.key} href={`/jobs/${b.job.id}`} title={b.jobs.map((j) => serviceName(j.serviceId)).join(" + ")} sub={`${carName(carOf(b.job.vehicleId, b.job.vehicleSnapshot))}, not paid yet`} end={formatPaise(b.duePaise)} tone="plain" />)}{d.invoices.map((i) => <Row key={i.id} href={`/invoices/${i.id}`} title={i.invoiceNumber || "Draft bill"} sub={billWord(i)} end={formatPaise(i.total)} tone="plain" />)}</Rows> : <Note title="No bills yet" />}
          </Sec>
          {money.length ? <Fold title={`Payments, ${money.length}`}><Rows>{money.map((x) => <Row key={x.id} title={x.title} sub={formatDateTime(x.at) + (x.ok ? "" : `, ${x.word}`)} end={x.end} tone={x.ok ? "ok" : "plain"} />)}</Rows></Fold> : null}
        </div>
        <div className="of-stack">
          <Sec title="Reach them" end={p.onSave ? <button type="button" className="of-link" onClick={() => show({ kind: "details" })}>Edit</button> : null}>
            <div className="of-stack of-stack--close">
              <Reach phone={c.phone} name={c.name || "this customer"} />
              <Rows>
                <Row title="Mobile" end={c.phone || "Not given"} tone="plain" />
                <Row title="Email" end={c.email || "Not given"} tone="plain" />
                <Row title="Alerts on their phone" end={c.notificationPrefs?.push ? "On" : "Off"} tone="plain" />
                {c.licensePhotoUrl && p.onResolveDoc ? <PrivatePhotoRow title="Driving licence" open={() => p.onResolveDoc!({ kind: "licence", path: c.licensePhotoUrl as string })} /> : null}
              </Rows>
            </div>
          </Sec>
          {p.messages}
          <Sec title="Club">
            {d.memberships.length || sell && plans.length || p.onSellGift ? (
              <Rows>
                {d.memberships.map((m) => <div key={m.id} className="of-plan"><Way name={`${statusLabel(m.tier)}${m.status === "active" ? "" : `, ${statusLabel(m.status).toLowerCase()}`}`} end={`${Math.max(0, m.washesTotal - m.washesUsed)} washes left`} part={m.washesTotal ? 1 - m.washesUsed / m.washesTotal : 0} /><small>Ends {formatDate(m.endDate)}</small></div>)}
                {sell && plans.length ? <Row onPress={() => show({ kind: "club" })} title={active ? "Move to a bigger plan" : "Not a member"} sub={"Paid at the counter"} end={active ? "Change" : "Sell a plan"} /> : null}
                {p.onSellGift ? <Row onPress={() => show({ kind: "gift" })} title="Gift wash" sub="A code to give to someone" end="Sell" /> : null}
              </Rows>
            ) : <Note title="Not a member" />}
          </Sec>
          {d.warranties.length ? <Sec title="Warranties"><Rows>{d.warranties.map((w) => <Row key={w.id} title={w.serviceName} sub={warrantyView(w).covered} end={w.revokedAt ? "Cancelled" : w.endDate ? `Till ${formatDate(w.endDate)}` : `From ${formatDate(w.startDate)}`} tone="plain" />)}</Rows></Sec> : null}
          {p.archivedCars?.length && p.onRestoreCar ? (
            <Fold title={`Hidden cars, ${p.archivedCars.length}`}>
              <Rows>{p.archivedCars.map((v) => <Row key={v.id} onPress={() => { if (!back.busy) void back.run(() => p.onRestoreCar!(v.id), "The car is back."); }} title={carName(v)} sub={formatPlate(v.registrationNumber ?? "")} end="Bring back" />)}</Rows><Said said={back.said} />
            </Fold>
          ) : null}
          {log.length ? <Fold title="Everything that happened"><Rows>{log.slice(0, LOG).map((e) => <Row key={e.id} title={e.title} sub={[formatDateTime(e.at), e.body].filter(Boolean).join(". ")} end={e.who} tone="plain" />)}</Rows></Fold> : null}
          {p.onRemove ? <Rows><Row onPress={p.onRemove} title="Remove this customer" sub="You can bring them back" end="Remove" /></Rows> : null}
        </div>
      </div>
      {!at || !panel ? null : at.kind === "details" ? (p.onSave ? <DetailsPanel key={panel.n} {...shell} customer={c} onSave={p.onSave} /> : null)
        : at.kind === "car" ? <CarPanel key={panel.n} {...shell} car={at.car ? d.vehicles.find((v) => v.id === at.car?.id) ?? at.car : null} d={d} today={today} onAddCar={p.onAddCar} onSaveVehicle={p.onSaveVehicle} onArchiveCar={p.onArchiveCar} onUploadCarPhoto={p.onUploadCarPhoto} onResolveDoc={p.onResolveDoc} />
        : at.kind === "club" ? (sell ? <ClubPanel key={panel.n} {...shell} plans={plans} active={active} now={now} visits={d.jobs} onSell={sell} /> : null)
        : at.kind === "gift" ? (p.onSellGift ? <GiftPanel key={panel.n} {...shell} onSell={p.onSellGift} /> : null)
        : at.kind === "move" ? (p.onLoadSlots && p.onReschedule ? <MovePanel key={panel.n} {...shell} booking={at.booking} what={`${serviceName(at.booking.serviceId)}, ${carName(carOf(at.booking.vehicleId, at.booking.vehicleSnapshot))}`} onLoadSlots={p.onLoadSlots} onReschedule={p.onReschedule} /> : null)
        : at.kind === "fetch" && p.onRequestPickup ? <FetchPanel key={panel.n} {...shell} booking={at.booking} what={`${formatDateTime(at.booking.scheduledAt)}, ${carName(carOf(at.booking.vehicleId, at.booking.vehicleSnapshot))}`} onAsk={p.onRequestPickup} /> : null}
    </div>
  );
}
