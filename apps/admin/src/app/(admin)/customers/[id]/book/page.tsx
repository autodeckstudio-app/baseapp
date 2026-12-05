"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { httpsCallable } from "firebase/functions";
import type { Customer, Membership, Service, Vehicle, PriceBreakdown } from "@autodeck/core";
import { useAdminAuth } from "../../../../../lib/auth-context";
import { functions } from "../../../../../lib/firebase";
import { listenToCustomer, listenToCustomerVehicles, listenToCustomerMemberships } from "../../../../../lib/customers-service";
import { getServiceCatalogue, calculateServicePrice } from "../../../../../lib/catalogue-service";
import { formatPaise } from "../../../../../lib/format";
import "../../../../../experience/shell.css";

interface Slot { date: string; startTime: string; startAt: string }
const ymd = (d: Date) => new Date(d.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);

export default function BookForCustomerPage() {
  const { id } = useParams<{ id: string }>();
  const { claims, loading } = useAdminAuth();
  if (loading || !claims) return <div className="ax-page" role="status">Checking access…</div>;
  if (!["admin", "superadmin"].includes(claims.role)) return <div className="ax-panel ax-empty"><p className="ax-title">Admin only</p></div>;
  return <Body key={id} id={id} tenantId={claims.tenantId} studioId={(claims as { studioId?: string }).studioId ?? ""} />;
}

