"use client";
// Add a booking for a customer who called or messaged: the same day-and-window plan customers make in the app.
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FIRST_STUDIO_ID, VISIT_PROBLEM_MAX, VISIT_SERVICES_MAX, VISIT_WINDOW_ISSUE_TEXT, VISIT_WINDOW_LABEL, canPlanVisit, visitClash, isFreeInspection, type Service, type Vehicle, type VisitWindow } from "@autodeck/core";
import { CustomerCarPicker, type PickedCustomer } from "../../../../components/customer-car-picker";
import { PageHead } from "../../../../experience/Office";
import { useAdminAuth } from "../../../../lib/auth-context";
import { getServiceCatalogue } from "../../../../lib/catalogue-service";
import { formatDayLong } from "../../../../lib/format";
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
  const ready = !!customer && !!vehicle && picked.length > 0 && !clash && !!day && !!window && !busy;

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

  if (!claims) return <div className="ax-page" role="status">Checking access</div>;
  return (
    <div className="ax-page">
      <PageHead eyebrow="Cars" title="Add booking">
        <button type="button" className="ax-button" onClick={() => router.push("/bookings")}>Back</button>
      </PageHead>
      <div className="ax-detail" style={{ marginTop: 16 }}>
        <div className="ax-detail-main">
          <CustomerCarPicker tenantId={claims.tenantId} customer={customer} vehicle={vehicle} onCustomer={(c) => { setCustomer(c); setVehicle(null); }} onVehicle={setVehicle} />
          <section className="ax-panel">
            <span className="ax-label">Services</span>
            <input className="ax-search" type="search" aria-label="Find a service" placeholder="Type a service name" value={find} onChange={(e) => setFind(e.target.value)} style={{ marginTop: 8, width: "100%" }} />
            <div style={{ display: "grid", marginTop: 8 }}>
              {shown.map((s) => (
                <label key={s.id} style={{ display: "flex", alignItems: "center", gap: 12, minHeight: 44 }}>
                  <input type="checkbox" checked={picked.includes(s.id)} disabled={!picked.includes(s.id) && picked.length >= VISIT_SERVICES_MAX} onChange={(e) => setPicked((old) => (e.target.checked ? [...old, s.id] : old.filter((x) => x !== s.id)))} style={{ width: 20, height: 20, minHeight: 0, flex: "0 0 20px" }} />
                  <span>{[s.brand, s.name].filter(Boolean).join(" ")}{isFreeInspection(s) ? " (free check-up first)" : ""}</span>
                </label>
              ))}
              {clash ? <p role="alert" className="ax-note">{clash}</p> : null}
              {find.trim() && services && !shown.length ? <p className="ax-note">No service with that name.</p> : null}
            </div>
          </section>
          <section className="ax-panel">
            <span className="ax-label">Day and time</span>
            <div className="ax-scroll-row" role="radiogroup" aria-label="Day" style={{ marginTop: 8 }}>
              {(days ?? []).map((d) => (
                <button key={d.day} type="button" role="radio" aria-checked={d.day === day} className={`ax-chip${d.day === day ? " ax-chip--accent" : ""}`} disabled={d.windows.every((w) => w.issue)} onClick={() => { setDay(d.day); setWindow(null); }}>{formatDayLong(d.day)}</button>
              ))}
            </div>
            <div className="ax-panel-actions" role="radiogroup" aria-label="Time" style={{ marginTop: 8 }}>
              {windows.map((w) => (
                <button key={w.window} type="button" role="radio" aria-checked={w.window === window} title={w.issue ? VISIT_WINDOW_ISSUE_TEXT[w.issue] : undefined} className={`ax-button${w.window === window ? " ax-button--primary" : ""}`} disabled={!!w.issue} onClick={() => setWindow(w.window)}>{VISIT_WINDOW_LABEL[w.window]}{w.issue === "full" ? " (full)" : ""}</button>
              ))}
            </div>
            <label className="ax-form-row" style={{ marginTop: 12 }}><span>What is wrong, if anything</span><textarea value={problem} maxLength={VISIT_PROBLEM_MAX} rows={2} onChange={(e) => setProblem(e.target.value)} /></label>
          </section>
        </div>
        <aside className="ax-detail-side">
          <section className="ax-panel">
            <span className="ax-label">Booking</span>
            <div className="kv"><span>Customer</span><span>{customer?.name ?? "Not chosen"}</span></div>
            <div className="kv"><span>Car</span><span>{vehicle?.registrationNumber ?? "Not chosen"}</span></div>
            <div className="kv"><span>Services</span><span>{picked.length || "Not chosen"}</span></div>
            <div className="kv"><span>Day</span><span>{day ? formatDayLong(day) : "Not chosen"}</span></div>
            <p className="ax-note">It shows on the Cars board, and in the customer&apos;s app if they use it. Tell them the time yourself.</p>
            {error ? <p className="ax-note" role="alert" style={{ color: "var(--ad-warning)" }}>{error}</p> : null}
            <div className="ax-panel-actions">
              {error && !services ? <button type="button" className="ax-button" onClick={() => setAttempt((n) => n + 1)}>Try again</button> : null}
              <button type="button" className="ax-button ax-button--primary" disabled={!ready} onClick={() => void book()}>{busy ? "Saving" : "Book visit"}</button>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
