"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { httpsCallable } from "firebase/functions";
import { BOOKING_RULES, carLook, orderPayment, rulesInForce, type BookingRuleSet, type Customer, type Membership, type Service, type Vehicle, type PriceBreakdown } from "@autodeck/core";
import { useAdminAuth } from "../../../../../lib/auth-context";
import { functions } from "../../../../../lib/firebase";
import { listenToCustomer, listenToCustomerVehicles, listenToCustomerMemberships } from "../../../../../lib/customers-service";
import { mustOrderIds, getServiceCatalogue, calculateServicePrice } from "../../../../../lib/catalogue-service";
import { orderForCustomer, type HalfPaid } from "../../../../../lib/orders-service";
import { getStudioConfig } from "../../../../../lib/studio-service";
import { TakeHalf } from "../../../../../experience/TakeHalf";
import { formatDayLong, formatPaise, formatPlate, formatTime } from "../../../../../lib/format";
import { statusLabel } from "../../../../../lib/status-label";
import { CarPic, Head, Named, Note, Row, Rows, Sec } from "../../../../../experience/office-kit";
import { BOOK_ON_BEHALF_NOTE_LABEL } from "../../../../../lib/book-on-behalf";

interface Slot { date: string; startTime: string; startAt: string }
const ymd = (d: Date) => new Date(d.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);

