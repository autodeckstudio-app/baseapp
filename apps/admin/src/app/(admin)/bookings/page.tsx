"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { FIRST_STUDIO_ID, isBookingMissed, matchBookingCode, membershipCoveredLabel, vehicleSnapshotLabel, type Booking, type BookingStatus, type Customer, type Service } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { useAdminAuth } from "../../../lib/auth-context";
import { bayLabel } from "../../../lib/bay-label";
import { listenToBookings, BOOKINGS_LIST_LIMIT } from "../../../lib/bookings-service";
import { formatDate, formatPaise, formatPlate, formatTime, studioToday } from "../../../lib/format";
import { clearReturning } from "../../../lib/go-back";
import { BOOKINGS_VIEW_KEY, dropListView, loadReturnedListView, saveListView } from "../../../lib/list-view-state";
import { carFromRecord, noCar } from "../../../lib/office-today";
import { statusLabel } from "../../../lib/status-label";
import { getStudioConfig } from "../../../lib/studio-service";
import { useLabels, useRecords } from "../../../lib/use-labels";
import { bookingNeed } from "../../../experience/booking-needs";
import { BOOKING_STATUSES, BookingsView, type BookingFilters } from "../../../experience/BookingsView";
import type { VisitRow } from "../../../experience/floor-view";
import { WeekWindows } from "../../../experience/WeekWindows";

