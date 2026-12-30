// A list read once goes stale on a screen that stays open all day. Read it again each minute, and when the
// owner comes back to the app. Never while nobody is looking.
import { useEffect, useRef } from "react";

export function useKeepFresh(on: boolean, read: () => void): void {
  const latest = useRef(read);
  latest.current = read;
  useEffect(() => {
    if (!on) return undefined;
    const again = () => { if (document.visibilityState === "visible") latest.current(); };
    const timer = window.setInterval(again, 60_000);
    document.addEventListener("visibilitychange", again);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", again); };
  }, [on]);
}
