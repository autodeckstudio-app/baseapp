"use client";

import { useEffect, useState } from "react";

/** True while the browser says there is a connection. */
export function useBrowserOnline(): boolean {
  const [on, setOn] = useState(true);
  useEffect(() => {
    setOn(navigator.onLine !== false);
    const up = () => setOn(true);
    const down = () => setOn(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => { window.removeEventListener("online", up); window.removeEventListener("offline", down); };
  }, []);
  return on;
}

/** Tells the office plainly when the internet drops, so a failed save is not a surprise. Goes away by itself. */
export function OfflineNotice() {
  const online = useBrowserOnline();
  if (online) return null;
  return (
    <div role="alert" data-testid="offline-notice" className="ax-card" style={{ margin: "12px 0", padding: "14px 16px", fontWeight: 700 }}>
      No internet. Changes will not save until you reconnect. Counts on this page may be out of date.
    </div>
  );
}
