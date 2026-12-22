"use client";

import { useCallback, useEffect, useState } from "react";
import type { StoreProduct } from "@autodeck/core";
import { listStoreProducts, saveStoreProduct, saveStoreSettings, storeNotLive, STORE_NOT_OPEN, type StoreSettingsView } from "../../../lib/store-service";
import { useAdminAuth } from "../../../lib/auth-context";
import { StoreView } from "../../../experience/StoreView";

const msg = (e: unknown, fail: string) => (e instanceof Error && e.message && !/^internal$/i.test(e.message) ? e.message : fail);

export default function StorePage() {
  const { claims } = useAdminAuth();
  const [settings, setSettings] = useState<StoreSettingsView | null>(null);
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { const r = await listStoreProducts(); setSettings(r.settings); setProducts(r.products); }
    catch (e) { if (storeNotLive(e)) setMessage(STORE_NOT_OPEN); else setError("Couldn't load the store. Refresh to try again."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { if (claims) void load(); }, [claims, load]);

  async function run(action: () => Promise<unknown>, ok: string, fail: string): Promise<boolean> {
    setBusy(true); setError(null); setMessage(null);
    try { await action(); setMessage(ok); await load(); return true; }
    catch (e) { setError(msg(e, fail)); return false; }
    finally { setBusy(false); }
  }

  return (
    <StoreView
      settings={settings}
      products={products}
      isAdmin={claims?.role === "admin" || claims?.role === "superadmin"}
      loading={loading}
      busy={busy}
      error={error}
      message={message}
      onSaveSettings={(s) => void run(() => saveStoreSettings(s), s.open ? "Store saved. Customers can shop now." : "Store saved. It is closed to customers.", "Couldn't save the store.")}
      onSaveProduct={(input) => run(() => saveStoreProduct(input), input.productId ? "Item saved." : "Item added.", "Couldn't save the item.")}
    />
  );
}
