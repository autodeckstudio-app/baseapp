// This week's hours for the signed-in staff member, Monday to Sunday. Read once a day; today comes live from useMyDay.
import { useEffect, useState } from "react";
import { doc, getDoc } from "firebase/firestore";
import { COLLECTIONS } from "@autodeck/database";
import type { AttendanceRecord } from "@autodeck/core";
import { db } from "../lib/firebase";
import { weekDays } from "../lib/my-week";

export function useMyWeek(tenantId: string | null, employeeId: string | null, today: string): Record<string, AttendanceRecord> {
  const key = tenantId && employeeId ? `${tenantId}|${employeeId}|${today}` : "";
  const [read, setRead] = useState<{ key: string; days: Record<string, AttendanceRecord> }>({ key: "", days: {} });
  useEffect(() => {
    if (!key) return undefined;
    let live = true;
    const past = weekDays(today).filter((d) => d < today);
    // A day without a record cannot be read, which is the same as no hours that day.
    void Promise.all(past.map((d) => getDoc(doc(db, COLLECTIONS.attendance(), `${tenantId}__${employeeId}__${d}`)).then((s) => (s.exists() ? ([d, s.data() as AttendanceRecord] as const) : null), () => null)))
      .then((rows) => { if (live) setRead({ key, days: Object.fromEntries(rows.filter((r) => r !== null)) }); });
    return () => { live = false; };
  }, [key]);
  return read.key === key ? read.days : {};
}