export default function BookForCustomerPage() {
  const { id } = useParams<{ id: string }>();
  const { claims, loading } = useAdminAuth();
  if (loading || !claims) return <p className="of-soft" role="status">Loading</p>;
  if (!["admin"].includes(claims.role)) return <Note title="Admin only" />;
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
  const [orderIds, setOrderIds] = useState<string[]>([]);
  const [rules, setRules] = useState<BookingRuleSet>(BOOKING_RULES);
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
    // Add a booking sends a car and a service here when its product must be ordered first.
    const from = new URLSearchParams(window.location.search);
    if (from.get("car")) setVehicleId(from.get("car")!);
    if (from.get("service")) setServiceId(from.get("service")!);
    if (from.get("extra")) setExtraId(from.get("extra")!);
    void mustOrderIds().then(setOrderIds).catch(() => undefined);
    if (studioId) void getStudioConfig(studioId).then((c) => { if (c) setRules(rulesInForce(c)); }).catch(() => undefined);
    return () => stops.forEach((s) => s());
  }, [id, tenantId, studioId]);

  const vehicle = vehicles.find((v) => v.id === vehicleId);
  const extraIds = extraId ? [extraId] : [];
  // None on the shelf: it is ordered with half paid, and has no time until it is here.
  const mustOrder = [serviceId, extraId].some((sid) => orderIds.includes(sid));
  useEffect(() => { setPicked(""); setSlots(null); }, [serviceId, extraId, date]);
  useEffect(() => {
    if (!serviceId || !studioId) return;
    let alive = true;
    setSlotMsg(null);
    void httpsCallable<unknown, { slots: Slot[] }>(functions, "getAvailability")({ serviceId, studioId, startDate: date, lookAheadDays: 1, ...(extraIds.length ? { extraServiceIds: extraIds } : {}) })
      .then((r) => { if (alive) setSlots(r.data.slots.filter((s) => s.date === date && Date.parse(s.startAt) > Date.now())); })
      .catch((e: { message?: string }) => { if (alive) { setSlots([]); setSlotMsg(e.message || "Could not load times."); } });
    return () => { alive = false; };
  }, [serviceId, extraId, date, studioId]);
  useEffect(() => {
    const category = vehicle?.category;
    if (!category) return;
    for (const sid of [serviceId, extraId].filter(Boolean)) {
      if (prices[`${sid}:${category}`]) continue;
      void calculateServicePrice(sid, category).then((r) => setPrices((p) => ({ ...p, [`${sid}:${category}`]: r.breakdown }))).catch(() => undefined);
    }
  }, [serviceId, extraId, vehicle?.category]);

  const lines = [serviceId, extraId].filter(Boolean).map((sid) => ({ sid, name: services.find((s) => s.id === sid)?.name ?? "Service", price: vehicle?.category ? prices[`${sid}:${vehicle.category}`] : undefined }));
  const estimated = lines.every((l) => l.price) && lines.length > 0 ? lines.reduce((n, l) => n + l.price!.total, 0) : null;
  const slot = slots?.find((s) => s.startAt === picked);
  const activeMemberships = useMemo(() => memberships.filter((m) => m.status === "active"), [memberships]);
  const ready = Boolean(vehicle?.category && serviceId && slot && studioId);

  const order = async (method: HalfPaid) => {
    if (!vehicle?.category || estimated === null) throw new Error("Choose a car and a service first.");
    const pay = orderPayment(estimated, rules);
    const bookingId = await orderForCustomer({ serviceId, ...(extraIds.length ? { extraServiceIds: extraIds } : {}), vehicleId: vehicle.id, vehicleCategory: vehicle.category, studioId, idempotencyKey: keyRef.current, expectedTotalPaise: pay.totalPaise, expectedPayNowPaise: pay.payNowPaise, rulesVersion: rules.version, ...(notes.trim() ? { notes: notes.trim() } : {}), counter: { customerId: id, method } });
    router.push(`/orders?order=${encodeURIComponent(bookingId)}`);
  };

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
      // The last one went to someone else a moment ago: offer the order instead.
      const first = (e as { details?: { code?: string; serviceId?: string } }).details;
      if (first?.code === "must_order" && first.serviceId) setOrderIds((all) => [...all, first.serviceId!]);
      setMsg((e as { message?: string }).message || "Could not book. Nothing was booked.");
    } finally { setBusy(false); }
  }

  if (customer === undefined) return <p className="of-soft" role="status">Loading</p>;
  if (customer === null || customer.tenantId !== tenantId) return <Note title="Customer not found" />;
  const first = customer.name.split(" ")[0];
  return (
    <div className="of-page">
      <Head title={`Book for ${customer.name}`} sub={customer.phone ?? ""} onBack={() => router.push(`/customers/${id}`)} />
      {!studioId ? <p className="of-error" role="alert">This account has no studio, so times cannot load.</p> : null}
      <div className="of-cols of-cols--flat">
        <div className="of-stack">
          <Sec title="Car">
            {vehicles.length ? <Rows>{vehicles.map((v) => <Row key={v.id} onPress={() => setVehicleId(v.id)} pic={<CarPic look={carLook(v)} />} title={`${v.make} ${v.model}`} sub={formatPlate(v.registrationNumber)} end={v.id === vehicleId ? "Chosen" : "Choose"} tone={v.id === vehicleId ? "ok" : "act"} />)}</Rows> : <Note title="No car yet">Add one on the customer&apos;s page first.</Note>}
            {vehicle && !vehicle.category ? <p className="of-error">This car has no size. Set it on the customer&apos;s page first.</p> : null}
          </Sec>
          <Sec title="Service">
            <div className="of-card of-write">
              <Named name="Main service"><select className="of-field" value={serviceId} onChange={(e) => setServiceId(e.target.value)}><option value="">Choose</option>{services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Named>
              <Named name="Add another"><select className="of-field" value={extraId} onChange={(e) => setExtraId(e.target.value)}><option value="">None</option>{services.filter((s) => s.id !== serviceId).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Named>
              {activeMemberships.length ? <Named name="Use a Club wash"><select className="of-field" value={membershipId} onChange={(e) => setMembershipId(e.target.value)}><option value="">No</option>{activeMemberships.map((m) => <option key={m.id} value={m.id}>{statusLabel(m.tier)}</option>)}</select></Named> : null}
              <Named name="Gift code" hint={`Only one ${first} has already added in the app.`}><input className="of-field" value={giftCode} onChange={(e) => setGiftCode(e.target.value)} /></Named>
            </div>
          </Sec>
          {mustOrder ? null : <Sec title="Day and time">
            <div className="of-card of-write">
              <Named name="Day"><input className="of-field" type="date" value={date} min={ymd(new Date())} onChange={(e) => setDate(e.target.value)} /></Named>
              {!serviceId ? <p className="of-soft">Choose a service to see times.</p> : slots === null ? <p className="of-soft" role="status">Loading</p> : slots.length === 0 ? <p className="of-soft">{slotMsg ?? "No free time that day."}</p> : (
                <div className="of-picks of-picks--wrap" role="group" aria-label="Time">{slots.map((s) => <button key={s.startAt} type="button" className="of-chip" aria-pressed={s.startAt === picked} onClick={() => setPicked(s.startAt)}>{formatTime(s.startAt)}</button>)}</div>
              )}
              <label className="of-named"><span>{BOOK_ON_BEHALF_NOTE_LABEL}</span><input className="of-field" value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} /></label>
            </div>
          </Sec>}
        </div>
        <div className="of-stack of-stick">
          <Sec title={mustOrder ? "We order this for the car" : "Check and book"}>
            <div className="of-write">
              <Rows>
                {lines.map((l) => <Row key={l.sid} title={l.name} end={l.price ? formatPaise(l.price.total) : "Choose a car"} tone="plain" />)}
                {estimated !== null ? <Row title="Total" sub="A Club wash or gift is taken off when you book" end={formatPaise(estimated)} tone="plain" /> : null}
                {mustOrder ? null : <><Row title="Time" end={slot ? `${formatDayLong(slot.date)}, ${formatTime(slot.startAt)}` : "Not chosen"} tone="plain" />
                <Row title="Payment" end="At the studio" tone="plain" /></>}
              </Rows>
              {msg ? <p className="of-error" role="alert">{msg}</p> : null}
              {mustOrder ? (estimated === null ? <p className="of-soft">Choose a car to see the price.</p> : <TakeHalf key={estimated} totalPaise={estimated} rules={rules} take={order} />) : <><button type="button" className="of-go" disabled={!ready || busy} onClick={() => void book()}>{busy ? "Booking" : `Book for ${first}`}</button>
              <p className="of-soft">{first} gets the normal confirmation.</p></>}
            </div>
          </Sec>
        </div>
      </div>
    </div>
  );
}
