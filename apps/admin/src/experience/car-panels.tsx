"use client";

// One car in the side panel: a visit in the studio, or a visit booked in the customer app that has not arrived.
import { useState } from "react";
import Link from "next/link";
import { carLead, carLook, intakeOfferLine, intakeStateLabel, isPricing, STEP_NOW, todayCar, visitHomeOn, visitReadyAt, vehicleSnapshotLabel, visitServiceLabel, VISIT_WINDOW_LABEL, type VehicleSnapshot, type VisitCar, type VisitIntakeHistoryRow, type VisitIntakeOfficeRow, type VisitIntakeRead, type VisitQuoteStatus, type VisitRequestRead } from "@autodeck/core";
import { carName, visitCarName, workName } from "../lib/office-board";
import { cancelVisitForCustomer, getVisitPhotoUrl, markVisitNoShow } from "../lib/office-queues";
import { formatDate, formatDateTime, formatDayLong, formatPaise, formatPlate } from "../lib/format";
import { CarPic, Note, Reach, Row, Rows, Sec } from "./office-kit";
import { OfficeAnswer } from "./office-answer";
import { WritePrice } from "./write-price";
import { manageVisitIntake, readVisitIntakeHistory } from "../lib/visit-intake-service";
import { Said, useSaving } from "./use-saving";
import { SidePanel } from "./SidePanel";

export type PanelJob = { job: VisitCar; quote: VisitQuoteStatus; customer: { name: string; phone: string } | null; bay: string | undefined; /** Said in place of paid or not paid, e.g. covered by a plan. */ covered?: string | null };
export function JobPanel({ at, open, now, onClose }: { at: PanelJob | null; open: boolean; now: number; onClose: () => void }) {
  if (!at) return null;
  const { job, quote, customer, bay, covered } = at;
  const t = todayCar(job, quote, now);
  const plate = job.vehicleSnapshot?.registrationNumber;
  const many = job.parts.length > 1;
  const cancelled = job.status === "CANCELLED";
  // Until the price is agreed there is no bill and no ready time yet.
  const agreed = !isPricing(t.step);
  const home = visitHomeOn(job);
  const paid = job.paymentStatus === "paid";
  const who = [...new Set(job.parts.flatMap((p) => carLead(p)?.name ?? []))].join(", ");
  return (
    <SidePanel open={open} title={carName(job)} sub={[plate ? formatPlate(plate) : "", customer?.name ?? ""].filter(Boolean).join(", ")} onClose={onClose}
      foot={<Link className="of-go" href={`/jobs/${job.id}`}>Open this visit</Link>}>
      <div className="of-stand"><CarPic look={carLook(job.vehicleSnapshot)} view="three" /></div>
      <div className="of-card of-step">
        <span className="of-way"><b>{cancelled ? (job.priceStage === "over" ? "Free check done" : "Cancelled") : STEP_NOW[t.step]}</b><b data-late={t.late || undefined}>{cancelled ? "" : t.note}</b>{cancelled ? null : <u aria-hidden="true"><i style={{ transform: `scaleX(${t.progress})` }} /></u>}</span>
      </div>
      <Reach phone={customer?.phone} name={customer?.name ?? "the customer"} />
      <div className="of-card of-sum">
        {many
          ? job.parts.map((p) => <div key={p.id}><span>{workName(p)}</span><span>{visitServiceLabel(p.status)}</span></div>)
          : (job.lines ?? []).map((l) => <div key={l.serviceId}><span>{l.name}</span></div>)}
        <div className="of-sum-all"><span>{agreed ? "Bill, tax included" : "Price not agreed yet"}</span><b>{formatPaise(job.totalAmount)}</b></div>
        {agreed ? <div><span>{covered ?? (paid ? "Paid" : job.paymentStatus === "partial" ? "Part paid" : "Not paid yet")}</span></div> : null}
      </div>
      <Rows>
        <Row title={job.isWalkIn ? "Walked in" : "Booked for"} sub={formatDateTime(job.scheduledAt)} />
        {who || !cancelled ? <Row href={`/jobs/${job.id}`} title="Who has it" end={who || "Nobody yet"} tone={who ? "plain" : "act"} /> : null}
        {bay ? <Row title="Bay" end={bay} tone="plain" /> : null}
        {t.step === "done" || t.step === "give" || !agreed || cancelled ? null : <Row title={home ? "Goes home" : "Should be ready"} sub={home ? formatDayLong(home) : formatDateTime(visitReadyAt(job))} />}
        <Row href={`/customers/${job.customerId}`} title={customer?.name ?? "Customer"} sub="Calls, messages, bills" end="Open" />
        <Row href={`/vehicles?vehicle=${encodeURIComponent(job.vehicleId)}`} title="Car record" sub="Past work and papers" end="Open" />
      </Rows>
    </SidePanel>
  );
}

