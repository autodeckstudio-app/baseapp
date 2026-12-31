import { COLLECTIONS } from "@autodeck/database";
import { useEffect, useRef, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "../lib/firebase";
import { useAuth } from "./useAuth";
import { invalidateCatalogueDisplayReads } from "../lib/catalogue-service";

type Channel = { listeners: Set<() => void>; stop: () => void };
const channels = new Map<string, Channel>();

// All mounted screens in a session share the same publication boundary.
// Invalidate before notifying anyone so all readers join the same new request.
function subscribe(scope: string, tenantId: string, notify: () => void) {
  let channel = channels.get(scope);
  if (!channel) {
    const current: Channel = { listeners: new Set([notify]), stop: () => undefined };
    channels.set(scope, current);
    let version: string | undefined;
    current.stop = onSnapshot(doc(db, COLLECTIONS.cataloguePublishedVersions(), tenantId), { includeMetadataChanges: true }, snapshot => {
      if (channels.get(scope) !== current || snapshot.metadata.fromCache) return;
      const next = snapshot.exists() ? snapshot.data()["publishId"] as string | undefined : undefined;
      if (next === version) return;
      version = next;
      invalidateCatalogueDisplayReads();
      for (const listener of current.listeners) listener();
    }, () => {
      // Firestore terminates a failed listener. Future mounts may open a new one.
      if (channels.get(scope) === current) channels.delete(scope);
    });
    channel = current;
  } else channel.listeners.add(notify);
  const active = channel;
  return () => {
    active.listeners.delete(notify);
    if (active.listeners.size) return;
    if (channels.get(scope) === active) channels.delete(scope);
    active.stop();
  };
}

export function useCataloguePublication(onChange?: () => void) {
  const auth = useAuth();
  const [revision, setRevision] = useState(0);
  const latest = useRef(onChange);
  latest.current = onChange;
  const tenantId = auth.status === "ready" ? auth.claims.tenantId : "";
  const scope = auth.status === "ready" ? JSON.stringify([auth.user.uid, tenantId]) : "";
  useEffect(() => {
    if (!scope || !tenantId) return;
    return subscribe(scope, tenantId, () => { setRevision(n => n + 1); latest.current?.(); });
  }, [scope, tenantId]);
  return revision;
}
