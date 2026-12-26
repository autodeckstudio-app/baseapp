"use client";

// What can be changed on a customer's page: their details, a car, a visit's time, a pickup, a Club plan, a gift.
// Each opens in the side panel and saves one thing.
import { useEffect, useState } from "react";
import { carLook, planPriceToday, upgradePaysFullPrice, upgradePricePaise, type Booking, type Customer, type Membership, type ServiceJob, type Vehicle } from "@autodeck/core";
import { CarFields, carFieldsSize, type CarWords } from "../components/car-fields";
import { formatDateTime, formatPaise, formatPlate, formatTime } from "../lib/format";
import { CarPic, Named, Note, Row, Rows } from "./office-kit";
import { Chips } from "./floor-view";
import { SidePanel } from "./SidePanel";
import { Said, useSaving } from "./use-saving";
import { KIND_LABEL, expiryWords } from "./VehiclesView";
import type { CustomerData } from "./CustomerView";

export type CarSize = "hatchback" | "sedan" | "suv" | "luxury" | "commercial" | "van";
export interface NewCar { registrationNumber: string; make: string; model: string; year: number; color: string; category?: CarSize }
export type VehiclePatch = Partial<NewCar>;
export interface ContactPatch { name?: string; email?: string; phone?: string }
export type PaidBy = "cash" | "upi_manual" | "bank_transfer";
export type Plan = { id: string; name: string; priceInPaise: number; includedWashes: number; washServiceIds?: string[] };
export type Slot = { date: string; startTime: string; startAt: string };
export type PickupAsk = { kind: "pickup" | "drop" | "both"; address: string; note: string };
export type PrivatePhoto = { kind: "rc"; vehicleId: string; path: string } | { kind: "licence"; path: string };

type Shell = { open: boolean; onClose: () => void };

export function DetailsPanel({ customer: c, open, onClose, onSave }: Shell & { customer: Customer; onSave: (patch: ContactPatch) => Promise<void> }) {
  const [f, setF] = useState({ name: c.name ?? "", email: c.email ?? "", phone: "" });
  const { busy, said, run } = useSaving();
  const save = () => {
    const patch: ContactPatch = {
      ...(f.name.trim() && f.name.trim() !== c.name ? { name: f.name.trim() } : {}),
      ...(f.email.trim() !== (c.email ?? "") ? { email: f.email.trim() } : {}),
      ...(!c.phone && f.phone.trim() ? { phone: f.phone.trim() } : {}),
    };
    if (!Object.keys(patch).length) { onClose(); return; }
    void run(() => onSave(patch), "Saved.").then((ok) => { if (ok) onClose(); });
  };
  return (
    <SidePanel open={open} title="Their details" onClose={onClose} foot={<button type="button" className="of-go" disabled={busy} onClick={save}>{busy ? "Saving" : "Save"}</button>}>
      <div className="of-write">
        <Named name="Name"><input className="of-field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="off" /></Named>
        <Named name="Email"><input className="of-field" inputMode="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="off" /></Named>
        {c.phone ? <Named name="Mobile" hint="They sign in with this number, so it stays."><input className="of-field" value={c.phone} disabled /></Named>
          : <Named name="Mobile"><input className="of-field" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} autoComplete="off" /></Named>}
      </div>
      <Said said={said} />
    </SidePanel>
  );
}

type CarForm = CarWords & { reg: string; year: string };
const formOf = (v: Vehicle | null): CarForm => ({ reg: v?.registrationNumber ?? "", year: v?.year ? String(v.year) : "", make: v?.make ?? "", model: v?.model ?? "", color: v?.color ?? "", category: v?.category ?? "" });
/** The car to save, or what is still missing. A new car needs everything; a saved one only what is written. */
export function carToSave(f: CarForm, isNew: boolean): VehiclePatch | { error: string } {
  const year = f.year.trim() ? Number(f.year) : undefined, reg = f.reg.trim().toUpperCase().replace(/[\s-]+/g, "");
  if (isNew && (!reg || !f.make.trim() || !f.model.trim() || !f.color.trim() || year === undefined)) return { error: "Fill in plate, year, brand, model and colour." };
  if (year !== undefined && (!Number.isInteger(year) || year < 1980)) return { error: "Write the year like 2021." };
  const size = carFieldsSize(f);
  return {
    ...(reg ? { registrationNumber: reg } : {}), ...(f.make.trim() ? { make: f.make.trim() } : {}), ...(f.model.trim() ? { model: f.model.trim() } : {}),
    ...(year !== undefined ? { year } : {}), ...(f.color.trim() ? { color: f.color.trim() } : {}), ...(size ? { category: size as CarSize } : {}),
  };
}