export function VisitPanel({ visit, car, open, onClose, onChanged }: { visit: VisitRequestRead | null; car: VehicleSnapshot | null; open: boolean; onClose: () => void; onChanged: (v: VisitRequestRead) => void }) {
  const [photo, setPhoto] = useState<{ id: string; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState<string | null>(null);
  const [error, setError] = useState("");
  if (!visit) return null;
  const v = visit;
  const shut = () => { setSure(null); setError(""); onClose(); };
  async function showPhoto() {
    setError("");
    try { setPhoto({ id: v.id, url: await getVisitPhotoUrl(v.id) }); } catch { setError("The photo could not load. Try again."); }
  }
  async function change(save: typeof markVisitNoShow) {
    setBusy(true); setError("");
    try { onChanged(await save(v)); setSure(null); } catch { setError("That was not saved. Refresh and try again."); } finally { setBusy(false); }
  }
  return (
    <SidePanel open={open} title={visitCarName(v, car)} sub={[car?.registrationNumber ? formatPlate(car.registrationNumber) : "", v.customerName ?? ""].filter(Boolean).join(", ")} onClose={shut}>
      <div className="of-stand"><CarPic look={carLook(car)} view="three" /></div>
      <Rows>
        <Row title={formatDayLong(v.day)} sub={VISIT_WINDOW_LABEL[v.window]} end={v.status === "no_show" ? "Did not come" : v.status === "withdrawn" ? "Cancelled" : v.status === "arrived" ? "Here" : ""} tone="late" />
        {v.lines.map((l) => <Row key={l.serviceId} title={l.name} {...(l.inspection ? { sub: "Free check-up first" } : {})} />)}
      </Rows>
      <Reach phone={v.customerPhone} name={v.customerName ?? "the customer"} />
      {v.problem ? <Note title="What the customer said">{v.problem}</Note> : null}
      {v.photo ? photo?.id === v.id ? <img className="of-photo" src={photo.url} alt="Sent by the customer" /> : <Rows><Row onPress={() => void showPhoto()} title="Photo from the customer" end="See" /></Rows> : null}
      {error ? <p role="alert" className="of-error">{error}</p> : null}
      {v.status === "expected" ? (
        <Sec title="Not coming?">
          <Rows>
            <Row onPress={() => { if (!busy) void change(markVisitNoShow); }} title="Did not come" sub="Frees the time" end={busy ? "Saving" : "Mark"} />
            {sure === v.id
              ? <Row onPress={() => { if (!busy) void change(cancelVisitForCustomer); }} title="Cancel this visit?" sub="It cannot be undone" end={busy ? "Saving" : "Yes, cancel"} tone="late" />
              : <Row onPress={() => setSure(v.id)} title="Customer called to cancel" sub="Frees the time" end="Cancel visit" />}
          </Rows>
        </Sec>
      ) : null}
    </SidePanel>
  );
}

/** A car here for several services, before the customer has said yes to the one price. */
export function IntakePanel({ intake, car, phone, open, now, onClose, onAnswered }: { intake: VisitIntakeRead | null; car: VehicleSnapshot | null; phone: string | null | undefined; open: boolean; now: number; onClose: () => void; onAnswered: (next: VisitIntakeRead) => void }) {
  const { busy, said, run } = useSaving();
  const [past, setPast] = useState<VisitIntakeHistoryRow[] | "failed" | null | undefined>(undefined);
  if (!intake) return null;
  const i = intake;
  const over = i.expiresAt !== null && Date.parse(i.expiresAt) <= now;
  const toPrice = i.status === "draft" || over;
  const asked = (i as Partial<VisitIntakeOfficeRow>).newQuoteRequestedAt;
  const showPast = () => { setPast(null); readVisitIntakeHistory({ studioId: i.studioId, customerId: i.customerId }).then((h) => setPast(h.estimates), () => setPast("failed")); };
  const close = () => { if (!busy) void run(async () => onAnswered(await manageVisitIntake({ intakeId: i.id, expectedRevision: i.revision, action: "cancel" })), "Closed."); };
  return (
    <SidePanel open={open} title={vehicleSnapshotLabel(car) || i.vehicleLabel || "Car"} sub={[car?.registrationNumber ? formatPlate(car.registrationNumber) : "", i.customerName ?? ""].filter(Boolean).join(", ")} onClose={onClose}>
      <div className="of-stand"><CarPic look={carLook(car)} view="three" /></div>
      <Reach phone={phone} name={i.customerName ?? "the customer"} />
      <div className="of-card of-sum">
        {i.lines.map((l) => <div key={l.id}><span>{l.name}</span><span>{l.totalAmount === null ? "To price" : formatPaise(l.totalAmount)}</span></div>)}
        <div className="of-sum-all"><span>{i.totalAmount === null ? "Price not written yet" : over ? "Price ran out" : "Waiting for a yes"}</span>{i.totalAmount === null ? null : <b>{formatPaise(i.totalAmount)}</b>}</div>
      </div>
      {asked ? <Note title="They asked for a new price">{formatDateTime(asked)}</Note> : null}
      {toPrice ? <WritePrice key={`${i.id}:${i.revision}`} intake={i} over={over} onSent={onAnswered} /> : <OfficeAnswer key={`${i.id}:${i.revision}`} intake={i} onAnswered={onAnswered} />}
      <Said said={said} />
      <Rows>
        <Row href={`/customers/${i.customerId}`} title={i.customerName ?? "Customer"} sub="Calls, messages, bills" end="Open" />
        {past === undefined ? <Row onPress={showPast} title="Past prices" sub="Every price sent to them" end="Show" /> : null}
        <Row onPress={close} title="Not needed any more?" sub="Nothing is booked or charged" end="Close it" />
      </Rows>
      {past === "failed" ? <p role="alert" className="of-error">Past prices could not load. Try again.</p> : past === null ? <p role="status" className="of-soft">Loading</p> : past ? (past.length ? <Rows>{past.map((e) => <Row key={e.id} title={`${formatDate(e.createdAt)}, ${intakeStateLabel(e.status, e.expiresAt, now).toLowerCase()}`} sub={intakeOfferLine(e, formatPaise)} />)}</Rows> : <Note title="No other prices" />) : null}
    </SidePanel>
  );
}
