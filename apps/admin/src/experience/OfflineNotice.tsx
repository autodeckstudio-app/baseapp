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
    <div role="alert" data-testid="offline-notice" className="of-card of-alert">
      No internet. Nothing saves until it is back.
    </div>
  );
}
