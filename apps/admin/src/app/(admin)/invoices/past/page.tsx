"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { collection, getDocs, limit, query, where } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import type { Service, StudioConfig, Vehicle } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { useAdminAuth } from "../../../../lib/auth-context";
import { db, functions } from "../../../../lib/firebase";
import { CustomerCarPicker, type PickedCustomer } from "../../../../components/customer-car-picker";
import { getServiceCatalogue } from "../../../../lib/catalogue-service";
import { formatPaise } from "../../../../lib/format";
import "../../../../experience/shell.css";

type Method = "cash" | "upi_manual" | "bank_transfer" | "unpaid";
const METHOD_LABEL: Record<Method, string> = { cash: "Cash", upi_manual: "UPI", bank_transfer: "Bank transfer", unpaid: "Not paid yet" };
const ymd = (d: Date) => new Date(d.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);

export default function PastServicePage() {
  const { claims, loading } = useAdminAuth();
  if (loading || !claims) return <div className="ax-page" role="status">Checking access…</div>;
  if (!["admin"].includes(claims.role)) return <div className="ax-panel ax-empty"><p className="ax-title">Admin only</p></div>;
  return <Body tenantId={claims.tenantId} claimStudioId={(claims as { studioId?: string }).studioId ?? ""} />;
}

function Body({ tenantId, claimStudioId }: { tenantId: string; claimStudioId: string }) {
  const router = useRouter();
  const [studioId, setStudioId] = useState(claimStudioId);
  const [studio, setStudio] = useState<StudioConfig | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [customer, setCustomer] = useState<PickedCustomer | null>(null);
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [serviceId, setServiceId] = useState("");
  const [date, setDate] = useState(() => ymd(new Date()));
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<Method>("cash");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [done, setDone] = useState<{ invoiceId: string; invoiceNumber: string } | null>(null);

  useEffect(() => {
    void getServiceCatalogue().then((l) => setServices(l.filter((s) => s.active && !s.priceOnRequest && s.catalogueEntryKind !== "enquiry"))).catch(() => setServices([]));
    void getDocs(query(collection(db, COLLECTIONS.studioConfig()), where("tenantId", "==", tenantId), limit(1))).then((s) => {
      const d = s.docs[0];
      if (d) { setStudio(d.data() as StudioConfig); setStudioId((cur) => cur || d.id); }
    }).catch(() => undefined);
  }, [tenantId]);
  const service = services.find((s) => s.id === serviceId);
  const rupees = Number(amount);
  const amountPaise = Number.isFinite(rupees) && amount.trim() !== "" ? Math.round(rupees * 100) : NaN;
  const today = ymd(new Date());
  const dateOk = /^\d{4}-\d{2}-\d{2}$/.test(date) && date <= today && date >= "2024-01-01";
  const ready = !!customer && !!vehicle && !!service && !!studioId && dateOk && Number.isInteger(amountPaise) && amountPaise >= 0 && !busy;

  async function submit() {
    if (!ready || !customer || !vehicle || !service) return;
    setBusy(true); setMsg(null);
    try {
      const r = await httpsCallable<unknown, { invoiceId: string; invoiceNumber: string }>(functions, "createPastService")({
        customerId: customer.id, vehicleId: vehicle.id, serviceId: service.id, studioId, serviceDate: date, amountPaise, method,
        ...(method !== "cash" && method !== "unpaid" && reference.trim() ? { manualReference: reference.trim() } : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      setDone(r.data);
    } catch (e) { setMsg(e instanceof Error && e.message ? e.message : "Could not create the past service."); } finally { setBusy(false); }
  }

  if (done) {
    return (
      <div className="ax-page">
        <header className="ax-page-head"><div><p className="ax-label">Money</p><h1 className="ax-title" style={{ fontSize: 44, margin: 0 }}>Past service added</h1></div></header>
        <section className="ax-panel" style={{ marginTop: 16 }}>
          <p className="ax-note" style={{ marginTop: 0 }}>Invoice <strong>{done.invoiceNumber}</strong> was created, dated {date}. The customer was not notified.</p>
          <div className="ax-panel-actions"><button type="button" className="ax-button ax-button--primary" onClick={() => router.push(`/invoices/${done.invoiceId}`)}>Open invoice</button><button type="button" className="ax-button" onClick={() => router.push("/invoices")}>Back to invoices</button></div>
        </section>
      </div>
    );
  }

  return (
    <div className="ax-page">
      <header className="ax-page-head">
        <div><p className="ax-label">Money</p><h1 className="ax-title" style={{ fontSize: 44, margin: 0 }}>Add a past service</h1><p className="ax-sub">For work already done. Creates a finished job and its invoice on the service date.</p></div>
        <button type="button" className="ax-button" onClick={() => router.push("/invoices")}>Back</button>
      </header>
      <div className="ax-detail" style={{ marginTop: 16 }}>
        <div className="ax-detail-main">
          <CustomerCarPicker tenantId={tenantId} customer={customer} vehicle={vehicle} onCustomer={(c) => { setCustomer(c); setVehicle(null); }} onVehicle={setVehicle} />
          <section className="ax-panel">
            <span className="ax-label">Service</span>
            <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
              <label className="ax-form-row"><span>Service</span><select value={serviceId} onChange={(e) => setServiceId(e.target.value)}><option value="">Choose from the catalogue</option>{services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
              <label className="ax-form-row"><span>Service date</span><input type="date" value={date} min="2024-01-01" max={today} onChange={(e) => setDate(e.target.value)} /></label>
              <label className="ax-form-row"><span>Amount charged (₹, with tax)</span><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="e.g. 1499" /></label>
              <p className="ax-note" style={{ margin: 0 }}>This amount is for this entry only. It does not change the catalogue or any price.</p>
              <label className="ax-form-row"><span>Paid by</span><select value={method} onChange={(e) => setMethod(e.target.value as Method)}>{(Object.keys(METHOD_LABEL) as Method[]).map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}</select></label>
              {method === "upi_manual" || method === "bank_transfer" ? <label className="ax-form-row"><span>Reference</span><input value={reference} onChange={(e) => setReference(e.target.value)} /></label> : null}
              <label className="ax-form-row"><span>Note</span><input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} /></label>
            </div>
          </section>
        </div>
        <aside className="ax-detail-side">
          <section className="ax-panel">
            <span className="ax-label">Invoice preview</span>
            <div className="kv"><span>Customer</span><span>{customer?.name ?? "..."}</span></div>
            <div className="kv"><span>Car</span><span>{vehicle ? `${vehicle.registrationNumber}` : "..."}</span></div>
            <div className="kv"><span>Service</span><span>{service?.name ?? "..."}</span></div>
            <div className="kv"><span>Dated</span><span>{dateOk ? date : "Check the date"}</span></div>
            <div className="kv"><span>Total</span><span>{Number.isInteger(amountPaise) ? formatPaise(amountPaise) : "..."}</span></div>
            <div className="kv"><span>Payment</span><span>{METHOD_LABEL[method]}</span></div>
            <p className="ax-note">Marked as a past service entered by the office today. No booking, no bay, no message to the customer, no online payment.</p>
            {msg ? <p className="ax-note" role="alert" style={{ color: "var(--ad-warning)" }}>{msg}</p> : null}
            <div className="ax-panel-actions"><button type="button" className="ax-button ax-button--primary" disabled={!ready} onClick={() => void submit()}>{busy ? "Saving" : "Create past job and invoice"}</button></div>
            {studio === null && !studioId ? <p className="ax-note">No studio found for this account.</p> : null}
          </section>
        </aside>
      </div>
    </div>
  );
}
