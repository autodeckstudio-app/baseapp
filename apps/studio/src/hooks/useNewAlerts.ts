import { useEffect, useState } from "react";
import { useAuth } from "./useAuth";
import { alertsSeenAt, countNew, listenToMyAlerts } from "../lib/alerts-service";

/** How many alerts arrived since this person last opened Alerts on this device. */
export function useNewAlerts(): number {
  const auth = useAuth();
  const [n, setN] = useState(0);
  const tenantId = auth.status === "ready" ? auth.claims.tenantId : null;
  const uid = auth.status === "ready" ? auth.user.uid : null;
  useEffect(() => {
    if (!tenantId || !uid) return;
    return listenToMyAlerts(tenantId, uid, (a) => setN(countNew(a, alertsSeenAt())), () => setN(0));
  }, [tenantId, uid]);
  return n;
}
