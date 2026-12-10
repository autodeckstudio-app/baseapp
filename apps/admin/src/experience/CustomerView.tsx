"use client";

// One customer, whole relationship: cars and papers, membership, visits,
// money, and one log of changes and messages sent, on one glass page with tabs.
import {customerServiceBalance,nextCustomerBooking} from "../lib/customer-money-summary";
import { useState } from "react";
import { STAFF_SEGMENTS, upgradePricePaise } from "@autodeck/core";
import type { AuditLog, Booking, Customer, Invoice, Membership, Notification, Payment, Protection, Service, ServiceJob, Vehicle, Warranty } from "@autodeck/core";
import { Segmented } from "./Office";
import { StatusBadge } from "../components/StatusBadge";
import { formatDate, formatDateTime, formatPaise, studioToday } from "../lib/format";
import { methodLabel, statusLabel } from "../lib/status-label";
import { KIND_LABEL, daysLeft } from "./VehiclesView";

type Tab = "overview" | "visits" | "money" | "log";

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

function Row({ onClick, children, log, invoice }: { onClick?: () => void; children: React.ReactNode; log?: boolean;invoice?:boolean }) {
  const cls = log ? "ax-crow ax-crow--log" : invoice?"ax-crow ax-crow--invoice":"ax-crow";
  return onClick ? <button type="button" className={`${cls} is-link`} onClick={onClick}>{children}</button> : <div className={cls}>{children}</div>;
}

/** Old notifications were stored with a broken rupee sign ("â ¹590"). Repair it for display. */
export function fixRupee(text?: string | null): string {
  if (!text) return "";
  return text.replace(/â[\u0080-\u00bf\s]{0,4}(?=\d)/g, "\u20b9");
}

export interface NewCar { registrationNumber: string; make: string; model: string; year: number; color: string; category?: "hatchback" | "sedan" | "suv" | "luxury" | "commercial" | "van" }
export interface VehiclePatch { registrationNumber?: string; make?: string; model?: string; year?: number; color?: string; category?: "hatchback" | "sedan" | "suv" | "luxury" | "commercial" | "van" }

export interface ContactPatch { name?: string; email?: string; phone?: string }