export default function BookingsPage() {
  const { claims } = useAdminAuth();
  const router = useRouter();
  const today = studioToday();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [max, setMax] = useState(BOOKINGS_LIST_LIMIT);

  // Back from a booking returns to the list the person left. Opening Bookings any other way starts at today.
  const [filters, setFilters] = useState<BookingFilters>(() => {
    const was = loadReturnedListView(BOOKINGS_VIEW_KEY, ["status", "date", "serviceId", "search"]);
    return {
      status: (BOOKING_STATUSES as string[]).includes(was.status ?? "") ? (was.status as BookingStatus) : "",
      date: was.date !== undefined && (was.date === "" || /^\d{4}-\d{2}-\d{2}$/.test(was.date)) ? was.date : today,
      serviceId: was.serviceId ?? "", search: was.search ?? "",
    };
  });
  const { status, date, serviceId, search } = filters;
  const onFilter = (next: Partial<BookingFilters>) => setFilters((old) => ({ ...old, ...next }));
  useEffect(() => { clearReturning(); dropListView(BOOKINGS_VIEW_KEY); }, []);

  useEffect(() => {
    if (!claims) return undefined;
    return listenToBookings(claims.tenantId, (rows) => { setBookings(rows); setError(false); setLoading(false); }, () => { setError(true); setLoading(false); }, max);
  }, [claims, max]);

  const serviceIds = useMemo(() => [...new Set(bookings.map((b) => b.serviceId))].sort(), [bookings]);
  // A service that no longer has bookings cannot stay chosen: the list would be empty with no way to see why.
  useEffect(() => { if (!loading && serviceId && !serviceIds.includes(serviceId)) onFilter({ serviceId: "" }); }, [loading, serviceId, serviceIds]);
  const [bays, setBays] = useState<{ id: string; name: string }[]>([]);
  const studioKey = [...new Set(bookings.map((b) => b.studioId))].sort().join(",");
  useEffect(() => {
    if (!studioKey) return undefined;
    let live = true;
    void Promise.all(studioKey.split(",").map((id) => getStudioConfig(id).catch(() => null))).then((all) => { if (live) setBays(all.flatMap((c) => c?.bays ?? [])); });
    return () => { live = false; };
  }, [studioKey]);

  const names = useLabels(COLLECTIONS.customers(), bookings.map((b) => b.customerId), (d) => (d as Customer).name);
  const cars = useRecords(COLLECTIONS.vehicles(), useMemo(() => bookings.map((b) => b.vehicleId), [bookings]), carFromRecord, noCar);
  const works = useLabels(COLLECTIONS.services(), bookings.map((b) => b.serviceId), (d) => (d as Service).name);
  const carOf = (b: Booking) => b.vehicleSnapshot ?? cars[b.vehicleId] ?? null;
  const nameOf = (b: Booking) => names[b.customerId] ?? "Customer";

  // A booking ID like AD-7K2M-9XQP lists every booking with that code. The code is not unique by guarantee.
  const byCode = matchBookingCode(bookings, search);
  const q = search.trim().toLowerCase().replace(/\s/g, "");
  const found = byCode ? byCode.matches : bookings.filter((b) => {
    if ((status && b.status !== status) || (date && b.scheduledDate !== date) || (serviceId && b.serviceId !== serviceId)) return false;
    return !q || [b.id, vehicleSnapshotLabel(carOf(b)), carOf(b)?.registrationNumber, names[b.customerId]].filter(Boolean).join(" ").toLowerCase().replace(/\s/g, "").includes(q);
  });
  const sorted = [...found].sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  // Cancelled bookings sit in their own closed group, so the live list stays clean.
  const apart = status !== "CANCELLED";

  const row = (b: Booking): VisitRow => {
    const owed = b.status === "CANCELLED" && typeof b.manualRefundDuePaise === "number" && b.manualRefundDuePaise > 0 ? `Refund owed ${formatPaise(b.manualRefundDuePaise)}` : null;
    const money = b.cancelIntent?.state === "waiting" || b.cancelIntent?.state === "needs_review" ? "Cancellation requested" : membershipCoveredLabel(b) ?? b.paymentStatus;
    const missed = isBookingMissed(b), extra = (b.lines?.length ?? 1) - 1, bay = bayLabel(b.bayId, bays);
    return {
      id: b.id, car: vehicleSnapshotLabel(carOf(b)) || "Car", color: carOf(b)?.color ?? null,
      sub: [date ? formatTime(b.scheduledAt) : `${formatDate(b.scheduledAt).replace(` ${today.slice(0, 4)}`, "")}, ${formatTime(b.scheduledAt)}`, `${works[b.serviceId] ?? "Service"}${extra > 0 ? ` and ${extra} more` : ""}`, nameOf(b), carOf(b)?.registrationNumber ? formatPlate(carOf(b)?.registrationNumber ?? "") : "", bay, missed ? "Missed" : statusLabel(b.status)].filter(Boolean).join(", "),
      end: owed ?? (money === "Cancellation requested" || membershipCoveredLabel(b) ? money : `${formatPaise(b.totalAmount)}${money === "paid" || !b.totalAmount ? "" : ", not paid"}`),
      tone: owed || missed || money === "Cancellation requested" ? "late" : money === "paid" || membershipCoveredLabel(b) ? "ok" : "plain",
    };
  };
  const open = (id: string) => { saveListView(BOOKINGS_VIEW_KEY, { status, date, serviceId, search }); router.push(`/bookings/${id}`); };
  // Every date, not just the day shown: anything a customer is waiting on the office for.
  const waiting = bookings.flatMap((b) => { const need = bookingNeed(b as Parameters<typeof bookingNeed>[0]); return need ? [{ b, need }] : []; }).sort((x, y) => x.b.scheduledAt.localeCompare(y.b.scheduledAt))
    .map(({ b, need }) => ({ id: b.id, title: vehicleSnapshotLabel(carOf(b)) || "Car", sub: `${nameOf(b)}, ${formatDate(b.scheduledAt)}, ${formatTime(b.scheduledAt)}`, need }));

  if (error) return <p role="alert" className="of-error">Bookings could not load. Refresh to try again.</p>;
  if (loading) return <p role="status" className="of-soft">Loading bookings</p>;
  return (
    <BookingsView today={today} filters={filters} onFilter={onFilter} services={serviceIds.map((id) => [id, works[id] ?? "Service"])} waiting={waiting}
      rows={sorted.filter((b) => !apart || b.status !== "CANCELLED").map(row)} cancelled={apart ? sorted.filter((b) => b.status === "CANCELLED").map(row) : []}
      codeNote={!byCode ? null : byCode.matches.length === 0 ? "No booking here has this ID. Try older bookings." : byCode.ambiguous ? `${byCode.matches.length} bookings share this ID. Check the name and plate first.` : null}
      older={bookings.length >= max} onOlder={() => setMax((m) => m + BOOKINGS_LIST_LIMIT)} onOpen={open} onAdd={() => router.push("/bookings/new")}>
      <WeekWindows studioId={claims?.studioId ?? FIRST_STUDIO_ID} today={today} />
    </BookingsView>
  );
}
