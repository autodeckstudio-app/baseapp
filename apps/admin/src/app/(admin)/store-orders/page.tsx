"use client";

import { useCallback, useEffect, useState } from "react";
import { listStoreOrders, storeNotLive, STORE_NOT_OPEN, updateStoreOrder, type AdminStoreOrder } from "../../../lib/store-service";
import { useAdminAuth } from "../../../lib/auth-context";
import { StoreOrdersView } from "../../../experience/StoreOrdersView";

const msg = (e: unknown, fail: string) => (e instanceof Error && e.message && !/^internal$/i.test(e.message) ? e.message : fail);

export default function StoreOrdersPage() {
  const { claims } = useAdminAuth();
  const [orders, setOrders] = useState<AdminStoreOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { setOrders(await listStoreOrders()); }
    catch (e) { if (storeNotLive(e)) setMessage(STORE_NOT_OPEN); else setError("Couldn't load store orders. Refresh to try again."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { if (claims) void load(); }, [claims, load]);

  async function run(action: () => Promise<unknown>, ok: string, fail: string) {
    setBusy(true); setError(null); setMessage(null);
    try { await action(); setMessage(ok); await load(); }
    catch (e) { setError(msg(e, fail)); }
    finally { setBusy(false); }
  }

  return (
    <StoreOrdersView
      orders={orders}
      loading={loading}
      busy={busy}
      error={error}
      message={message}
      onStep={(o, to) => void run(() => updateStoreOrder({ orderId: o.id, status: to }), to === "cancelled" ? `${o.number} cancelled. Stock is back.` : `${o.number} updated.`, "Couldn't update the order.")}
      onPaid={(o) => void run(() => updateStoreOrder({ orderId: o.id, paid: true }), `Payment recorded for ${o.number}.`, "Couldn't record the payment.")}
      onFinish={(o) => void run(() => updateStoreOrder({ orderId: o.id, paid: true, status: "completed" }), `${o.number} paid and done.`, "Couldn't finish the order.")}
    />
  );
}
