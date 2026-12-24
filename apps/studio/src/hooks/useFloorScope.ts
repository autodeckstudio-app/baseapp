import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { COLLECTIONS } from "@autodeck/database";
import type { Employee, StaffTeam } from "@autodeck/core";
import { db } from "../lib/firebase";
import { rememberName } from "../lib/last-person";
import { useAuth } from "./useAuth";
import { scopeBayTypes } from "../lib/team-scope";

const KEY = "autodeck.floor.showAll";
const readAll = () => { try { return globalThis.localStorage?.getItem(KEY) === "1"; } catch { return false; } };

/** The signed-in person's team (set by the office) and their own "All" switch, remembered on this device. */
export function useFloorScope(): { team: StaffTeam | null; showAll: boolean; setShowAll: (v: boolean) => void; types: readonly string[] | null } {
  const auth = useAuth();
  const uid = auth.status === "ready" ? auth.user.uid : null;
  const tenantId = auth.status === "ready" ? auth.claims.tenantId : null;
  const [team, setTeam] = useState<StaffTeam | null>(null);
  const [showAll, setAll] = useState(readAll);
  useEffect(() => {
    setTeam(null);
    if (!uid || !tenantId) return undefined;
    // Read errors leave the whole floor showing: the team only narrows the view, it never blocks work.
    return onSnapshot(query(collection(db, COLLECTIONS.employees()), where("tenantId", "==", tenantId), where("authUid", "==", uid)), (snap) => {
      const me = snap.docs[0]?.data() as Employee | undefined;
      setTeam(me?.team ?? null);
      if (me?.name) rememberName(me.name);
    }, () => setTeam(null));
  }, [uid, tenantId]);
  const setShowAll = (v: boolean) => { setAll(v); try { globalThis.localStorage?.setItem(KEY, v ? "1" : "0"); } catch { /* per-device convenience only */ } };
  return { team, showAll, setShowAll, types: scopeBayTypes(team, showAll) };
}
