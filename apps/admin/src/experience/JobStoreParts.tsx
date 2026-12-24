"use client";

// Store parts to fit on this visit, on the job page. Work cannot start until they are paid for.
import { useEffect, useState } from "react";
import { storeOrderHeadline, type ServiceJob } from "@autodeck/core";
import { formatPaise } from "../lib/format";
import { listStoreOrders, type AdminStoreOrder } from "../lib/store-service";

export function JobStoreParts({ job, onOpen }: { job: ServiceJob; onOpen: () => void }) {
  const linked = (job.storeOrderIds ?? []).join();
  const [orders, setOrders] = useState<AdminStoreOrder[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!linked) return;
    let alive = true;
    listStoreOrders().then((r) => { if (alive) setOrders(r.orders.filter((o) => linked.split(",").includes(o.id))); }, () => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [linked]);
  if (!linked) return null;
  return (
    <section className="of-card of-block">
      <span className="of-label">Parts to fit</span>
      {failed ? <p className="of-soft">Couldn&apos;t load the parts. Open Orders to see them.</p> : null}
      {orders.map((o) => (
        <div key={o.id} className="of-kv">
          <span>{o.lines.map((l) => `${l.quantity} × ${l.name} (${l.variantLabel})`).join(", ")}</span>
          <span>{o.status === "cancelled" || o.status === "completed" ? storeOrderHeadline(o) : o.paid ? "Paid" : `Take ${formatPaise(o.totalPaise)} first`}</span>
        </div>
      ))}
      <div className="of-acts"><button type="button" className="of-btn" onClick={onOpen}>Open store orders</button></div>
    </section>
  );
}
