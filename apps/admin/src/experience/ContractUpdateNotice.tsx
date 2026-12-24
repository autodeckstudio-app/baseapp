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
    <div role="alert" className="of-card of-strip of-alert">
      <b>A new version is ready</b>
      <button type="button" className="of-btn of-btn--small" onClick={() => window.location.reload()}>Reload</button>
    </div>
  );
}
