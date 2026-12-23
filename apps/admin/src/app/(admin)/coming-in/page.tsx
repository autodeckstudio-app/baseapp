"use client";
// Cars customers booked in the app ("Book a visit"), by day and time window. The studio marks arrival.
import { useEffect, useState } from "react";
import { FIRST_STUDIO_ID, VISIT_STATUS_LABEL, VISIT_WINDOW_LABEL, VISIT_WINDOWS, type VisitRequestRead } from "@autodeck/core";
import { PageHead } from "../../../experience/Office";
import { useAdminAuth } from "../../../lib/auth-context";
import { cancelVisitForCustomer, getExpectedVisits, getVisitPhotoUrl, markVisitNoShow } from "../../../lib/office-queues";
import { studioToday } from "../../../lib/format";

const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const dayName = (day: string, today: string) => day === today ? "Today" : day === addDays(today, 1) ? "Tomorrow" : new Date(`${day}T12:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

export default function ComingInPage() {
  const { claims } = useAdminAuth();
  const studioId = claims?.studioId ?? FIRST_STUDIO_ID;
  const [today, setToday] = useState("");
  // Today comes only from an answer for "today", never from a day opened by link.
  const [day, setDay] = useState<string | undefined>();
  // Bookings' week grid links here with ?day=YYYY-MM-DD.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("day");
    if (q && /^\d{4}-\d{2}-\d{2}$/.test(q)) setDay(q);
  }, []);
  const [rows, setRows] = useState<VisitRequestRead[] | null>(null);
  const [error, setError] = useState("");
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);

  useEffect(() => {
    if (!claims) return;
    let alive = true;
    setRows(null); setError("");
    getExpectedVisits(studioId, day).then((r) => { if (!alive) return; setRows(r.requests); if (!day) setToday(r.day); else setToday((t) => t || studioToday()); }, () => alive && setError("Booked visits could not load. Refresh to try again."));
    return () => { alive = false; };
  }, [claims, studioId, day]);

  async function showPhoto(id: string) {
    setError("");
    try { const url = await getVisitPhotoUrl(id); setPhotos((old) => ({ ...old, [id]: url })); }
    catch { setError("The photo could not load. Try again."); }
  }

  async function close(row: VisitRequestRead, change: typeof markVisitNoShow) {
    setBusy(row.id); setError("");
    try { const next = await change(row); setRows((old) => old?.map((r) => (r.id === next.id ? next : r)) ?? null); }
    catch { setError("That was not saved. Refresh and try again."); }
    finally { setBusy(null); }
  }

  const current = day ?? today;
  const week = today ? [0, 1, 2, 3, 4, 5, 6].map((n) => addDays(today, n)) : [];
  // A day opened from the Bookings grid beyond this week still gets its own tab.
  const days = current && today && !week.includes(current) ? [...week, current] : week;
  return (
    <main className="ax-page">
      <PageHead eyebrow="Cars" title="Coming in" />
      <div role="tablist" aria-label="Day" className="ax-scroll-row" style={{ margin: "12px 0" }}>{days.map((d) => <button key={d} role="tab" aria-selected={d === current} className={`ax-chip${d === current ? " ax-chip--accent" : ""}`} onClick={() => setDay(d)}>{dayName(d, today)}</button>)}</div>
      {error ? <p role="alert" className="ax-note">{error}</p> : null}
      {rows === null && !error ? <p className="ax-note">Loading…</p> : null}
      {rows && !rows.length ? <section className="ax-empty"><p className="ax-title">No cars booked for this day</p></section> : null}
      {VISIT_WINDOWS.map((w) => {
        const list = (rows ?? []).filter((r) => r.window === w);
        return list.length ? (
          <section key={w} className="ax-panel" style={{ marginTop: 16 }}>
            <h2>{VISIT_WINDOW_LABEL[w]} · {list.length}</h2>
            {list.map((r) => (
              <div key={r.id} style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", justifyContent: "space-between", padding: "12px 0", borderTop: "1px solid var(--ad-border, rgba(0,0,0,.08))" }}>
                <div style={{ minWidth: 0 }}>
                  <strong>{r.vehicleLabel}</strong> <span className="ax-chip">{VISIT_STATUS_LABEL[r.status]}</span>
                  <p className="ax-note" style={{ margin: "4px 0 0" }}>{r.customerName} · {r.lines.map((l) => l.name + (l.inspection ? " (free check-up)" : "")).join(", ")}{r.problem ? ` · "${r.problem}"` : ""}</p>
                  {photos[r.id] ? <img src={photos[r.id]} alt="Photo from the customer" style={{ display: "block", marginTop: 8, maxWidth: "100%", maxHeight: 280, borderRadius: 12 }} /> : null}
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {r.photo && !photos[r.id] ? <button className="ax-button ax-button--secondary" onClick={() => void showPhoto(r.id)}>See photo</button> : null}
                  {r.customerPhone ? <a className="ax-button ax-button--secondary" href={`tel:${r.customerPhone}`}>Call</a> : null}
                  {r.status === "expected" ? <button className="ax-button ax-button--secondary" disabled={busy !== null} onClick={() => void close(r, markVisitNoShow)}>Did not come</button> : null}
                  {r.status === "expected" ? cancelling === r.id
                    ? <button className="ax-button ax-button--danger" disabled={busy !== null} onClick={() => { setCancelling(null); void close(r, cancelVisitForCustomer); }}>Yes, cancel visit</button>
                    : <button className="ax-button ax-button--secondary" disabled={busy !== null} onClick={() => setCancelling(r.id)}>Cancel visit</button> : null}
                </div>
              </div>
            ))}
          </section>
        ) : null;
      })}
    </main>
  );
}
