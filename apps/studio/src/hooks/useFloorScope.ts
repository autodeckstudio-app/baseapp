import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { COLLECTIONS } from "@autodeck/database";
import type { Employee } from "@autodeck/core";
import { db } from "../lib/firebase";
import { rememberName } from "../lib/last-person";
import { useAuth } from "./useAuth";
import { scopeBayTypes, type FloorPart } from "../lib/team-scope";

const KEY = "autodeck.floor.showAll";
const readAll = () => { try { return globalThis.localStorage?.getItem(KEY) === "1"; } catch { return false; } };

/** What the signed-in person works on (set by the office) and their own "All" switch, remembered on this device. */
export function useFloorScope(): { /** They have their own part of the floor, so "Mine" and "All" differ. */ scoped: boolean; showAll: boolean; setShowAll: (v: boolean) => void; types: readonly string[] | null } {
  const auth = useAuth();
  const uid = auth.status === "ready" ? auth.user.uid : null;
  const tenantId = auth.status === "ready" ? auth.claims.tenantId : null;
  const [part, setPart] = useState<FloorPart>({});
  const [showAll, setAll] = useState(readAll);
  useEffect(() => {
    setPart({});
    if (!uid || !tenantId) return undefined;
    // Read errors leave the whole floor showing: their work only narrows the view, it never blocks work.
    return onSnapshot(query(collection(db, COLLECTIONS.employees()), where("tenantId", "==", tenantId), where("authUid", "==", uid)), (snap) => {
      const me = snap.docs[0]?.data() as Employee | undefined;
      setPart({ work: me?.work, team: me?.team });
      if (me?.name) rememberName(me.name);
    }, () => setPart({}));
  }, [uid, tenantId]);
  const setShowAll = (v: boolean) => { setAll(v); try { globalThis.localStorage?.setItem(KEY, v ? "1" : "0"); } catch { /* per-device convenience only */ } };
  return { scoped: scopeBayTypes(part, false) !== null, showAll, setShowAll, types: scopeBayTypes(part, showAll) };
}
