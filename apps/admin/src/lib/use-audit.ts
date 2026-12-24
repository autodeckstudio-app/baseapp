"use client";

import { useEffect, useMemo, useState } from "react";
import { collection, getDocs, limit, query, where } from "firebase/firestore";
import type { AuditLog, Employee } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { useAdminAuth } from "./auth-context";
import { listenToAuditLog, listenToPriceChanges } from "./audit-service";
import { db } from "./firebase";
import { listStaff } from "./staff-service";

type Names = Record<string, string>;
/** The record of changes, with people and records named. `prices` reads its own list, so an old price change is never pushed out by newer ones. */
export function useAudit(prices: boolean) {
  const { claims, user } = useAdminAuth();
  const [entries, setEntries] = useState<AuditLog[] | null>(null);
  const [priceRows, setPriceRows] = useState<AuditLog[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [labels, setLabels] = useState<Names>({});
  const [customers, setCustomers] = useState<Names>({});
  const [staff, setStaff] = useState<Employee[]>([]);
  const tenantId = claims?.tenantId;
  const failed = () => setError("The record of changes could not load. Check your internet and refresh.");

  useEffect(() => {
    if (!tenantId) return undefined;
    listStaff(tenantId).then(setStaff).catch(() => setStaff([]));
    return listenToAuditLog(tenantId, (rows) => { setError(null); setEntries(rows); }, failed);
  }, [tenantId]);
  useEffect(() => (tenantId && prices ? listenToPriceChanges(tenantId, (rows) => { setError(null); setPriceRows(rows); }, failed) : undefined), [tenantId, prices]);

  useEffect(() => {
    if (!tenantId) return;
    void Promise.all(["customers", "vehicles", "bookings", "invoices", "jobs", "papers"].map(async (name) => {
      const snap = await getDocs(query(collection(db, name), where("tenantId", "==", tenantId), limit(500)));
      return { name, docs: snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Record<string, unknown>) };
    })).then((groups) => {
      const next: Names = {}, people: Names = {}, vehicles: Names = {};
      for (const group of groups) for (const r of group.docs) {
        if (group.name === COLLECTIONS.customers()) { people[String(r["authUid"] || r["id"])] = String(r["name"] || "Customer"); next[`customer:${r["id"]}`] = String(r["name"] || "Customer"); }
        if (group.name === COLLECTIONS.vehicles()) { vehicles[String(r["id"])] = String(r["registrationNumber"] || "Vehicle"); next[`vehicle:${r["id"]}`] = `${r["make"] ?? ""} ${r["model"] ?? ""} ${r["registrationNumber"] ?? ""}`.trim(); }
      }
      for (const group of groups) for (const r of group.docs) {
        const plate = vehicles[String(r["vehicleId"])] || (r["vehicleSnapshot"] as Record<string, unknown> | undefined)?.["registrationNumber"] || "";
        const person = people[String(r["customerId"])] || "";
        const whose = plate || person || String(r["id"]).slice(0, 8);
        if (group.name === COLLECTIONS.papers()) next[`paper:${r["id"]}`] = `${r["kind"] || "Document"} for ${whose}`;
        if (group.name === COLLECTIONS.bookings()) next[`booking:${r["id"]}`] = `booking for ${whose}`;
        if (group.name === COLLECTIONS.invoices()) next[`invoice:${r["id"]}`] = `bill ${r["invoiceNumber"] || String(r["id"]).slice(0, 8)}${person ? ` for ${person}` : ""}`;
        if (group.name === COLLECTIONS.jobs()) next[`job:${r["id"]}`] = next[`servicejob:${r["id"]}`] = `visit for ${whose}`;
      }
      setLabels(next); setCustomers(people);
    }).catch(() => undefined);
  }, [tenantId]);

  /** A person's name where the team list knows their account. */
  const who = useMemo(() => {
    const m: Names = { ...customers, system: "AutoDeck" };
    if (user) m[user.uid] = user.displayName || user.email || "Owner";
    for (const s of staff) if (s.authUid) m[s.authUid] = s.name;
    return m;
  }, [staff, customers, user]);
  return { entries, priceRows, error, who, labels };
}
