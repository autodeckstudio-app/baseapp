"use client";

import { useEffect, useState } from "react";
import { httpsCallable } from "firebase/functions";
import { clientMustUpdate } from "@autodeck/core";
import { functions } from "../lib/firebase";

/** Asks the backend once which contract it serves; tells the office to reload when this tab is too old. */
export function ContractUpdateNotice() {
  const [stale, setStale] = useState(false);
  useEffect(() => {
    let active = true;
    httpsCallable(functions, "getBackendInfo")({}).then((r) => { if (active) setStale(clientMustUpdate(r.data)); }, () => undefined);
    return () => { active = false; };
  }, []);
  if (!stale) return null;
  return (
    <div role="alert" className="ax-card" style={{ margin: "12px 0", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
      <span>A new version of Admin is ready.</span>
      <button type="button" className="ax-button" onClick={() => window.location.reload()}>Reload</button>
    </div>
  );
}
