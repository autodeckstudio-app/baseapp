"use client";

import { useEffect, useMemo, useState } from "react";
import { retainedTransportLabel, vehicleSnapshotLabel, type Booking, type Customer } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { useAdminAuth } from "../../../lib/auth-context";
import { listenToBookings, BOOKINGS_LIST_LIMIT } from "../../../lib/bookings-service";
import { carFromRecord, noCar } from "../../../lib/office-today";
import { pickupCounts, pickupRowState, pickupTabCount } from "../../../lib/pickup-booking-state";
import { listenToPickupRequests, setPickupStatus, type PickupRequestRow } from "../../../lib/pickup-service";
import { useRecords } from "../../../lib/use-labels";
import { RETAINED_TRANSPORT_PREVIEW, useRetainedTransportPreview } from "../../../lib/use-retained-transport-preview";
import { Chips } from "../../../experience/floor-view";
import { Note, Reach, Row, Rows } from "../../../experience/office-kit";
import { formatAgreed, PICKUP_KIND, PickupPanel, type PickupState, type PickupStatus } from "../../../experience/pickup-panel";

type Tab = PickupStatus | "ALL";
const TABS: readonly (readonly [Tab, string])[] = [["REQUESTED", "To answer"], ["CONFIRMED", "Planned"], ["DONE", "Done"], ["DECLINED", "Said no"], ["ALL", "All"]];
const WORD: Record<PickupStatus, string> = { REQUESTED: "Answer", CONFIRMED: "Planned", DONE: "Done", DECLINED: "Said no" };
const CAP = RETAINED_TRANSPORT_PREVIEW ? Number.MAX_SAFE_INTEGER : BOOKINGS_LIST_LIMIT;
const phoneFrom = (d: unknown) => ({ name: (d as Customer).name ?? "", phone: (d as Customer).phone ?? "" });
const nobody = () => ({ name: "", phone: "" });

