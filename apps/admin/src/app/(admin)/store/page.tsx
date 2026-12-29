"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useKeepFresh } from "../../../lib/use-keep-fresh";
import { useRouter, useSearchParams } from "next/navigation";
import { FIRST_STUDIO_ID, type InventoryItem, type InventoryTxn, type StoreProduct } from "@autodeck/core";
import {
  createCounterSale, exchangeStoreItem, linkStoreOrderToJob, listStoreOrders, listStoreProducts, refundStoreOrder, saveStoreProduct, saveStoreSettings,
  storeNotLive, STORE_NOT_OPEN, updateStoreOrder, type AdminStoreOrder, type FittingVisit, type StoreSettingsView,
} from "../../../lib/store-service";
import { addInventoryItem, listenToInventory, listenToItemTxns, recordInventoryTxn, setInventoryItemActive } from "../../../lib/inventory-service";
import { findCustomerByPhone, normalizePhone } from "../../../lib/membership-service";
import { useAdminAuth } from "../../../lib/auth-context";
import { ItemPanel, STORE_FILTERS, StoreOpenPanel, StoreView, type StoreFilter, type StoreOpen } from "../../../experience/StoreView";
import { AddMaterialPanel, StockPanel } from "../../../experience/StockPanel";
import { StoreOrderPanel } from "../../../experience/StoreOrderPanel";
import { SellPanel } from "../../../experience/SellPanel";

function StorePageContent() {
  const { claims } = useAdminAuth();
  const router = useRouter();
  const params = useSearchParams();
  const studioId = claims?.studioId ?? FIRST_STUDIO_ID;
  const isAdmin = claims?.role === "admin";
  const [settings, setSettings] = useState<StoreSettingsView | null>(null);
  const [products, setProducts] = useState<StoreProduct[] | null>(null);
  const [orders, setOrders] = useState<AdminStoreOrder[] | null>(null);
  const [visits, setVisits] = useState<FittingVisit[]>([]);
  const [stock, setStock] = useState<InventoryItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [closed, setClosed] = useState<string | null>(null);
  const [filter, setFilter] = useState<StoreFilter>("all");
  const [open, setOpen] = useState<StoreOpen | null>(null);
  // The last thing opened stays drawn while its panel slides away.
  const [shown, setShown] = useState(false);
  const [sell, setSell] = useState(false);

  const load = useCallback(async () => {
    try {
      const [p, o] = await Promise.all([listStoreProducts(), listStoreOrders()]);
      setSettings(p.settings); setProducts(p.products); setOrders(o.orders); setVisits(o.visits); setError(null);
    } catch (e) { if (storeNotLive(e)) setClosed(STORE_NOT_OPEN); else setError("The store could not load. Check your internet and refresh."); }
  }, []);
  useEffect(() => { if (claims) void load(); }, [claims, load]);
  useKeepFresh(Boolean(claims) && !closed, () => void load());
  useEffect(() => (claims ? listenToInventory(claims.tenantId, studioId, setStock, () => setError("Workshop stock could not load. Refresh to try again.")) : undefined), [claims, studioId]);

  // Links from Today, Add and old addresses open one part, one order or the sale.
  useEffect(() => {
    const show = params.get("show"), order = params.get("order");
    if (STORE_FILTERS.some(([v]) => v === show)) setFilter(show as StoreFilter);
    if (order) { setOpen({ kind: "order", id: order }); setShown(true); }
    if (params.get("sell")) setSell(true);
  }, [params]);
  const shut = useCallback(() => { setShown(false); setSell(false); if (params.get("order") || params.get("sell")) router.replace("/store"); }, [params, router]);
  const pick = (o: StoreOpen) => { setOpen(o); setShown(true); };

  const stockId = open?.kind === "stock" ? open.id : null;
  const [txns, setTxns] = useState<InventoryTxn[] | null>(null);
  useEffect(() => {
    setTxns(null);
    return claims && stockId ? listenToItemTxns(claims.tenantId, stockId, setTxns, () => setTxns([])) : undefined;
  }, [claims, stockId]);

  /** Save, then read the shelf and the orders again so every count on the page is the server's. */
  const then = async <T,>(work: Promise<T>): Promise<T> => { const r = await work; await load(); return r; };
  const at = (kind: StoreOpen["kind"]) => shown && open?.kind === kind;
  const item = open?.kind === "item" ? products?.find((x) => x.id === open.id) ?? null : null;
  const order = open?.kind === "order" ? orders?.find((x) => x.id === open.id) ?? null : null;
  return (
    <>
      <StoreView products={products} orders={orders} stock={stock} settings={settings} isAdmin={isAdmin} error={error} closed={closed} filter={filter} onFilter={setFilter} onOpen={pick} onSell={() => { setShown(false); setSell(true); }} />
      <ItemPanel key={item ? item.id : `new:${products?.length ?? 0}`} product={item} isAdmin={isAdmin} open={(at("item") && !!item) || at("new-item")} onClose={shut}
        stockOfSize={(size) => stock?.find((i) => !!item && i.storeProductId === item.id && i.storeVariantId === size)} onStock={(id) => pick({ kind: "stock", id })} save={(input) => then(saveStoreProduct(input))} />
      <StockPanel key={`stock:${stockId ?? ""}`} item={stock?.find((i) => i.id === stockId) ?? null} txns={txns} isAdmin={isAdmin} open={at("stock")} onClose={shut}
        record={(i, type, qtyDelta, notes) => { const work = recordInventoryTxn({ itemId: i.id, type, qtyDelta, ...(notes ? { notes } : {}) }); return i.category === "RETAIL" ? then(work) : work; }}
        stop={(i) => setInventoryItemActive(i.id, false)} />
      <AddMaterialPanel open={at("new-material")} onClose={shut} add={({ costPerUnitPaise, ...m }) => addInventoryItem({ studioId, ...m, costPerUnit: costPerUnitPaise })} />
      {settings ? <StoreOpenPanel settings={settings} onSale={(products ?? []).filter((x) => x.active).length} open={at("settings")} onClose={shut} save={(s) => then(saveStoreSettings(s))} /> : null}
      <StoreOrderPanel key={`order:${order?.id ?? ""}`} order={order} products={products ?? []} visits={visits} isAdmin={isAdmin} open={at("order")} onClose={shut} act={{
        step: (o, status) => then(updateStoreOrder({ orderId: o.id, status })),
        pay: (o, payment, finish) => then(updateStoreOrder({ orderId: o.id, payment, ...(finish ? { status: "completed" } : {}) })),
        link: (o, jobId) => then(linkStoreOrderToJob({ orderId: o.id, jobId })),
        refund: (o, r) => then(refundStoreOrder({ orderId: o.id, ...r })),
        exchange: (o, x) => then(exchangeStoreItem({ orderId: o.id, unused: true, ...x })),
      }} />
      <SellPanel open={sell} products={products} problem={closed ?? error} isAdmin={isAdmin} onClose={shut} sell={(input) => then(createCounterSale(input))}
        findCustomer={async (phone) => { const c = claims ? await findCustomerByPhone(claims.tenantId, normalizePhone(phone)) : null; return c ? { id: c.id, name: c.name || phone } : null; }} />
    </>
  );
}

/** useSearchParams requires a Suspense boundary or the whole page de-opts. */
export default function StorePage() {
  return <Suspense fallback={<p className="of-soft">Loading</p>}><StorePageContent /></Suspense>;
}