export function CustomerView({ d, plans, onSellMembership, onUpgradeMembership, onSellGift, onLoadSlots, onReschedule, onRequestPickup, onBook, archivedCars, onAddCar, onArchiveCar, onRestoreCar, onUploadCarPhoto, services, onBack, onOpen, onSave, onSaveVehicle, onResolveDoc }: { d: CustomerData; plans?: Array<{ id: string; name: string; priceInPaise: number }> | undefined; onUpgradeMembership?: ((planId: string, method: "cash" | "upi_manual" | "bank_transfer", reference: string) => Promise<void>) | undefined; onSellGift?: ((method: "cash" | "bank_transfer", reference: string) => Promise<{ code: string; amountPaise: number }>) | undefined; onSellMembership?: ((planId: string, method: "cash" | "upi_manual" | "bank_transfer", reference: string) => Promise<void>) | undefined; onLoadSlots?: ((b: Booking) => Promise<Array<{ date: string; startTime: string; startAt: string }>>) | undefined; onReschedule?: ((b: Booking, slot: { date: string; startTime: string }) => Promise<void>) | undefined; onBook?: (() => void) | undefined; onRequestPickup?: ((b: Booking, input: { kind: "pickup" | "drop" | "both"; address: string; note: string }) => Promise<void>) | undefined; onResolveDoc?: (doc: { kind: "rc"; vehicleId: string; path: string } | { kind: "licence"; path: string }) => Promise<string>; onSaveVehicle?: (vehicleId: string, patch: VehiclePatch) => Promise<void>; services?: Service[]; onBack: () => void; onOpen: (href: string) => void; onSave?: (patch: ContactPatch) => Promise<void>; archivedCars?: Vehicle[]; onAddCar?: (car: NewCar) => Promise<void>; onArchiveCar?: (vehicleId: string) => Promise<void>; onRestoreCar?: (vehicleId: string) => Promise<void>; onUploadCarPhoto?: (vehicleId: string, kind: "cover" | "rc", file: File) => Promise<void>; }) {
  const [tab, setTab] = useState<Tab>("overview");
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [fName, setFName] = useState("");
  const [fEmail, setFEmail] = useState("");
  const [fPhone, setFPhone] = useState("");
  const [carEdit, setCarEdit] = useState<{ id: string; reg: string; make: string; model: string; year: string; color: string; category: string } | null>(null);
  const [docMsg, setDocMsg] = useState<string | null>(null);
  async function openDoc(doc: { kind: "rc"; vehicleId: string; path: string } | { kind: "licence"; path: string }) {
    if (!onResolveDoc) return;
    setDocMsg(null);
    const win = window.open("", "_blank");
    try { const url = await onResolveDoc(doc); if (win) win.location.href = url; else window.location.href = url; }
    catch { win?.close(); setDocMsg("Could not open that photo."); }
  }
  const [resched, setResched] = useState<{ id: string; slots: Array<{ date: string; startTime: string; startAt: string }> | null; pick: string } | null>(null);
  const [vMsg, setVMsg] = useState<string | null>(null);
  const [pick, setPick] = useState<{ id: string; kind: "pickup" | "drop" | "both"; address: string; note: string } | null>(null);
  async function doPickup(b: Booking) {
    if (!pick || !onRequestPickup) return;
    setVBusy(true); setVMsg(null);
    try { await onRequestPickup(b, { kind: pick.kind, address: pick.address.trim(), note: pick.note.trim() }); setPick(null); setVMsg("Pickup and drop requested. The studio confirms the time and fee with the customer on the Pickups page."); }
    catch (e) { setVMsg(e instanceof Error && e.message ? e.message : "Could not request pickup and drop."); }
    finally { setVBusy(false); }
  }
  const [vBusy, setVBusy] = useState(false);
  const [sell, setSell] = useState<{ planId: string; method: "cash" | "upi_manual" | "bank_transfer"; ref: string } | null>(null);
  const [sellMsg, setSellMsg] = useState<string | null>(null);
  const [sellBusy, setSellBusy] = useState(false);
  const [upgrading, setUpgrading] = useState(false);
  const [gift, setGift] = useState<{ method: "cash" | "bank_transfer"; ref: string } | null>(null);
  const [giftMsg, setGiftMsg] = useState<string | null>(null);
  const [giftBusy, setGiftBusy] = useState(false);
  async function doGift() {
    if (!gift || !onSellGift) return;
    setGiftBusy(true); setGiftMsg(null);
    try { const r = await onSellGift(gift.method, gift.ref.trim()); setGift(null); setGiftMsg(`Gift sold and marked paid (${formatPaise(r.amountPaise)}). Code: ${r.code}. Give it to the customer. They can also see it in their app.`); }
    catch (e) { setGiftMsg(e instanceof Error && e.message ? e.message : "Could not sell the gift."); }
    finally { setGiftBusy(false); }
  }
  const upcoming = d.bookings.filter((b) => ["PENDING", "CONFIRMED"].includes(b.status) && Date.parse(b.scheduledAt) > Date.now()).sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  async function openResched(b: Booking) {
    if (!onLoadSlots) return;
    setVMsg(null); setResched({ id: b.id, slots: null, pick: "" });
    try { const slots = await onLoadSlots(b); setResched({ id: b.id, slots, pick: "" }); }
    catch (e) { setResched(null); setVMsg(e instanceof Error && e.message ? e.message : "Could not load times."); }
  }
  async function doResched(b: Booking) {
    const slot = resched?.slots?.find((s) => s.startAt === resched.pick);
    if (!slot || !onReschedule) return;
    setVBusy(true); setVMsg(null);
    try { await onReschedule(b, slot); setResched(null); setVMsg("Visit moved. The customer is told."); }
    catch (e) { setVMsg(e instanceof Error && e.message ? e.message : "Could not move the visit."); }
    finally { setVBusy(false); }
  }
  async function doSell() {
    const act = upgrading ? onUpgradeMembership : onSellMembership;
    if (!sell || !sell.planId || !act) return;
    setSellBusy(true); setSellMsg(null);
    try { await act(sell.planId, sell.method, sell.ref.trim()); setSell(null); setSellMsg(upgrading ? (sell.method === "upi_manual" ? "Upgrade recorded as waiting for UPI confirmation." : "Plan upgraded and marked paid.") : "Membership sold and marked paid."); }
    catch (e) { setSellMsg(e instanceof Error && e.message ? e.message : "Could not sell the membership."); }
    finally { setSellBusy(false); }
  }
  const [newCar, setNewCar] = useState<{ reg: string; make: string; model: string; year: string; color: string; category: string } | null>(null);
  const [confirmArchive, setConfirmArchive] = useState<string | null>(null);
  const [busyCar, setBusyCar] = useState<string | null>(null);
  const [actMsg, setActMsg] = useState<string | null>(null);
  async function runCarAction(key: string, fn: () => Promise<void>, done?: () => void) {
    setBusyCar(key); setActMsg(null);
    try { await fn(); done?.(); } catch (e) { setActMsg(e instanceof Error && e.message ? e.message : "That did not work. Try again."); }
    finally { setBusyCar(null); }
  }
  async function addCar() {
    if (!newCar || !onAddCar) return;
    const year = Number(newCar.year);
    const reg = newCar.reg.trim().toUpperCase().replace(/[\s-]+/g, "");
    if (!reg || !newCar.make.trim() || !newCar.model.trim() || !newCar.color.trim() || !Number.isInteger(year) || year < 1980) { setActMsg("Fill in plate, make, model, year and colour."); return; }
    await runCarAction("new", () => onAddCar({ registrationNumber: reg, make: newCar.make.trim(), model: newCar.model.trim(), year, color: newCar.color.trim(), ...(newCar.category ? { category: newCar.category as NonNullable<NewCar["category"]> } : {}) }), () => setNewCar(null));
  }
  const [carMsg, setCarMsg] = useState<string | null>(null);
  const [carBusy, setCarBusy] = useState(false);
  async function saveCar() {
    if (!carEdit || !onSaveVehicle) return;
    const year = carEdit.year.trim() ? Number(carEdit.year) : undefined;
    if (year !== undefined && (!Number.isInteger(year) || year < 1980)) { setCarMsg("Year must be a number like 2021."); return; }
    setCarBusy(true); setCarMsg(null);
    try {
      await onSaveVehicle(carEdit.id, {
        ...(carEdit.reg.trim() ? { registrationNumber: carEdit.reg.trim().toUpperCase().replace(/\s+/g, "") } : {}),
        ...(carEdit.make.trim() ? { make: carEdit.make.trim() } : {}),
        ...(carEdit.model.trim() ? { model: carEdit.model.trim() } : {}),
        ...(year !== undefined ? { year } : {}),
        ...(carEdit.color.trim() ? { color: carEdit.color.trim() } : {}),
        ...(carEdit.category ? { category: carEdit.category as NonNullable<VehiclePatch["category"]> } : {}),
      });
      setCarEdit(null);
    } catch (e) { setCarMsg(e instanceof Error ? e.message : "Could not save the car."); }
    finally { setCarBusy(false); }
  }
  const serviceName = (id: string) => services?.find((sv) => sv.id === id)?.name ?? "Service";
  const carLabel = (vehicleId: string, snap?: { registrationNumber?: string | null; make?: string | null; model?: string | null }) => {
    const v = d.vehicles.find((x) => x.id === vehicleId) ?? snap;
    return v ? [v.registrationNumber, [v.make, v.model].filter(Boolean).join(" ")].filter(Boolean).join(" · ") : "";
  };
  function startEdit() {
    setFName(d.customer.name ?? "");
    setFEmail(d.customer.email ?? "");
    setFPhone("");
    setSaveMsg(null);
    setEditing(true);
  }
  async function doSave() {
    if (!onSave) return;
    const patch: ContactPatch = {};
    if (fName.trim() && fName.trim() !== d.customer.name) patch.name = fName.trim();
    if (fEmail.trim() !== (d.customer.email ?? "")) patch.email = fEmail.trim();
    if (!d.customer.phone && fPhone.trim()) patch.phone = fPhone.trim();
    if (Object.keys(patch).length === 0) { setEditing(false); return; }
    setSaving(true);
    setSaveMsg(null);
    try {
      await onSave(patch);
      setEditing(false);
    } catch (err) {
      setSaveMsg(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  }
  const today = studioToday();
  const paid = d.payments.filter((p) => p.status === "completed").reduce((s, p) => s + p.amount, 0);
  const activeMember = d.memberships.find((m) => m.status === "active");
  const curPlan = activeMember ? plans?.find((pl) => pl.id === activeMember.planId) : undefined;
  const planChoices = activeMember ? (curPlan && plans ? plans.filter((pl) => pl.priceInPaise > curPlan.priceInPaise) : []) : (plans ?? []);
  const canSellPlan = activeMember ? !!onUpgradeMembership && planChoices.length > 0 : !!onSellMembership && planChoices.length > 0;
  const sellPicked = sell ? planChoices.find((pl) => pl.id === sell.planId) : undefined;
  const upgradeDue = upgrading && activeMember && curPlan && sellPicked ? upgradePricePaise({ currentPlanPricePaise: curPlan.priceInPaise, newPlanPricePaise: sellPicked.priceInPaise, washesUsed: activeMember.washesUsed, pickupsUsed: activeMember.pickupsUsed ?? 0 }) : null;
  const visits = d.jobs.filter((j) => j.status === "DELIVERED").length;
  const delivered = d.jobs.filter((j) => j.status === "DELIVERED");
  const balance=customerServiceBalance(d.customer,d.jobs,d.payments,d.invoices);
  const outstanding=balance.duePaise;
  const lastVisit = delivered.map((j) => j.scheduledAt ?? "").sort().pop() ?? null;
  const nowIso = new Date().toISOString();
  const nextBooking=nextCustomerBooking(d.bookings,d.jobs,nowIso);
  const avgTicket = visits > 0 ? Math.round(paid / visits) : 0;
  const waDigits = (d.customer.phone ?? "").replace(/\D/g, "");
  // One row per visit: a booking that became a job shows once, as the job. Walk-ins are jobs with no booking.
  const jobBookingIds = new Set(d.jobs.map((j) => j.bookingId).filter(Boolean) as string[]);
  const log = [
    ...d.audit.map((a) => ({ id: `a-${a.id}`, at: a.createdAt, title: statusLabel(a.action), body: "", who: statusLabel(a.performedByRole) })),
    ...d.notifications.map((n) => ({ id: `n-${n.id}`, at: n.createdAt, title: `Sent: ${fixRupee(n.title) || "message"}`, body: fixRupee(n.body), who: n.readAt ? "Read" : "Not read" })),
  ].sort((x, y) => (x.at < y.at ? 1 : -1));
  const timeline = [
    ...d.bookings.filter((b) => !jobBookingIds.has(b.id)).map((b) => ({
      id: `b-${b.id}`, at: b.scheduledAt, type: "Booked", status: b.status, amount: b.totalAmount, href: `/bookings/${b.id}`,
      services: [serviceName(b.serviceId), ...(b.priceBreakdown?.addOns ?? []).map((a) => a.name)].join(" + "), car: carLabel(b.vehicleId, b.vehicleSnapshot),
    })),
    ...d.jobs.map((j) => ({
      id: `j-${j.id}`, at: j.scheduledAt, type: j.isWalkIn || !j.bookingId ? "Walk-in" : "Booked", status: j.status, amount: j.totalAmount, href: `/jobs/${j.id}`,
      services: [serviceName(j.serviceId), ...(j.priceBreakdown?.addOns ?? []).map((a) => a.name)].join(" + "), car: carLabel(j.vehicleId, j.vehicleSnapshot),
    })),
  ].sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""));

  return (
    <div className="ax-page ax-customer">
      <button type="button" className="ax-back" onClick={onBack} style={{ background: "none", border: "none", padding: 0, minHeight: 0 }}>‹ Back</button>
      <div className="ax-hero">
        <div>
          <p className="ax-label">Customer since {formatDate(d.customer.createdAt)}</p>
          <h1 className="ax-hero-name">{d.customer.name || "Unnamed customer"}</h1>
          <p className="ax-hero-sub">{activeMember ? `${statusLabel(activeMember.tier)} member` : "Customer"}{d.vehicles.length ? ` · ${d.vehicles.length} ${d.vehicles.length === 1 ? "car" : "cars"}` : ""}</p>
          {(onBook || (onSave && !editing)) ? <div className="ax-hero-actions">{onBook ? <button type="button" className="ax-button ax-button--primary" onClick={onBook}>Book a visit</button> : null}{onSave && !editing ? <button type="button" className="ax-button" onClick={startEdit}>Edit details</button> : null}</div> : null}
        </div>
        <div className="ax-kpis">
          <div><span className="ax-kpi-v ax-kpi-v--premium">{formatPaise(paid)}</span><span className="ax-label">Completed payments</span></div>
          <div><span className={`ax-kpi-v${outstanding > 0 ? " ax-kpi-v--accent" : ""}`}>{balance.needsReview&&outstanding===0?"Review":formatPaise(outstanding)}</span><span className="ax-label">Service balance</span>{balance.needsReview?<span className="ax-note">{balance.needsReview} need review</span>:null}</div>
          <div><span className="ax-kpi-v">{visits}</span><span className="ax-label">Cars delivered</span></div>
          <div><span className="ax-kpi-v">{formatPaise(avgTicket)}</span><span className="ax-label">Avg per visit</span></div>
        </div>
      </div>

      <section className="ax-panel ax-cust-facts" aria-label="Contact and activity">
        {editing ? (
          <>
            <label className="ax-cust-edit"><span className="ax-label">Name</span><input value={fName} onChange={(e) => setFName(e.target.value)} autoComplete="off" /></label>
            <label className="ax-cust-edit"><span className="ax-label">Email</span><input value={fEmail} onChange={(e) => setFEmail(e.target.value)} inputMode="email" autoComplete="off" /></label>
            <label className="ax-cust-edit"><span className="ax-label">Phone</span>
              {d.customer.phone ? <input value={d.customer.phone} disabled aria-label="Phone (their login, cannot be changed)" /> : <input value={fPhone} onChange={(e) => setFPhone(e.target.value)} inputMode="tel" placeholder="10-digit mobile" autoComplete="off" />}
            </label>
            <div className="ax-cust-edit-actions">
              <button type="button" className="ax-button" onClick={() => setEditing(false)} disabled={saving}>Cancel</button>
              <button type="button" className="ax-button ax-button--primary" onClick={() => void doSave()} disabled={saving}>{saving ? "Saving…" : "Save"}</button>
            </div>
            {saveMsg && <p className="ax-status-msg ax-status-msg--warn" role="alert" style={{ gridColumn: "1 / -1", margin: 0 }}>{saveMsg}</p>}
          </>
        ) : (
          <>
            <div><span className="ax-label">Phone</span><p>{d.customer.phone ? <a href={`tel:${d.customer.phone}`}>{d.customer.phone}</a> : <button type="button" className="ax-inline-add" onClick={startEdit}>Add phone</button>}{waDigits ? <> · <a href={`https://wa.me/${waDigits}`} target="_blank" rel="noreferrer">WhatsApp</a></> : null}</p></div>
            <div><span className="ax-label">Email</span><p>{d.customer.email ? <a href={`mailto:${d.customer.email}`}>{d.customer.email}</a> : <button type="button" className="ax-inline-add" onClick={startEdit}>Add email</button>}</p></div>
            <div><span className="ax-label">Last visit</span><p>{lastVisit ? formatDate(lastVisit) : "No visit yet"}</p></div>
            <div><span className="ax-label">Next booking</span><p>{nextBooking ? formatDateTime(nextBooking) : "None booked"}</p></div>
            <div><span className="ax-label">Membership</span><p>{activeMember ? `${statusLabel(activeMember.tier)}, ${Math.max(0, activeMember.washesTotal - activeMember.washesUsed)} washes left` : "None"}</p></div>
            <div><span className="ax-label">Alerts</span><p>{d.customer.notificationPrefs?.push ? "Push on" : "Push off"}</p></div>
          </>
        )}
      </section>

      <div className="ax-toolbar">
        <Segmented<Tab> value={tab} onChange={setTab} options={[
          { value: "overview", label: "Overview" },
          { value: "visits", label: `Visits ${timeline.length}` },
          { value: "money", label: "Money" },
          { value: "log", label: "Activity" },
        ]} />
      </div>

      {tab === "overview" && (
        <div className="ax-detail">
          <div className="ax-detail-main">
            {onLoadSlots && (upcoming.length > 0 || vMsg) ? (
              <section className="ax-panel">
                <span className="ax-label">Upcoming visits</span>
                {upcoming.map((b) => (
                  <div key={b.id} style={{ marginTop: 8 }}>
                    <div className="kv" style={{ alignItems: "center" }}>
                      <span><strong>{formatDateTime(b.scheduledAt)}</strong> · {serviceName(b.serviceId)} · {carLabel(b.vehicleId, b.vehicleSnapshot)}</span>
                      <span className="ax-panel-actions">
                        <button type="button" className="ax-button" disabled={vBusy} onClick={() => void openResched(b)}>Reschedule</button>
                        {onRequestPickup ? <button type="button" className="ax-button" disabled={vBusy} onClick={() => setPick({ id: b.id, kind: "both", address: "", note: "" })}>Pickup or drop</button> : null}
                        <button type="button" className="ax-button" onClick={() => onOpen(`/bookings/${b.id}`)}>Open</button>
                      </span>
                    </div>
                    {pick?.id === b.id ? (
                      <div style={{ marginTop: 8 }}>
                        <div className="ax-panel-actions">{(["both", "pickup", "drop"] as const).map((k) => <button key={k} type="button" className={`ax-button${pick.kind === k ? " ax-button--primary" : ""}`} onClick={() => setPick({ ...pick, kind: k })}>{k === "both" ? "Pickup and drop" : k === "pickup" ? "Pickup only" : "Drop only"}</button>)}</div>
                        <label className="ax-cust-edit"><span className="ax-label">Address</span><input value={pick.address} onChange={(e) => setPick({ ...pick, address: e.target.value })} placeholder="At least 8 characters" autoComplete="off" /></label>
                        <label className="ax-cust-edit"><span className="ax-label">Note or preferred time</span><input value={pick.note} onChange={(e) => setPick({ ...pick, note: e.target.value })} placeholder="Optional" autoComplete="off" /></label>
                        <div className="ax-panel-actions" style={{ marginTop: 8 }}>
                          <button type="button" className="ax-button ax-button--primary" disabled={pick.address.trim().length < 8 || vBusy} onClick={() => void doPickup(b)}>{vBusy ? "Requesting" : "Request"}</button>
                          <button type="button" className="ax-button" onClick={() => setPick(null)}>Cancel</button>
                        </div>
                        <p className="ax-note">No fee is set here. The studio agrees the fee with the customer, then sets it on the Pickups page.</p>
                      </div>
                    ) : null}
                    {resched?.id === b.id ? (
                      resched.slots === null ? <p className="ax-note">Loading times…</p> : resched.slots.length === 0 ? <p className="ax-note">No free times in the next two weeks.</p> : (
                        <div style={{ marginTop: 8 }}>
                          <div className="ax-panel-actions">{resched.slots.slice(0, 24).map((s) => <button key={s.startAt} type="button" className={`ax-button${s.startAt === resched.pick ? " ax-button--primary" : ""}`} onClick={() => setResched({ ...resched, pick: s.startAt })}>{s.date.slice(5)} {s.startTime}</button>)}</div>
                          <div className="ax-panel-actions" style={{ marginTop: 8 }}>
                            <button type="button" className="ax-button ax-button--primary" disabled={!resched.pick || vBusy} onClick={() => void doResched(b)}>{vBusy ? "Moving" : "Move visit"}</button>
                            <button type="button" className="ax-button" onClick={() => setResched(null)}>Cancel</button>
                          </div>
                        </div>
                      )
                    ) : null}
                  </div>
                ))}
                {vMsg ? <p className="ax-note" role="alert">{vMsg}</p> : null}
                <p className="ax-note">Reschedule shows only times with a free bay. Cancel is on the booking page.</p>
              </section>
            ) : null}
            <section className="ax-panel">
              <span className="ax-label">Cars</span>
              <p className="ax-sub" style={{ margin: "4px 0 8px" }}>{d.customer.licensePhotoUrl ? <button type="button" className="ax-button" onClick={() => void openDoc({ kind: "licence", path: d.customer.licensePhotoUrl as string })}>View driving licence</button> : "No driving licence on file"}{docMsg ? ` · ${docMsg}` : ""}</p>
              {d.vehicles.length === 0 ? <p className="ax-note" style={{ marginTop: 0 }}>No cars on file.</p> : d.vehicles.map((v) => {
                const papers = d.protections.filter((p) => p.vehicleId === v.id);
                return (
                  <div key={v.id} className="ax-ocar">
                    <div className="ax-car-head">
                      <span className="ax-job-plate" style={{ fontSize: 18 }}>{v.registrationNumber}</span>
                      <span className="ax-sub">{[v.year, v.make, v.model, v.color].filter(Boolean).join(" ")}{v.category ? ` · ${v.category === "suv" ? "SUV" : statusLabel(v.category)}` : ""}</span>
                    </div>
                    <p className="ax-sub" style={{ margin: "6px 0 0" }}>{v.rcPhotoUrl ? <button type="button" className="ax-button" onClick={() => void openDoc({ kind: "rc", vehicleId: v.id, path: v.rcPhotoUrl as string })}>View RC photo</button> : "No RC photo"}</p>
                    {onUploadCarPhoto ? (
                      <div className="ax-panel-actions" style={{ marginTop: 8 }}>
                        <label className="ax-button" style={{ cursor: "pointer" }}>{busyCar === `${v.id}:rc` ? "Uploading" : v.rcPhotoUrl ? "Replace RC photo" : "Add RC photo"}
                          <input type="file" accept="image/jpeg,image/png,image/webp" hidden disabled={busyCar !== null} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void runCarAction(`${v.id}:rc`, () => onUploadCarPhoto(v.id, "rc", f)); }} />
                        </label>
                        <label className="ax-button" style={{ cursor: "pointer" }}>{busyCar === `${v.id}:cover` ? "Uploading" : v.photoUrl ? "Replace car photo" : "Add car photo"}
                          <input type="file" accept="image/jpeg,image/png,image/webp" hidden disabled={busyCar !== null} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void runCarAction(`${v.id}:cover`, () => onUploadCarPhoto(v.id, "cover", f)); }} />
                        </label>
                      </div>
                    ) : null}
                    {onSaveVehicle && carEdit?.id !== v.id ? <button type="button" className="ax-button" style={{ marginTop: 8 }} onClick={() => { setCarMsg(null); setCarEdit({ id: v.id, reg: v.registrationNumber ?? "", make: v.make ?? "", model: v.model ?? "", year: v.year ? String(v.year) : "", color: v.color ?? "", category: v.category ?? "" }); }}>Edit car</button> : null}
                    {carEdit?.id === v.id ? (
                      <form onSubmit={(e) => { e.preventDefault(); void saveCar(); }} style={{ marginTop: 10, display: "grid", gap: 8 }}>
                        <div className="ax-form-pair">
                          <label className="ax-form-row"><span>Plate</span><input value={carEdit.reg} onChange={(e) => setCarEdit({ ...carEdit, reg: e.target.value })} /></label>
                          <label className="ax-form-row"><span>Size</span>
                            <select value={carEdit.category} onChange={(e) => setCarEdit({ ...carEdit, category: e.target.value })}>
                              <option value="">Not set</option>{STAFF_SEGMENTS.map((c) => <option key={c.key} value={c.value}>{c.label}</option>)}
                            </select>
                          </label>
                        </div>
                        <div className="ax-form-pair">
                          <label className="ax-form-row"><span>Make</span><input value={carEdit.make} onChange={(e) => setCarEdit({ ...carEdit, make: e.target.value })} /></label>
                          <label className="ax-form-row"><span>Model</span><input value={carEdit.model} onChange={(e) => setCarEdit({ ...carEdit, model: e.target.value })} /></label>
                        </div>
                        <div className="ax-form-pair">
                          <label className="ax-form-row"><span>Year</span><input inputMode="numeric" value={carEdit.year} onChange={(e) => setCarEdit({ ...carEdit, year: e.target.value })} /></label>
                          <label className="ax-form-row"><span>Colour</span><input value={carEdit.color} onChange={(e) => setCarEdit({ ...carEdit, color: e.target.value })} /></label>
                        </div>
                        {carMsg ? <p className="ax-note" style={{ color: "var(--ad-warning)" }}>{carMsg}</p> : null}
                        <div className="ax-panel-actions">
                          <button type="submit" className="ax-button ax-button--primary" disabled={carBusy}>{carBusy ? "Saving" : "Save car"}</button>
                          <button type="button" className="ax-button" onClick={() => setCarEdit(null)}>Cancel</button>
                        </div>
                      </form>
                    ) : null}
                    {onArchiveCar ? (confirmArchive === v.id ? (
                      <div className="ax-panel-actions" style={{ marginTop: 8 }}>
                        <span className="ax-note" style={{ alignSelf: "center" }}>Archive this car? The customer can no longer see it.</span>
                        <button type="button" className="ax-button" disabled={busyCar !== null} onClick={() => void runCarAction(`${v.id}:archive`, () => onArchiveCar(v.id), () => setConfirmArchive(null))}>{busyCar === `${v.id}:archive` ? "Archiving" : "Yes, archive"}</button>
                        <button type="button" className="ax-button" onClick={() => setConfirmArchive(null)}>Keep</button>
                      </div>
                    ) : <button type="button" className="ax-button" style={{ marginTop: 8 }} onClick={() => { setActMsg(null); setConfirmArchive(v.id); }}>Archive car</button>) : null}
                    <p className="ax-sub" style={{ margin: "6px 0 0" }}>{d.jobs.filter((j) => j.vehicleId === v.id).length} jobs · {d.jobs.filter((j) => j.vehicleId === v.id && j.status === "DELIVERED").length} delivered</p>
                    {papers.length > 0 && (
                      <ul className="ax-chips-list" style={{ marginTop: 8 }}>
                        {papers.map((p) => {
                          const left = p.expiryDate ? daysLeft(p.expiryDate, today) : null;
                          const cls = left === null ? "" : left < 0 ? " ax-chip--danger" : left <= 30 ? " ax-chip--accent" : " ax-chip--premium";
                          return <li key={p.id} className={`ax-chip${cls}`}>{KIND_LABEL[p.kind]}{left === null ? "" : left < 0 ? " · expired" : ` · ${left}d`}</li>;
                        })}
                      </ul>
                    )}
                  </div>
                );
              })}
              {actMsg ? <p className="ax-note" role="alert" style={{ color: "var(--ad-warning)" }}>{actMsg}</p> : null}
              {onAddCar && !newCar ? <button type="button" className="ax-button ax-button--primary" style={{ marginTop: 12 }} onClick={() => { setActMsg(null); setNewCar({ reg: "", make: "", model: "", year: "", color: "", category: "" }); }}>Add a car</button> : null}
              {onAddCar && newCar ? (
                <form onSubmit={(e) => { e.preventDefault(); void addCar(); }} style={{ marginTop: 12, display: "grid", gap: 8 }}>
                  <div className="ax-form-pair">
                    <label className="ax-form-row"><span>Plate</span><input value={newCar.reg} onChange={(e) => setNewCar({ ...newCar, reg: e.target.value })} placeholder="GJ01AB1234" /></label>
                    <label className="ax-form-row"><span>Size</span>
                      <select value={newCar.category} onChange={(e) => setNewCar({ ...newCar, category: e.target.value })}>
                        <option value="">Not set</option>{STAFF_SEGMENTS.map((c) => <option key={c.key} value={c.value}>{c.label}</option>)}
                      </select>
                    </label>
                  </div>
                  <div className="ax-form-pair">
                    <label className="ax-form-row"><span>Make</span><input value={newCar.make} onChange={(e) => setNewCar({ ...newCar, make: e.target.value })} /></label>
                    <label className="ax-form-row"><span>Model</span><input value={newCar.model} onChange={(e) => setNewCar({ ...newCar, model: e.target.value })} /></label>
                  </div>
                  <div className="ax-form-pair">
                    <label className="ax-form-row"><span>Year</span><input inputMode="numeric" value={newCar.year} onChange={(e) => setNewCar({ ...newCar, year: e.target.value })} /></label>
                    <label className="ax-form-row"><span>Colour</span><input value={newCar.color} onChange={(e) => setNewCar({ ...newCar, color: e.target.value })} /></label>
                  </div>
                  <div className="ax-panel-actions">
                    <button type="submit" className="ax-button ax-button--primary" disabled={busyCar !== null}>{busyCar === "new" ? "Adding" : "Add car"}</button>
                    <button type="button" className="ax-button" onClick={() => { setNewCar(null); setActMsg(null); }}>Cancel</button>
                  </div>
                </form>
              ) : null}
            </section>
            {archivedCars && archivedCars.length > 0 && onRestoreCar ? (
              <section className="ax-panel">
                <span className="ax-label">Archived cars</span>
                {archivedCars.map((v) => (
                  <div key={v.id} className="kv">
                    <span><strong>{v.registrationNumber}</strong> · {[v.year, v.make, v.model].filter(Boolean).join(" ")}</span>
                    <button type="button" className="ax-button" disabled={busyCar !== null} onClick={() => void runCarAction(`${v.id}:restore`, () => onRestoreCar(v.id))}>{busyCar === `${v.id}:restore` ? "Restoring" : "Restore"}</button>
                  </div>
                ))}
              </section>
            ) : null}
            <section className="ax-panel">
              <span className="ax-label">Warranties</span>
              {d.warranties.length === 0 ? <p className="ax-note" style={{ marginTop: 0 }}>No warranties issued.</p> : d.warranties.map((w) => (
                <div key={w.id} className="kv"><span>{w.warrantyLabel}</span><span>{w.endDate ? `until ${formatDate(w.endDate)}` : "No fixed end"}</span></div>
              ))}
            </section>
          </div>
          <aside className="ax-detail-side">
            <section className="ax-panel">
              <span className="ax-label">Membership</span>
              {canSellPlan ? (
                <div style={{ margin: "8px 0 12px" }}>
                  {!sell ? <button type="button" className="ax-button ax-button--primary" onClick={() => { setSellMsg(null); setUpgrading(!!activeMember); setSell({ planId: planChoices[0]!.id, method: "cash", ref: "" }); }}>{activeMember ? "Upgrade plan" : "Sell a membership"}</button> : (
                    <form onSubmit={(e) => { e.preventDefault(); void doSell(); }} style={{ display: "grid", gap: 8 }}>
                      <label className="ax-form-row"><span>Plan</span><select value={sell.planId} onChange={(e) => setSell({ ...sell, planId: e.target.value })}>{planChoices.map((pl) => <option key={pl.id} value={pl.id}>{pl.name} · {formatPaise(pl.priceInPaise)}</option>)}</select></label>
                      <label className="ax-form-row"><span>Paid by</span><select value={sell.method} onChange={(e) => setSell({ ...sell, method: e.target.value as "cash" | "upi_manual" | "bank_transfer" })}><option value="cash">Cash</option><option value="upi_manual">UPI</option><option value="bank_transfer">Bank transfer</option></select></label>
                      {upgradeDue !== null ? <p className="ax-note" style={{ margin: 0 }}>Customer pays the difference: <strong>{formatPaise(upgradeDue)}</strong>. The current plan ends and unused washes are not carried over.</p> : null}
                      {sell.method !== "cash" ? <label className="ax-form-row"><span>Reference</span><input value={sell.ref} onChange={(e) => setSell({ ...sell, ref: e.target.value })} /></label> : null}
                      <div className="ax-panel-actions"><button type="submit" className="ax-button ax-button--primary" disabled={sellBusy}>{sellBusy ? "Saving" : upgrading ? "Upgrade and mark paid" : "Sell and mark paid"}</button><button type="button" className="ax-button" onClick={() => setSell(null)}>Cancel</button></div>
                    </form>
                  )}
                  {sellMsg ? <p className="ax-note" role="alert">{sellMsg}</p> : null}
                  <p className="ax-note">Take the money first. This records it as paid. No online payment is started.</p>
                </div>
              ) : null}
              {onSellGift ? (
                <div style={{ margin: "0 0 12px" }}>
                  {!gift ? <button type="button" className="ax-button" onClick={() => { setGiftMsg(null); setGift({ method: "cash", ref: "" }); }}>Sell a gift wash</button> : (
                    <form onSubmit={(e) => { e.preventDefault(); void doGift(); }} style={{ display: "grid", gap: 8 }}>
                      <label className="ax-form-row"><span>Paid by</span><select value={gift.method} onChange={(e) => setGift({ ...gift, method: e.target.value as "cash" | "bank_transfer" })}><option value="cash">Cash</option><option value="bank_transfer">Bank transfer</option></select></label>
                      {gift.method !== "cash" ? <label className="ax-form-row"><span>Reference</span><input value={gift.ref} onChange={(e) => setGift({ ...gift, ref: e.target.value })} /></label> : null}
                      <div className="ax-panel-actions"><button type="submit" className="ax-button ax-button--primary" disabled={giftBusy}>{giftBusy ? "Saving" : "Sell and mark paid"}</button><button type="button" className="ax-button" onClick={() => setGift(null)}>Cancel</button></div>
                    </form>
                  )}
                  {giftMsg ? <p className="ax-note" role="alert">{giftMsg}</p> : null}
                </div>
              ) : null}
              {d.memberships.length === 0 ? <p className="ax-note" style={{ marginTop: 0 }}>Not a member.</p> : d.memberships.map((m) => (
                <div key={m.id} style={{ marginBottom: 12 }}>
                  <div className="kv"><span>{statusLabel(m.tier)}</span><StatusBadge label={m.status} /></div>
                  <div className="ax-meter" aria-label={`${m.washesUsed} of ${m.washesTotal} washes used`}><span style={{ width: `${m.washesTotal ? Math.min(100, (m.washesUsed / m.washesTotal) * 100) : 0}%` }} /></div>
                  <span className="ax-sub">{m.washesUsed} of {m.washesTotal} washes used · ends {formatDate(m.endDate)}</span>
                </div>
              ))}
            </section>
            <section className="ax-panel">
              <span className="ax-label">Latest</span>
              <div className="ax-customer-latest">
              {timeline.slice(0, 3).map((t) => (
                <Row key={t.id} onClick={() => onOpen(t.href)}><span className="ax-vrow-main"><strong>{t.services}</strong><span className="ax-sub">{formatDate(t.at)}</span></span><StatusBadge label={t.status} /></Row>
              ))}
              {timeline.length === 0 && <p className="ax-note" style={{ marginTop: 0 }}>No visits yet.</p>}
              </div>
            </section>
          </aside>
        </div>
      )}

      {tab === "visits" && (
        <section className="ax-panel">
          {timeline.length === 0 ? <p className="ax-note" style={{ margin: 0 }}>No bookings or jobs yet.</p> : timeline.map((t) => (
            <Row key={t.id} onClick={() => onOpen(t.href)}>
              <span className="ax-sub ax-vrow-when">{formatDateTime(t.at)}</span>
              <span className="ax-vrow-main"><strong>{t.services}</strong><span className="ax-sub">{[t.type, t.car].filter(Boolean).join(" · ")}</span></span>
              <StatusBadge label={t.status} />
              <span className="ax-data ax-vrow-amt">{formatPaise(t.amount)}</span>
            </Row>
          ))}
        </section>
      )}

      {tab === "money" && (
        <div className="ax-detail">
          <section className="ax-panel ax-detail-main">
            <span className="ax-label">Payments</span>
            {d.payments.length === 0 ? <p className="ax-note" style={{ marginTop: 0 }}>No payments.</p> : d.payments.map((p) => (
              <Row key={p.id}>
                <span className="ax-sub" style={{ width: 150 }}>{formatDateTime(p.createdAt)}</span>
                <span style={{ flex: 1 }}>{methodLabel(p.method)}</span>
                <StatusBadge label={p.status} />
                <span className="ax-data" style={{ width: 110, textAlign: "right" }}>{formatPaise(p.amount)}</span>
              </Row>
            ))}
          </section>
          <section className="ax-panel ax-detail-side">
            <span className="ax-label">Invoices</span>
            {d.invoices.length === 0 ? <p className="ax-note" style={{ marginTop: 0 }}>No invoices.</p> : d.invoices.map((inv) => (
              <Row invoice key={inv.id} onClick={() => onOpen(`/invoices/${inv.id}`)}>
                <span className="ax-data" style={{ flex: 1 }}>{inv.invoiceNumber || "Draft"}</span>
                <StatusBadge label={inv.status} />
                <span className="ax-data">{formatPaise(inv.total)}</span>
              </Row>
            ))}
          </section>
        </div>
      )}

      {tab === "log" && (
        <section className="ax-panel">
          {log.length === 0 ? <p className="ax-note" style={{ margin: 0 }}>Nothing recorded for this profile yet.</p> : log.map((e) => (
            <Row key={e.id} log>
              <span className="ax-sub ax-vrow-when">{formatDateTime(e.at)}</span>
              <span className="ax-vrow-main"><strong>{e.title}</strong>{e.body ? <span className="ax-sub">{e.body}</span> : null}</span>
              <span className="ax-sub">{e.who}</span>
            </Row>
          ))}
        </section>
      )}
    </div>
  );
}
