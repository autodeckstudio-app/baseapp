"use client";

import { collection, onSnapshot, query, where, type Unsubscribe } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import type { AttendanceRecord, AttendanceStatus } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { db, functions } from "./firebase";

/** Live attendance for one studio and business date (YYYY-MM-DD, Kolkata). */
export function listenToAttendance(
  tenantId: string,
  studioId: string,
  date: string,
  onData: (records: AttendanceRecord[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const q = query(
    collection(db, COLLECTIONS.attendance()),
    where("tenantId", "==", tenantId),
    where("studioId", "==", studioId),
    where("date", "==", date),
  );
  return onSnapshot(q, (snap) => onData(snap.docs.map((d) => d.data() as AttendanceRecord)), onError);
}

export async function markAttendance(input: {
  employeeId: string;
  date: string;
  status: AttendanceStatus;
  notes?: string;
  times?: { in: string; out: string | null };
}): Promise<{ id: string }> {
  const fn = httpsCallable<typeof input, { id: string }>(functions, "markAttendance");
  return (await fn(input)).data;
}
