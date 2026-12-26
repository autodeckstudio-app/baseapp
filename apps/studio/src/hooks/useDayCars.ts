// Everything about one day: planned visits, booked cars that have not arrived, and the cars already on that day's list.
import { useCallback, useEffect, useState } from "react";
import { useFocusEffect } from "expo-router";
import type { Booking, ServiceJob, VisitRequestRead } from "@autodeck/core";
import { listenToBookingsByDate, listenToJobsByDate } from "../lib/studio-service";
import { bookedNotArrived } from "../lib/calendar-bookings";
import { getExpectedVisits } from "../lib/expected-visits";

export interface DayCars { visits: VisitRequestRead[]; bookings: Booking[]; jobs: ServiceJob[]; loading: boolean; error: boolean; retry: () => void; replace: (v: VisitRequestRead) => void }

export function useDayCars(tenantId: string | null, studioId: string | null, day: string): DayCars {
  const scope = `${tenantId}:${studioId}:${day}`;
  const [visits, setVisits] = useState<{ scope: string; rows: VisitRequestRead[] } | null>(null);
  const [jobs, setJobs] = useState<{ scope: string; rows: ServiceJob[] } | null>(null);
  const [bookings, setBookings] = useState<{ scope: string; rows: Booking[] } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!tenantId || !studioId) return undefined;
    setFailed(null);
    const bad = () => setFailed(scope);
    const stops = [
      listenToJobsByDate(tenantId, studioId, day, (rows) => setJobs({ scope, rows }), bad, true),
      listenToBookingsByDate(tenantId, studioId, day, (rows) => setBookings({ scope, rows }), bad),
    ];
    return () => stops.forEach((stop) => stop());
  }, [tenantId, studioId, day, scope, attempt]);

  // Planned visits come from the server, so they are asked for again each time the page is opened.
  useFocusEffect(useCallback(() => {
    if (!studioId) return undefined;
    let active = true;
    getExpectedVisits(studioId, day).then((r) => { if (active) setVisits({ scope, rows: r.requests }); }, () => { if (active) setFailed(scope); });
    return () => { active = false; };
  }, [studioId, day, scope, attempt]));

  const now = <T,>(s: { scope: string; rows: T[] } | null): T[] | null => (s?.scope === scope ? s.rows : null);
  const j = now(jobs), v = now(visits), b = now(bookings);
  const error = failed === scope;
  return {
    visits: v ?? [], jobs: j ?? [], bookings: b && j ? (bookedNotArrived(b, j) as Booking[]) : [],
    loading: !error && (!j || !v || !b), error,
    retry: () => { setFailed(null); setAttempt((n) => n + 1); },
    replace: (row) => setVisits((old) => (old ? { ...old, rows: old.rows.map((r) => (r.id === row.id ? row : r)) } : old)),
  };
}
