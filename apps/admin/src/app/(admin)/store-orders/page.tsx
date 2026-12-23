"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { StoreProduct } from "@autodeck/core";
import {
  exchangeStoreItem, linkStoreOrderToJob, listStoreOrders, listStoreProducts, refundStoreOrder, storeNotLive, STORE_NOT_OPEN, updateStoreOrder, type AdminStoreOrder, type FittingVisit,
} from "../../../lib/store-service";
import { useAdminAuth } from "../../../lib/auth-context";
import { StoreOrdersView } from "../../../experience/StoreOrdersView";
import { StoreOrderPanel } from "../../../experience/StoreOrderPanel";

const msg = (e: unknown, fail: string) => (e instanceof Error && e.message && !/^internal$/i.test(e.message) ? e.message : fail);

export default function StoreOrdersPage() {
  const { claims } = useAdminAuth();
  const router = useRouter();
  const [orders, setOrders] = useState<AdminStoreOrder[]>([]);
  const [visits, setVisits] = useState<FittingVisit[]>([]);
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [o, p] = await Promise.all([listStoreOrders(), listStoreProducts()]);
      setOrders(o.orders); setVisits(o.visits); setProducts(p.products);
    } catch (e) { if (storeNotLive(e)) setMessage(STORE_NOT_OPEN); else setError("Couldn't load store orders. Refresh to try again."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { if (claims) void load(); }, [claims, load]);

  async function run(action: () => Promise<unknown>, ok: string, fail: string, close = true) {
    setBusy(true); setError(null); setMessage(null);
    try { await action(); setMessage(ok); await load(); if (close) setOpenId(null); }
    catch (e) { setError(msg(e, fail)); }
    finally { setBusy(false); }
  }

  const open = orders.find((o) => o.id === openId);
  return (
    <StoreOrdersView
      orders={orders}
      loading={loading}
      busy={busy}
      error={open ? null : error}
      message={message}
      onStep={(o, to) => void run(() => updateStoreOrder({ orderId: o.id, status: to }), `${o.number} updated.`, "Couldn't update the order.")}
      onOpen={(id) => { setError(null); setOpenId(id); }}
      panel={open ? (
        <StoreOrderPanel
          key={open.id}
          order={open}
          products={products}
          visits={visits}
          isAdmin={claims?.role === "admin"}
          busy={busy}
          error={error}
          onClose={() => { setOpenId(null); setError(null); }}
          onPay={(o, payment, finish) => void run(() => updateStoreOrder({ orderId: o.id, payment, ...(finish ? { status: "completed" } : {}) }), finish ? `${o.number} paid and done.` : `Payment recorded for ${o.number}.`, "Couldn't record the payment.")}
          onCancel={(o) => void run(() => updateStoreOrder({ orderId: o.id, status: "cancelled" }), `${o.number} cancelled. Its items are back on sale.`, "Couldn't cancel the order.")}
          onLink={(o, jobId) => void run(() => linkStoreOrderToJob({ orderId: o.id, jobId }), jobId ? `${o.number} is on that visit.` : `${o.number} is off the visit.`, "Couldn't choose the visit.", false)}
          onRefund={(o, r) => void run(() => refundStoreOrder({ orderId: o.id, ...r }), `Refund recorded for ${o.number}.`, "Couldn't record the refund.")}
          onExchange={(o, x) => void run(() => exchangeStoreItem({ orderId: o.id, unused: true, ...x }), `Exchanged. The new sale is in the list.`, "Couldn't exchange the item.")}
          onOpenBill={(id) => router.push(`/invoices/${id}`)}
          onOpenJob={(id) => router.push(`/jobs/${id}`)}
        />
      ) : null}
    />
  );
}
