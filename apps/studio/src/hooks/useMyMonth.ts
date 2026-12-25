// The signed-in person's own days, salary, extra time and days off for a month. The server works it all out.
import { useCallback, useEffect, useRef, useState } from "react";
import { httpsCallable } from "firebase/functions";
import type { MyMonth } from "@autodeck/core";
import { functions } from "../lib/firebase";

export function useMyMonth(who: string | null, month: string): { data: MyMonth | null; failed: boolean; reload: () => Promise<void> } {
  const key = who ? `${who}|${month}` : "";
  const live = useRef(key); live.current = key;
  const [read, setRead] = useState<{ key: string; data: MyMonth | null; failed: boolean }>({ key: "", data: null, failed: false });
  const reload = useCallback(async () => {
    if (!key) return;
    try {
      const { data } = await httpsCallable<{ month: string }, MyMonth>(functions, "getMyMonth")({ month });
      if (live.current === key) setRead({ key, data, failed: false });
    } catch { if (live.current === key) setRead((r) => ({ key, data: r.key === key ? r.data : null, failed: true })); }
  }, [key, month]);
  useEffect(() => { void reload(); }, [reload]);
  return read.key === key ? { data: read.data, failed: read.failed, reload } : { data: null, failed: false, reload };
}
