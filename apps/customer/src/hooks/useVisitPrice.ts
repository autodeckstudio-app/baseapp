// The server's price for the services chosen together. The phone never adds prices up.
import { useEffect, useState } from "react";
import type { Service, VehicleCategory } from "@autodeck/core";
import { previewSelectionPrice } from "../lib/selection-price-preview";

export interface VisitPrice { total: number | null; loading: boolean; failed: boolean; retry: () => void }

export function useVisitPrice(services: readonly Service[], category: VehicleCategory | null, on = true): VisitPrice {
  const ask = on && services.length > 0 && category !== null;
  const key = ask ? JSON.stringify([category, services.map((s) => [s.id, s.basePrice, s.priceOnRequest ?? false])]) : null;
  const [state, setState] = useState<{ key: string; total: number | null; failed: boolean } | null>(null), [tries, setTries] = useState(0);
  useEffect(() => {
    if (!key || !category) return;
    let alive = true;
    setState(null);
    const read = () => previewSelectionPrice([...services], category);
    // One quiet second try: a phone that just woke up often loses the first call.
    read().catch(() => new Promise<Awaited<ReturnType<typeof read>>>((yes, no) => { setTimeout(() => (alive ? read().then(yes, no) : no(new Error("closed"))), 900); })).then(
      (r) => { if (alive) setState({ key, total: Number.isSafeInteger(r.total) && r.total >= 0 ? r.total : null, failed: !(Number.isSafeInteger(r.total) && r.total >= 0) }); },
      () => { if (alive) setState({ key, total: null, failed: true }); },
    );
    return () => { alive = false; };
  }, [key, tries]);
  const mine = state?.key === key ? state : null;
  return { total: mine?.total ?? null, loading: ask && !mine, failed: mine?.failed ?? false, retry: () => setTries((n) => n + 1) };
}
