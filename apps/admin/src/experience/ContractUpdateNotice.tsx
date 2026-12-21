"use client";

import { useEffect, useState } from "react";
import { clientMustUpdate } from "@autodeck/core";
import { askBackend } from "../lib/backend-info";

/** Asks the backend once which contract it serves; tells the office to reload when this tab is too old. */
export function ContractUpdateNotice() {
  const [stale, setStale] = useState(false);
  useEffect(() => {
    let active = true;
    askBackend().then((info) => { if (active) setStale(clientMustUpdate(info)); }, () => undefined);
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
