"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useKeepFresh } from "../../../lib/use-keep-fresh";
import { useRouter, useSearchParams } from "next/navigation";
import { FIRST_STUDIO_ID, type Service } from "@autodeck/core";
import { useAdminAuth } from "../../../lib/auth-context";
import { getServicesIncludingHidden } from "../../../lib/catalogue-service";
import { getCustomerCars } from "../../../lib/customers-service";
import { createExpense } from "../../../lib/expense-service";
import { studioToday } from "../../../lib/format";
import { getOrdersDesk, moveOrderToCar, saveProductStock, saveVendor, updateProductOrder, type OrdersDesk } from "../../../lib/orders-service";
import { OrderPanel, ProductPanel, VendorPanel } from "../../../experience/order-panels";
import { brandOf } from "../../../experience/order-desk";
import { ORDERS_SHOW, OrdersView, type OrdersOpen, type OrdersShow } from "../../../experience/OrdersView";

function OrdersContent() {
  const { claims } = useAdminAuth();
  const params = useSearchParams(), router = useRouter();
  const [show, setShow] = useState<OrdersShow>("buy");
  const [desk, setDesk] = useState<OrdersDesk | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<OrdersOpen | null>(null);
  const [shown, setShown] = useState(false);

  const load = useCallback(async () => {
    try { setDesk(await getOrdersDesk()); setError(null); }
    catch { setError("Orders could not load. Refresh to try again."); }
  }, []);
  useEffect(() => { if (claims) { void load(); void getServicesIncludingHidden().then(setServices).catch(() => setError("Product names could not load. Refresh to try again.")); } }, [claims, load]);
  useKeepFresh(Boolean(claims), () => void load());
  // Today, a booking and a service open one part, one order or one product.
  useEffect(() => {
    const wanted = ORDERS_SHOW.find(([v]) => v === params.get("show"))?.[0], order = params.get("order"), product = params.get("product");
    if (wanted) setShow(wanted);
    if (order) { setOpen({ kind: "order", id: order }); setShown(true); }
    if (product) { setShow("stock"); setOpen({ kind: "product", id: product }); setShown(true); }
  }, [params]);
  const shut = () => { setShown(false); if (params.get("order") || params.get("product")) router.replace("/orders"); };
  const pick = (o: OrdersOpen) => { setOpen(o); setShown(true); };
  const then = async (work: Promise<unknown>) => { await work; await load(); };
  const brands = useMemo(() => [...new Set(services.filter((s) => s.active).map(brandOf).filter((b): b is string => !!b))].sort((a, b) => a.localeCompare(b)), [services]);

  const id = open && "id" in open ? open.id : "", at = (kind: OrdersOpen["kind"]) => shown && open?.kind === kind;
  const stock = desk?.stock.find((s) => s.id === id), order = desk?.orders.find((o) => o.bookingId === id) ?? null;
  return (
    <>
      <OrdersView show={show} onShow={setShow} desk={desk} services={services} error={error} onOpen={pick} />
      {desk ? <>
        <OrderPanel key={`o${id}`} order={order} desk={desk} services={services} open={at("order")} onClose={shut} act={(o, serviceId, move) => then(updateProductOrder(o.bookingId, serviceId, move))}
          spent={(b) => createExpense(claims?.studioId ?? FIRST_STUDIO_ID, { ...b, category: "SUPPLIES", date: studioToday() })} cars={(customerId) => getCustomerCars(customerId, claims?.tenantId ?? "")} move={(o, vehicleId) => then(moveOrderToCar(o.bookingId, vehicleId))} />
        <ProductPanel key={`p${id}:${stock?.updatedAt ?? ""}`} service={services.find((s) => s.id === id) ?? null} desk={desk} services={services} open={at("product")} onClose={shut} save={(productId, change) => then(saveProductStock(productId, change))} onVendors={() => { setShow("vendors"); pick({ kind: "new-vendor" }); }} />
        <VendorPanel key={`v${id}:${desk.vendors.length}`} vendor={desk.vendors.find((v) => v.id === id) ?? null} brands={brands} open={at("vendor") || at("new-vendor")} onClose={shut} save={(v) => then(saveVendor(v))} />
      </> : null}
    </>
  );
}

/** useSearchParams requires a Suspense boundary or the whole page de-opts. */
export default function OrdersPage() {
  return <Suspense fallback={<p className="of-soft">Loading</p>}><OrdersContent /></Suspense>;
}