export default function PickupsPage() {
  const { claims, user } = useAdminAuth();
  const [rows, setRows] = useState<PickupRequestRow[] | null>(null);
  const [rowsScope, setRowsScope] = useState("");
  const [tab, setTab] = useState<Tab>("REQUESTED");
  const [at, setAt] = useState<string | null>(null);
  const [shownPanel, setShownPanel] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const scope = JSON.stringify([user?.uid, claims?.role, claims?.tenantId, claims?.studioId]);

  useEffect(() => {
    if (!claims) return undefined;
    setLoadError(null); setRows(null); setRowsScope("");
    let active = true;
    const stop = listenToPickupRequests(claims.tenantId, (value) => { if (active) { setRows(value); setRowsScope(scope); } }, () => { if (active) { setLoadError("Pickups could not load. Refresh to try again."); setRows(null); setRowsScope(""); } });
    return () => { active = false; stop(); };
  }, [claims, scope]);

  // The booking behind each request: whose car it is, and whether the visit still allows a pickup.
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  useEffect(() => {
    if (!claims || RETAINED_TRANSPORT_PREVIEW) return undefined;
    return listenToBookings(claims.tenantId, setBookings, () => setBookings(null));
  }, [claims]);
  const byId = useMemo(() => new Map((bookings ?? []).map((b) => [b.id, b])), [bookings]);
  const mine = useMemo(() => (rows ?? []).map((r) => byId.get(r.bookingId)).filter((b): b is Booking => !!b), [rows, byId]);
  const cars = useRecords(COLLECTIONS.vehicles(), useMemo(() => mine.map((b) => b.vehicleId), [mine]), carFromRecord, noCar);
  const people = useRecords(COLLECTIONS.customers(), useMemo(() => mine.map((b) => b.customerId), [mine]), phoneFrom, nobody);

  const verified = useRetainedTransportPreview(claims && user ? JSON.stringify([user.uid, claims.role, claims.tenantId, claims.studioId]) : null, rowsScope === scope ? rows?.map((r) => r.id) ?? null : null);
  const physical = new Map(verified.status === "ready" ? verified.data.batch.rows.filter((r) => r.kind === "retained").map((r) => [r.requestId, r.physical]) : []);
  const statuses = RETAINED_TRANSPORT_PREVIEW ? (verified.status === "ready" ? Object.fromEntries(verified.data.bookings.map((b) => [b.requestId, b.status])) : null) : bookings ? Object.fromEntries(bookings.map((b) => [b.id, b.status])) : null;
  const ready = !RETAINED_TRANSPORT_PREVIEW || (rowsScope === scope && verified.status === "ready");
  const showsAs = (r: PickupRequestRow): PickupStatus => (physical.get(r.id)?.placement === "history" ? "DONE" : r.status);
  const counts = pickupCounts(ready ? (rows ?? []).filter((r) => !physical.has(r.id)) : [], statuses, CAP);
  if (RETAINED_TRANSPORT_PREVIEW && ready) for (const r of rows ?? []) { const p = physical.get(r.id); if (p) { counts.ALL++; counts[p.placement === "history" ? "DONE" : r.status]++; } }

  const stateOf = (r: PickupRequestRow): PickupState => {
    const retained = physical.get(r.id) ?? null;
    if (retained || (r.status !== "REQUESTED" && r.status !== "CONFIRMED")) return { actionable: !retained, note: null, retained };
    return { ...pickupRowState(r, r.bookingId, statuses, CAP), retained: null };
  };
  const who = (r: PickupRequestRow) => { const b = byId.get(r.bookingId); return b ? people[b.customerId] : undefined; };
  const carOf = (r: PickupRequestRow) => { const b = byId.get(r.bookingId); return vehicleSnapshotLabel(b?.vehicleSnapshot ?? (b ? cars[b.vehicleId] : null)) || "Car"; };
  const when = (r: PickupRequestRow) => (r.status === "REQUESTED" ? r.requestedPickupTime || r.requestedDropTime || r.preferredTime : (r.agreedPickupAt ?? r.agreedDropAt) ? formatAgreed(r.agreedPickupAt ?? r.agreedDropAt ?? "") : "");
  const shown = ready ? (rows ?? []).filter((r) => tab === "ALL" || showsAs(r) === tab) : [];
  const picked = rows?.find((r) => r.id === at) ?? null, person = picked ? who(picked) : undefined;
  const unavailable = RETAINED_TRANSPORT_PREVIEW && verified.status === "unavailable";

  async function save(r: PickupRequestRow, a: { status: PickupStatus; note: string; agreed: { agreedPickupAt?: string; agreedDropAt?: string }; feePaise?: number }) {
    if (RETAINED_TRANSPORT_PREVIEW && (!ready || physical.has(r.id))) throw new Error("This one changed. Close it and look again.");
    await setPickupStatus(r.id, a.status, a.note, a.agreed, a.feePaise);
  }
  return (
    <div className="of-page">
      <h1 className="of-only-read">Pickups</h1>
      <div className="of-tools-row"><Chips label="Show" value={tab} options={TABS.map(([id, label]) => [id, ready && rows && (id === "REQUESTED" || id === "CONFIRMED") && pickupTabCount(counts, id) ? `${label} ${pickupTabCount(counts, id)}` : label] as const)} onPick={setTab} /></div>
      {loadError ? <p role="alert" className="of-error">{loadError}</p> : null}
      {unavailable ? <p role="alert" className="of-error">Pickups are not available. Refresh to try again.</p>
        : loadError ? null : rows === null || !ready ? <p className="of-soft" role="status">Loading</p>
        : shown.length === 0 ? <Note title={tab === "REQUESTED" ? "Nobody is waiting for a pickup" : "None here"}>{tab === "REQUESTED" ? "New requests show up here." : ""}</Note>
        : (
          <Rows>
            {shown.map((r) => {
              const s = stateOf(r), name = who(r)?.name;
              return <Row key={r.id} onPress={() => { setAt(r.id); setShownPanel(true); }} title={carOf(r)} sub={[PICKUP_KIND[r.kind], name ?? "", when(r)].filter(Boolean).join(", ")} end={s.retained ? retainedTransportLabel(s.retained) : !s.actionable ? "Check booking" : WORD[r.status]} tone={!s.actionable ? "late" : r.status === "REQUESTED" ? "go" : r.status === "DONE" ? "ok" : "plain"} />;
            })}
          </Rows>
        )}
      <PickupPanel key={at ?? ""} row={ready ? picked : null} state={picked ? stateOf(picked) : { actionable: false, note: null, retained: null }} car={picked ? [carOf(picked), person?.name ?? ""].filter(Boolean).join(", ") : ""} scope={scope} open={shownPanel && !!picked} onClose={() => setShownPanel(false)} save={save}
        reach={person?.phone ? <Reach phone={person.phone} name={person.name || "the customer"} /> : null} />
    </div>
  );
}
