"use client";
// Add a booking for a customer who called or messaged: the same day-and-window plan customers make in the app.
import { productName } from "../../../../experience/order-desk";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FIRST_STUDIO_ID, VISIT_PROBLEM_MAX, VISIT_SERVICES_MAX, VISIT_WINDOW_ISSUE_TEXT, VISIT_WINDOW_LABEL, canPlanVisit, visitClash, isFreeInspection, type Service, type Vehicle, type VisitWindow } from "@autodeck/core";
import { CustomerCarPicker, type PickedCustomer } from "../../../../components/customer-car-picker";
import { Head, Named, Row, Rows, Sec, Tick } from "../../../../experience/office-kit";
import { useAdminAuth } from "../../../../lib/auth-context";
import { getServiceCatalogue, mustOrderIds } from "../../../../lib/catalogue-service";
import { formatDayLong, formatPlate } from "../../../../lib/format";
import { getVisitWindows, planVisitForCustomer, type OfficeVisitPlan } from "../../../../lib/office-queues";

type Days = Awaited<ReturnType<typeof getVisitWindows>>;

export default function AddBookingPage() {
  const { claims } = useAdminAuth();
  const router = useRouter();
  const studioId = claims?.studioId ?? FIRST_STUDIO_ID;
  const [customer, setCustomer] = useState<PickedCustomer | null>(null);
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [services, setServices] = useState<Service[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [orderIds, setOrderIds] = useState<string[]>([]);
  const [find, setFind] = useState("");
  const [days, setDays] = useState<Days | null>(null);
  const [day, setDay] = useState("");
  const [window, setWindow] = useState<VisitWindow | null>(null);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  // Pressing Book twice, or again after a lost reply, sends the same id and books once.
  const sent = useRef<{ key: string; operationId: string } | null>(null);

  useEffect(() => {
    if (!claims) return undefined;
    let alive = true;
    setError("");
    mustOrderIds().then((ids) => { if (alive) setOrderIds(ids); }, () => undefined);
    Promise.all([getServiceCatalogue(), getVisitWindows(studioId)]).then(([all, d]) => {
      if (!alive) return;
      setServices(all.filter(canPlanVisit));
      setDays(d);
    }, () => alive && setError("Services and free times could not load. Try again."));
    return () => { alive = false; };
  }, [claims, studioId, attempt]);

  const shown = useMemo(() => {
    const q = find.trim().toLowerCase();
    return (services ?? []).filter((s) => picked.includes(s.id) || (q && [s.name, s.brand].filter(Boolean).join(" ").toLowerCase().includes(q))).slice(0, 30);
  }, [services, find, picked]);
  const windows = days?.find((d) => d.day === day)?.windows ?? [];
  const clash = useMemo(() => visitClash((services ?? []).filter((s) => picked.includes(s.id))), [services, picked]);
  // None on the shelf: it is ordered with half paid, and has no day until it is here.
  const toOrder = picked.filter((id) => orderIds.includes(id)), others = picked.filter((id) => !toOrder.includes(id));
  const orderHref = toOrder.length && customer && vehicle ? `/customers/${encodeURIComponent(customer.id)}/book?${new URLSearchParams({ car: vehicle.id, service: toOrder[0]!, ...(toOrder[1] ?? others[0] ? { extra: (toOrder[1] ?? others[0])! } : {}) })}` : null;
  const ready = !toOrder.length && !!customer && !!vehicle && picked.length > 0 && !clash && !!day && !!window && !busy;

  async function book() {
    if (!ready || !customer || !vehicle || !window) return;
    setBusy(true); setError("");
    const plan: Omit<OfficeVisitPlan, "operationId"> = { studioId, customerId: customer.id, vehicleId: vehicle.id, serviceIds: picked, day, window, ...(problem.trim() ? { problem: problem.trim() } : {}) };
    const key = JSON.stringify(plan);
    if (sent.current?.key !== key) sent.current = { key, operationId: crypto.randomUUID() };
    try {
      await planVisitForCustomer({ ...plan, operationId: sent.current.operationId });
      router.push(`/jobs?day=${day}`);
    } catch (e) {
      setError(e instanceof Error && e.message && !/^internal$/i.test(e.message) ? e.message : "The booking was not saved. Check your internet and try again.");
      setBusy(false);
      getVisitWindows(studioId).then(setDays, () => undefined);
    }
  }

  if (!claims) return <p className="of-soft" role="status">Loading</p>;
  const names = (services ?? []).filter((s) => picked.includes(s.id)).map((s) => s.name);
  return (
    <div className="of-page">
      <Head title="Add booking" onBack={() => router.push("/bookings")} />
      <div className="of-cols of-cols--flat">
        <div className="of-stack">
          <CustomerCarPicker tenantId={claims.tenantId} customer={customer} vehicle={vehicle} onCustomer={(c) => { setCustomer(c); setVehicle(null); }} onVehicle={setVehicle} />
          <Sec title="Services">
            <div className="of-card of-write">
              <input className="of-field" type="search" aria-label="Find a service" placeholder="Type a service name" value={find} onChange={(e) => setFind(e.target.value)} />
              {shown.map((s) => <Tick key={s.id} on={picked.includes(s.id)} disabled={!picked.includes(s.id) && picked.length >= VISIT_SERVICES_MAX} onChange={(on) => setPicked((old) => (on ? [...old, s.id] : old.filter((x) => x !== s.id)))} label={`${productName(s.name, s.brand ?? null)}${isFreeInspection(s) ? ", free check-up first" : ""}`} />)}
              {clash ? <p role="alert" className="of-error">{clash}</p> : null}
              {find.trim() && services && !shown.length ? <p className="of-soft">No service with that name.</p> : null}
            </div>
          </Sec>
          {toOrder.length ? null : <Sec title="Day and time">
            <div className="of-write">
              <div className="of-picks" role="radiogroup" aria-label="Day">
                {(days ?? []).map((d) => <button key={d.day} type="button" role="radio" aria-checked={d.day === day} className="of-chip" disabled={d.windows.every((w) => w.issue)} onClick={() => { setDay(d.day); setWindow(null); }}>{formatDayLong(d.day)}</button>)}
              </div>
              {windows.length ? (
                <div className="of-picks of-picks--wrap" role="radiogroup" aria-label="Time">
                  {windows.map((w) => <button key={w.window} type="button" role="radio" aria-checked={w.window === window} title={w.issue ? VISIT_WINDOW_ISSUE_TEXT[w.issue] : undefined} className="of-chip" disabled={!!w.issue} onClick={() => setWindow(w.window)}>{VISIT_WINDOW_LABEL[w.window]}{w.issue === "full" ? ", full" : ""}</button>)}
                </div>
              ) : null}
              <Named name="What is wrong, if anything"><textarea className="of-field" value={problem} maxLength={VISIT_PROBLEM_MAX} rows={2} onChange={(e) => setProblem(e.target.value)} /></Named>
            </div>
          </Sec>}
        </div>
        <div className="of-stack of-stick">
          <Sec title={toOrder.length ? "We order this for the car" : "Check and book"}>
            <div className="of-write">
              <Rows>
                <Row title="Customer" end={customer?.name ?? "Not chosen"} tone="plain" />
                <Row title="Car" end={vehicle?.registrationNumber ? formatPlate(vehicle.registrationNumber) : "Not chosen"} tone="plain" />
                <Row title="Services" end={names.join(", ") || "Not chosen"} tone="plain" />
                {toOrder.length ? null : <Row title="Day" sub={window ? VISIT_WINDOW_LABEL[window] : ""} end={day ? formatDayLong(day) : "Not chosen"} tone="plain" />}
              </Rows>
              {error ? <p className="of-error" role="alert">{error}</p> : null}
              {error && !services ? <button type="button" className="of-btn" onClick={() => setAttempt((n) => n + 1)}>Try again</button> : null}
              {toOrder.length ? (
                <>
                  <button type="button" className="of-go" disabled={!orderHref} onClick={() => { if (orderHref) router.push(orderHref); }}>Take the first payment</button>
                  <p className="of-soft">{picked.length > 2 ? "One order takes two services. Book the others on their own." : "They pick a day when it is here."}</p>
                </>
              ) : <><button type="button" className="of-go" disabled={!ready} onClick={() => void book()}>{busy ? "Saving" : "Book visit"}</button>
              <p className="of-soft">Tell them the time yourself. It also shows in their app if they use it.</p></>}
            </div>
          </Sec>
        </div>
      </div>
    </div>
  );
}