function Body({ id, tenantId, studioId }: { id: string; tenantId: string; studioId: string }) {
  const router = useRouter();
  const [customer, setCustomer] = useState<Customer | null | undefined>(undefined);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [vehicleId, setVehicleId] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [extraId, setExtraId] = useState("");
  const [date, setDate] = useState(() => ymd(new Date()));
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [slotMsg, setSlotMsg] = useState<string | null>(null);
  const [picked, setPicked] = useState<string>("");
  const [membershipId, setMembershipId] = useState("");
  const [giftCode, setGiftCode] = useState("");
  const [notes, setNotes] = useState("");
  const [prices, setPrices] = useState<Record<string, PriceBreakdown>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const keyRef = useRef(`admin-${id}-${Math.random().toString(36).slice(2)}`);

  useEffect(() => {
    const stops = [
      listenToCustomer(id, setCustomer, () => setCustomer(null)),
      listenToCustomerVehicles(id, tenantId, setVehicles, () => undefined),
      listenToCustomerMemberships(id, tenantId, setMemberships, () => undefined),
    ];
    void getServiceCatalogue().then((l) => setServices(l.filter((s) => s.active && !s.priceOnRequest))).catch(() => setServices([]));
    return () => stops.forEach((s) => s());
  }, [id, tenantId]);

  const vehicle = vehicles.find((v) => v.id === vehicleId);
  const extraIds = extraId ? [extraId] : [];
  useEffect(() => { setPicked(""); setSlots(null); }, [serviceId, extraId, date]);
  useEffect(() => {
    if (!serviceId || !studioId) return;
    let alive = true;
    setSlotMsg(null);
    void httpsCallable<unknown, { slots: Slot[] }>(functions, "getAvailability")({ serviceId, studioId, startDate: date, lookAheadDays: 1, ...(extraIds.length ? { extraServiceIds: extraIds } : {}) })
      .then((r) => { if (alive) setSlots(r.data.slots.filter((s) => s.date === date && Date.parse(s.startAt) > Date.now())); })
      .catch((e: { message?: string }) => { if (alive) { setSlots([]); setSlotMsg(e.message || "Could not load times."); } });
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serviceId, extraId, date, studioId]);
  useEffect(() => {
    const category = vehicle?.category;
    if (!category) return;
    for (const sid of [serviceId, extraId].filter(Boolean)) {
      if (prices[`${sid}:${category}`]) continue;
      void calculateServicePrice(sid, category).then((r) => setPrices((p) => ({ ...p, [`${sid}:${category}`]: r.breakdown }))).catch(() => undefined);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serviceId, extraId, vehicle?.category]);

  const lines = [serviceId, extraId].filter(Boolean).map((sid) => ({ sid, name: services.find((s) => s.id === sid)?.name ?? "Service", price: vehicle?.category ? prices[`${sid}:${vehicle.category}`] : undefined }));
  const estimated = lines.every((l) => l.price) && lines.length > 0 ? lines.reduce((n, l) => n + l.price!.total, 0) : null;
  const slot = slots?.find((s) => s.startAt === picked);
  const activeMemberships = useMemo(() => memberships.filter((m) => m.status === "active"), [memberships]);
  const ready = Boolean(vehicle?.category && serviceId && slot && studioId);

  async function book() {
    if (!ready || !vehicle || !slot || !vehicle.category) return;
    setBusy(true); setMsg(null);
    try {
      await httpsCallable(functions, "createBooking")({
        serviceId, ...(extraIds.length ? { extraServiceIds: extraIds } : {}), vehicleId: vehicle.id, vehicleCategory: vehicle.category, studioId,
        scheduledDate: slot.date, scheduledTime: slot.startTime, idempotencyKey: keyRef.current, payMode: "studio",
        onBehalfOfCustomerId: id,
        ...(notes.trim() ? { notes: notes.trim() } : {}),
        ...(membershipId ? { membershipId } : {}),
        ...(giftCode.trim() ? { giftCode: giftCode.trim() } : {}),
      });
      router.push(`/customers/${id}`);
    } catch (e) {
      setMsg((e as { message?: string }).message || "Could not book. Nothing was booked.");
    } finally { setBusy(false); }
  }

  if (customer === undefined) return <div className="ax-page" role="status">Loading…</div>;
  if (customer === null || customer.tenantId !== tenantId) return <div className="ax-panel ax-empty"><p className="ax-title">Customer not found</p></div>;
  const first = customer.name.split(" ")[0];
  return (
    <div className="ax-page">
      <header className="ax-page-head">
        <div>
          <p className="ax-label">Book a visit for</p>
          <h1 className="ax-title" style={{ fontSize: 44, margin: 0 }}>{customer.name}</h1>
          <p className="ax-sub">{customer.phone ?? ""}{activeMemberships.length ? ` · ${activeMemberships.length} active membership` : ""}</p>
        </div>
        <button type="button" className="ax-button" onClick={() => router.push(`/customers/${id}`)}>Back</button>
      </header>
      {!studioId ? <p className="ax-note" role="alert" style={{ color: "var(--ad-warning)" }}>This admin account has no studio linked, so times cannot load.</p> : null}
      <div className="ax-detail" style={{ marginTop: 16 }}>
        <div className="ax-detail-main">
          <section className="ax-panel">
            <span className="ax-label">Car</span>
            {vehicles.length === 0 ? <p className="ax-note">No cars yet. Add one on the customer page first.</p> : null}
            <div className="ax-panel-actions" style={{ marginTop: 8 }}>
              {vehicles.map((v) => <button key={v.id} type="button" className={`ax-button${v.id === vehicleId ? " ax-button--primary" : ""}`} onClick={() => setVehicleId(v.id)}>{v.registrationNumber} · {v.model}</button>)}
            </div>
            {vehicle && !vehicle.category ? <p className="ax-note" style={{ color: "var(--ad-warning)" }}>This car has no size set. Set it on the customer page (Edit car) to price the visit.</p> : null}
          </section>
          <section className="ax-panel">
            <span className="ax-label">Service</span>
            <label className="ax-form-row" style={{ marginTop: 8 }}><span>Main service</span>
              <select value={serviceId} onChange={(e) => setServiceId(e.target.value)}><option value="">Choose</option>{services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
            </label>
            <label className="ax-form-row"><span>Add another</span>
              <select value={extraId} onChange={(e) => setExtraId(e.target.value)}><option value="">None</option>{services.filter((s) => s.id !== serviceId).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
            </label>
            {activeMemberships.length ? (
              <label className="ax-form-row"><span>Use a membership wash</span>
                <select value={membershipId} onChange={(e) => setMembershipId(e.target.value)}><option value="">No</option>{activeMemberships.map((m) => <option key={m.id} value={m.id}>{m.tier} membership</option>)}</select>
              </label>
            ) : null}
            <label className="ax-form-row"><span>Gift code (already claimed by {first})</span><input value={giftCode} onChange={(e) => setGiftCode(e.target.value)} /></label>
          </section>
          <section className="ax-panel">
            <span className="ax-label">When</span>
            <label className="ax-form-row" style={{ marginTop: 8 }}><span>Date</span><input type="date" value={date} min={ymd(new Date())} onChange={(e) => setDate(e.target.value)} /></label>
            {serviceId ? (slots === null ? <p className="ax-note">Loading times…</p> : slots.length === 0 ? <p className="ax-note">{slotMsg ?? "No free times that day."}</p> : (
              <div className="ax-panel-actions" style={{ marginTop: 8 }}>{slots.map((s) => <button key={s.startAt} type="button" className={`ax-button${s.startAt === picked ? " ax-button--primary" : ""}`} onClick={() => setPicked(s.startAt)}>{s.startTime}</button>)}</div>
            )) : <p className="ax-note">Choose a service to see times.</p>}
            <p className="ax-note">Only times with a free bay are shown, same as the customer app.</p>
            <label className="ax-form-row"><span>Note (optional)</span><input value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} /></label>
          </section>
        </div>
        <aside className="ax-detail-side">
          <section className="ax-panel">
            <span className="ax-label">How they pay</span>
            <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
              <button type="button" className="ax-button ax-button--primary">Pay at the studio</button>
              <button type="button" className="ax-button" disabled>Send an advance payment link</button>
            </div>
            <p className="ax-note">The payment link turns on when advance payments are switched on. It is off today.</p>
          </section>
          <section className="ax-panel">
            <span className="ax-label">Summary</span>
            {lines.map((l) => <div key={l.sid} className="kv"><span>{l.name}</span><span className="ax-data">{l.price ? formatPaise(l.price.total) : "…"}</span></div>)}
            {estimated !== null ? <div className="kv"><span><strong>Estimated total</strong></span><span className="ax-data"><strong>{formatPaise(estimated)}</strong></span></div> : null}
            <p className="ax-note">Includes GST. A membership wash or gift is applied when you book, so the final total can be lower.</p>
            {slot ? <p className="ax-note">{slot.date} {slot.startTime} · {vehicle?.model} · pay at studio</p> : null}
            {msg ? <p className="ax-note" role="alert" style={{ color: "var(--ad-warning)" }}>{msg}</p> : null}
            <div className="ax-panel-actions"><button type="button" className="ax-button ax-button--primary" disabled={!ready || busy} onClick={() => void book()}>{busy ? "Booking" : `Book for ${first}`}</button></div>
            <p className="ax-note">Logged as booked by admin for the customer. {first} gets the normal confirmation.</p>
          </section>
        </aside>
      </div>
    </div>
  );
}
