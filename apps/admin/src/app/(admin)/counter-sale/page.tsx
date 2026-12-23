"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { StoreProduct } from "@autodeck/core";
import { createCounterSale, listStoreProducts, newClientKey, storeNotLive, STORE_NOT_OPEN, type AdminStoreOrder } from "../../../lib/store-service";
import { findCustomerByPhone, normalizePhone } from "../../../lib/membership-service";
import { useAdminAuth } from "../../../lib/auth-context";
import { CounterSaleView, emptySale, type SaleDraft } from "../../../experience/CounterSaleView";

const msg = (e: unknown, fail: string) => (e instanceof Error && e.message && !/^internal$/i.test(e.message) ? e.message : fail);

export default function CounterSalePage() {
  const { claims } = useAdminAuth();
  const router = useRouter();
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [draft, setDraft] = useState<SaleDraft>(emptySale);
  const [sold, setSold] = useState<AdminStoreOrder | null>(null);
  // The same key is sent until a sale goes through, so a retry never sells twice.
  const key = useRef(newClientKey());

  const load = useCallback(async () => {
    try { setProducts((await listStoreProducts()).products); }
    catch (e) { if (storeNotLive(e)) setMessage(STORE_NOT_OPEN); else setError("Couldn't load the items. Refresh to try again."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { if (claims) void load(); }, [claims, load]);

  async function findCustomer(phone: string) {
    if (!claims) return;
    const c = await findCustomerByPhone(claims.tenantId, normalizePhone(phone)).catch(() => null);
    if (c) setDraft((d) => (d.phone === phone ? { ...d, customer: { id: c.id, name: c.name || phone } } : d));
  }

  return (
    <CounterSaleView
      products={products}
      isAdmin={claims?.role === "admin"}
      loading={loading}
      busy={busy}
      error={error}
      message={message}
      sold={sold}
      draft={draft}
      onDraft={(d) => { setDraft(d); setError(null); }}
      onFindCustomer={(phone) => void findCustomer(phone)}
      onSell={(input) => void (async () => {
        setBusy(true); setError(null);
        try { setSold(await createCounterSale({ ...input, clientKey: key.current })); key.current = newClientKey(); void load(); }
        catch (e) { setError(msg(e, "Couldn't save the sale. Check Orders before trying again.")); }
        finally { setBusy(false); }
      })()}
      onNew={() => { setSold(null); setDraft(emptySale()); }}
      onOpenBill={(id) => router.push(`/invoices/${id}`)}
    />
  );
}