export type CarActions = {
  onAddCar?: ((car: NewCar) => Promise<void>) | undefined; onSaveVehicle?: ((id: string, patch: VehiclePatch) => Promise<void>) | undefined; onArchiveCar?: ((id: string) => Promise<void>) | undefined;
  onUploadCarPhoto?: ((id: string, kind: "cover" | "rc", file: File) => Promise<void>) | undefined; onResolveDoc?: ((doc: PrivatePhoto) => Promise<string>) | undefined;
};
/** One car: its papers, photos and details. Without a car it adds a new one. */
export function CarPanel({ car: v, d, today, open, onClose, onAddCar, onSaveVehicle, onArchiveCar, onUploadCarPhoto, onResolveDoc }: Shell & CarActions & { car: Vehicle | null; d: CustomerData; today: string }) {
  const [f, setF] = useState(() => formOf(v));
  const [hiding, setHiding] = useState(false);
  const [problem, setProblem] = useState("");
  const { busy, said, run } = useSaving();
  const papers = v ? d.protections.filter((p) => p.vehicleId === v.id) : [], visits = v ? d.jobs.filter((j) => j.vehicleId === v.id && j.status === "DELIVERED").length : 0;
  const canWrite = v ? !!onSaveVehicle : !!onAddCar;
  const save = () => {
    if (busy) return;
    const next = carToSave(f, !v);
    if ("error" in next) { setProblem(next.error); return; }
    setProblem("");
    void run(async () => { if (v) await onSaveVehicle?.(v.id, next); else await onAddCar?.(next as NewCar); }, "Saved.").then((ok) => { if (ok) onClose(); });
  };
  const upload = (kind: "cover" | "rc", label: string) => v && onUploadCarPhoto ? <label className="of-btn of-file">{label}<input type="file" accept="image/jpeg,image/png,image/webp" aria-label={label} disabled={busy} onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void run(() => onUploadCarPhoto(v.id, kind, file), "Photo added."); }} /></label> : null;
  return (
    <SidePanel open={open} title={v ? [v.make, v.model].filter(Boolean).join(" ") || "Car" : "Add a car"} sub={v ? formatPlate(v.registrationNumber ?? "") : ""} onClose={onClose}
      foot={canWrite ? <button type="button" className="of-go" disabled={busy} onClick={save}>{busy ? "Saving" : v ? "Save car" : "Add car"}</button> : null}>
      <div className="of-stand"><CarPic look={carLook({ make: f.make, model: f.model, year: Number(f.year) || null, category: f.category, color: f.color })} view="three" /></div>
      <Said said={said} />
      {canWrite ? (
        <div className="of-write">
          <div className="of-pair">
            <Named name="Number plate"><input className="of-field" value={f.reg} onChange={(e) => setF({ ...f, reg: e.target.value })} /></Named>
            <Named name="Year"><input className="of-field" inputMode="numeric" value={f.year} onChange={(e) => setF({ ...f, year: e.target.value })} /></Named>
          </div>
          <CarFields car={f} onChange={(part) => setF((c) => ({ ...c, ...part }))} />
          {problem ? <p className="of-error" role="alert">{problem}</p> : null}
        </div>
      ) : null}
      {v ? (
        <>
          <Rows>
            <Row title="Visits done" end={String(visits)} tone="plain" />
            {papers.map((p) => { const e = expiryWords(p.expiryDate, today); return <Row key={p.id} href={`/vehicles?vehicle=${v.id}`} title={KIND_LABEL[p.kind]} end={e.text} tone={e.late ? "late" : "plain"} />; })}
            <Row href={`/vehicles?vehicle=${v.id}`} title="Papers" sub="Insurance, PUC, warranty" end="Open" />
            {v.rcPhotoUrl && onResolveDoc ? <PrivatePhotoRow title="RC photo" open={() => onResolveDoc({ kind: "rc", vehicleId: v.id, path: v.rcPhotoUrl as string })} /> : null}
          </Rows>
          {onUploadCarPhoto ? <div className="of-pair">{upload("cover", v.photoUrl ? "Change car photo" : "Add car photo")}{upload("rc", v.rcPhotoUrl ? "Change RC photo" : "Add RC photo")}</div> : null}
          {!onArchiveCar ? null : hiding ? (
            <div className="of-card of-write"><p>Hide this car? The customer no longer sees it. Old visits stay.</p>
              <div className="of-pair"><button type="button" className="of-btn" onClick={() => setHiding(false)}>Keep it</button><button type="button" className="of-btn of-btn--main" disabled={busy} onClick={() => void run(() => onArchiveCar(v.id), "Hidden.").then((ok) => { if (ok) onClose(); })}>Hide car</button></div>
            </div>
          ) : <Rows><Row onPress={() => setHiding(true)} title="Hide this car" sub="Sold, or added by mistake" end="Hide" /></Rows>}
        </>
      ) : null}
    </SidePanel>
  );
}

/** A photo only the office may see. Its link is made for this one look. */
export function PrivatePhotoRow({ title, open }: { title: string; open: () => Promise<string> }) {
  const [failed, setFailed] = useState(false);
  const show = () => {
    setFailed(false);
    const win = window.open("", "_blank");
    open().then((url) => { if (win) win.location.href = url; else window.location.href = url; }, () => { win?.close(); setFailed(true); });
  };
  return <Row onPress={show} title={title} {...(failed ? { sub: "Could not open. Try again" } : {})} end="See" />;
}

export function MovePanel({ booking: b, what, open, onClose, onLoadSlots, onReschedule }: Shell & { booking: Booking; what: string; onLoadSlots: (b: Booking) => Promise<Slot[]>; onReschedule: (b: Booking, s: Slot) => Promise<void> }) {
  const [slots, setSlots] = useState<Slot[] | null>(null), [day, setDay] = useState(""), [pick, setPick] = useState(""), [failed, setFailed] = useState("");
  const { busy, said, run } = useSaving();
  useEffect(() => {
    let live = true;
    onLoadSlots(b).then((s) => { if (live) { setSlots(s); setDay(s[0]?.date ?? ""); } }, (e) => { if (live) setFailed(e instanceof Error && e.message ? e.message : "Times could not load. Try again."); });
    return () => { live = false; };
    // One read when the panel opens; the callback is new on every render of the page.
  }, [b.id]);
  const days = [...new Set((slots ?? []).map((s) => s.date))], chosen = slots?.find((s) => s.startAt === pick);
  const dayName = (x: string) => new Date(`${x}T12:00:00+05:30`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
  return (
    <SidePanel open={open} title="Change the time" sub={what} onClose={onClose} foot={<button type="button" className="of-go" disabled={!chosen || busy} onClick={() => { if (chosen) void run(() => onReschedule(b, chosen), "Moved. The customer is told.").then((ok) => { if (ok) onClose(); }); }}>{busy ? "Moving" : chosen ? `Move to ${dayName(chosen.date)}, ${formatTime(chosen.startAt)}` : "Choose a time"}</button>}>
      <Rows><Row title="Now" end={formatDateTime(b.scheduledAt)} tone="plain" /></Rows>
      {failed ? <p className="of-error" role="alert">{failed}</p> : !slots ? <p className="of-soft" role="status">Loading</p> : !slots.length ? <Note title="No free time in the next two weeks" /> : (
        <>
          <Chips label="Day" value={day} options={days.map((x) => [x, dayName(x)] as const)} onPick={(x) => { setDay(x); setPick(""); }} />
          <div className="of-picks of-picks--wrap" role="group" aria-label="Time">{slots.filter((s) => s.date === day).map((s) => <button key={s.startAt} type="button" className="of-chip" aria-pressed={s.startAt === pick} onClick={() => setPick(s.startAt)}>{formatTime(s.startAt)}</button>)}</div>
        </>
      )}
      <Said said={said} />
    </SidePanel>
  );
}

const FETCH = [["both", "Both ways"], ["pickup", "Pick up"], ["drop", "Drop back"]] as const;
export function FetchPanel({ booking: b, what, open, onClose, onAsk }: Shell & { booking: Booking; what: string; onAsk: (b: Booking, a: PickupAsk) => Promise<void> }) {
  const [f, setF] = useState<PickupAsk>({ kind: "both", address: "", note: "" });
  const { busy, said, run } = useSaving();
  return (
    <SidePanel open={open} title="Pickup and drop" sub={what} onClose={onClose} foot={<button type="button" className="of-go" disabled={busy || said?.ok || f.address.trim().length < 8} onClick={() => void run(() => onAsk(b, { kind: f.kind, address: f.address.trim(), note: f.note.trim() }), "Added. Agree the time and fee under Cars, Pickup and drop.")}>{busy ? "Saving" : "Add it"}</button>}>
      <div className="of-write">
        <Chips label="Which way" value={f.kind} options={FETCH} onPick={(kind) => setF({ ...f, kind })} />
        <Named name="Address"><textarea className="of-field" rows={3} value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></Named>
        <Named name="Time they asked for, or a note"><input className="of-field" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Named>
      </div>
      <Said said={said} />
    </SidePanel>
  );
}

const PAID_BY = [["cash", "Cash"], ["upi_manual", "UPI"], ["bank_transfer", "Bank transfer"]] as const;
/** Sell a Club plan, or move an active one up. The money is taken first; this records it. */
export function ClubPanel({ plans, active, now, visits, open, onClose, onSell }: Shell & { plans: Plan[]; active: Membership | undefined; now: Plan | undefined; visits: ServiceJob[]; onSell: (planId: string, by: PaidBy, ref: string) => Promise<void> }) {
  const [f, setF] = useState<{ planId: string; by: PaidBy; ref: string }>({ planId: plans[0]?.id ?? "", by: "cash", ref: "" });
  const { busy, said, run } = useSaving();
  const picked = plans.find((p) => p.id === f.planId);
  const due = active && now && picked ? upgradePricePaise({ currentPlanPricePaise: now.priceInPaise, newPlanPricePaise: picked.priceInPaise, washesUsed: active.washesUsed, pickupsUsed: active.pickupsUsed ?? 0 }) : picked ? planPriceToday(visits, picked).payPaise : null;
  const save = () => void run(() => onSell(f.planId, f.by, f.ref.trim()), active && f.by === "upi_manual" ? "Saved. It waits for the UPI payment to be confirmed." : "Saved and marked paid.");
  return (
    <SidePanel open={open} title={active ? "Change plan" : "Sell a Club plan"} sub="Take the money first" onClose={onClose} foot={<button type="button" className="of-go" disabled={busy || due === null || said?.ok} onClick={save}>{busy ? "Saving" : due === null ? "Plan cannot be changed" : `${formatPaise(due)} taken`}</button>}>
      <Rows>{plans.map((p) => <Row key={p.id} onPress={() => setF({ ...f, planId: p.id })} title={p.name} end={p.id === f.planId ? "Chosen" : formatPaise(p.priceInPaise)} tone={p.id === f.planId ? "act" : "plain"} />)}</Rows>
      {active && due !== null ? <Note title={upgradePaysFullPrice(active) ? `They pay the full price, ${formatPaise(due)}` : `They pay the difference, ${formatPaise(due)}`}>{upgradePaysFullPrice(active) ? "They already used a wash or pickup. The plan they have now ends, and washes left on it are not carried over." : "The plan they have now ends."}</Note> : null}
      {!active && picked && due !== null && due < picked.priceInPaise ? <Note title="Today's wash counts">{`It is the first of ${picked.includedWashes}. They pay ${formatPaise(due)} more.`}</Note> : null}
      <PaidWith by={f.by} options={PAID_BY} onBy={(by) => setF({ ...f, by })} reference={f.ref} onReference={(ref) => setF({ ...f, ref })} />
      <Said said={said} />
    </SidePanel>
  );
}
function PaidWith<T extends PaidBy>({ by, options, onBy, reference, onReference }: { by: T; options: readonly (readonly [T, string])[]; onBy: (v: T) => void; reference: string; onReference: (v: string) => void }) {
  return <div className="of-write"><Chips label="Paid with" value={by} options={options} onPick={onBy} />{by !== "cash" ? <Named name="Payment reference"><input className="of-field" value={reference} onChange={(e) => onReference(e.target.value)} /></Named> : null}</div>;
}

const GIFT_BY = [["cash", "Cash"], ["bank_transfer", "Bank transfer"]] as const;
export function GiftPanel({ open, onClose, onSell }: Shell & { onSell: (by: "cash" | "bank_transfer", ref: string) => Promise<{ code: string; amountPaise: number }> }) {
  const [by, setBy] = useState<"cash" | "bank_transfer">("cash"), [ref, setRef] = useState(""), [sold, setSold] = useState<{ code: string; amountPaise: number } | null>(null);
  const { busy, said, run } = useSaving();
  return (
    <SidePanel open={open} title="Sell a gift wash" sub="Take the money first" onClose={onClose} foot={sold ? null : <button type="button" className="of-go" disabled={busy} onClick={() => void run(async () => setSold(await onSell(by, ref.trim())), "")}>{busy ? "Saving" : "Money taken"}</button>}>
      {sold ? <Note title={sold.code}>{`Paid ${formatPaise(sold.amountPaise)}. Give them this code. It is in their app too.`}</Note> : <><PaidWith by={by} options={GIFT_BY} onBy={setBy} reference={ref} onReference={setRef} /><Said said={said} /></>}
    </SidePanel>
  );
}
