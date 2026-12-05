"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { collection, getDocs, limit, query, where } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import type { Customer, Service, StudioConfig, Vehicle } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { useAdminAuth } from "../../../../lib/auth-context";
import { db, functions } from "../../../../lib/firebase";
import { listenToCustomerVehicles } from "../../../../lib/customers-service";
import { getServiceCatalogue } from "../../../../lib/catalogue-service";
import { findCustomerByPhone, normalizePhone } from "../../../../lib/membership-service";
import { formatPaise } from "../../../../lib/format";
import "../../../../experience/shell.css";

type Method = "cash" | "upi_manual" | "bank_transfer" | "unpaid";
const METHOD_LABEL: Record<Method, string> = { cash: "Cash", upi_manual: "UPI", bank_transfer: "Bank transfer", unpaid: "Not paid yet" };
const ymd = (d: Date) => new Date(d.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);
const CATS = ["hatchback", "sedan", "suv", "luxury", "commercial", "van"] as const;

export default function PastServicePage() {
  const { claims, loading } = useAdminAuth();
  if (loading || !claims) return <div className="ax-page" role="status">Checking access…</div>;
  if (!["admin", "superadmin"].includes(claims.role)) return <div className="ax-panel ax-empty"><p className="ax-title">Admin only</p></div>;
  return <Body tenantId={claims.tenantId} claimStudioId={(claims as { studioId?: string }).studioId ?? ""} />;
}

function Body({ tenantId, claimStudioId }: { tenantId: string; claimStudioId: string }) {
  const router = useRouter();
  const [studioId, setStudioId] = useState(claimStudioId);
  const [studio, setStudio] = useState<StudioConfig | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [phone, setPhone] = useState("");
  const [customer, setCustomer] = useState<Pick<Customer, "id" | "name" | "phone"> | null>(null);
  const [searched, setSearched] = useState(false);
  const [newName, setNewName] = useState("");
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [vehicleId, setVehicleId] = useState("");
  const [addCar, setAddCar] = useState<{ reg: string; make: string; model: string; year: string; color: string; category: string } | null>(null);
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
  useEffect(() => {
    if (!customer) { setVehicles([]); return undefined; }
    return listenToCustomerVehicles(customer.id, tenantId, (v) => setVehicles(v.filter((x) => !x.deletedAt)), () => undefined);
  }, [customer, tenantId]);

  async function lookup() {
    setMsg(null); setBusy(true);
    try {
      const c = await findCustomerByPhone(tenantId, normalizePhone(phone));
      setCustomer(c ? { id: c.id, name: c.name, phone: c.phone } : null);
      setSearched(true); setVehicleId("");
    } catch (e) { setMsg(e instanceof Error ? e.message : "Could not search."); } finally { setBusy(false); }
  }
  async function quickCustomer() {
    setMsg(null); setBusy(true);
    try {
      const r = await httpsCallable<{ name: string; phone: string }, { customer: Customer }>(functions, "createWalkinCustomer")({ name: newName.trim(), phone: normalizePhone(phone) });
      setCustomer({ id: r.data.customer.id, name: r.data.customer.name, phone: r.data.customer.phone });
    } catch (e) { setMsg(e instanceof Error ? e.message : "Could not add the customer."); } finally { setBusy(false); }
  }
  async function saveCar() {
    if (!customer || !addCar) return;
    const year = Number(addCar.year);
    const reg = addCar.reg.trim().toUpperCase().replace(/[\s-]+/g, "");
    if (!reg || !addCar.make.trim() || !addCar.model.trim() || !addCar.color.trim() || !Number.isInteger(year) || year < 1980 || !addCar.category) { setMsg("Fill the registration, make, model, year, colour and size."); return; }
    setMsg(null); setBusy(true);
    try {
      const r = await httpsCallable<unknown, { vehicleId?: string; id?: string }>(functions, "createVehicle")({ registrationNumber: reg, make: addCar.make.trim(), model: addCar.model.trim(), year, color: addCar.color.trim(), category: addCar.category, ownerId: customer.id });
      const nid = r.data.vehicleId ?? r.data.id;
      if (nid) setVehicleId(nid);
      setAddCar(null);
    } catch (e) { setMsg(e instanceof Error ? e.message : "Could not add the car."); } finally { setBusy(false); }
  }

  const service = services.find((s) => s.id === serviceId);
  const vehicle = vehicles.find((v) => v.id === vehicleId);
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
          <section className="ax-panel">
            <span className="ax-label">Customer</span>
            {customer ? (
              <div className="kv"><span>{customer.name}{customer.phone ? ` · ${customer.phone}` : ""}</span><button type="button" className="ax-button" onClick={() => { setCustomer(null); setSearched(false); setVehicleId(""); }}>Change</button></div>
            ) : (
              <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
                <label className="ax-form-row"><span>Mobile number</span><input value={phone} onChange={(e) => { setPhone(e.target.value); setSearched(false); }} placeholder="10 digit number" /></label>
                <div className="ax-panel-actions"><button type="button" className="ax-button" disabled={busy || phone.replace(/[^0-9]/g, "").length < 10} onClick={() => void lookup()}>Find</button></div>
                {searched && !customer ? (
                  <>
                    <p className="ax-note" style={{ margin: 0 }}>No customer with this number. Add them now with a name. They are not sent anything.</p>
                    <label className="ax-form-row"><span>Name</span><input value={newName} onChange={(e) => setNewName(e.target.value)} /></label>
                    <div className="ax-panel-actions"><button type="button" className="ax-button ax-button--primary" disabled={busy || newName.trim().length < 2} onClick={() => void quickCustomer()}>Add customer</button></div>
                  </>
                ) : null}
              </div>
            )}
          </section>
          <section className="ax-panel">
            <span className="ax-label">Car</span>
            {!customer ? <p className="ax-note" style={{ marginTop: 8 }}>Pick the customer first.</p> : (
              <>
                {vehicles.length === 0 && !addCar ? <p className="ax-note" style={{ marginTop: 8 }}>No cars yet.</p> : null}
                <div className="ax-panel-actions" style={{ marginTop: 8 }}>
                  {vehicles.map((v) => <button key={v.id} type="button" className={`ax-button${v.id === vehicleId ? " ax-button--primary" : ""}`} onClick={() => setVehicleId(v.id)}>{v.registrationNumber} · {v.make} {v.model}</button>)}
                  {!addCar ? <button type="button" className="ax-button" onClick={() => setAddCar({ reg: "", make: "", model: "", year: "", color: "", category: "" })}>Add a car</button> : null}
                </div>
                {vehicle && !vehicle.category ? <p className="ax-note" style={{ color: "var(--ad-warning)" }}>This car has no size set. Set it on the customer page first.</p> : null}
                {addCar ? (
                  <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
                    <label className="ax-form-row"><span>Registration</span><input value={addCar.reg} onChange={(e) => setAddCar({ ...addCar, reg: e.target.value })} /></label>
                    <label className="ax-form-row"><span>Make</span><input value={addCar.make} onChange={(e) => setAddCar({ ...addCar, make: e.target.value })} /></label>
                    <label className="ax-form-row"><span>Model</span><input value={addCar.model} onChange={(e) => setAddCar({ ...addCar, model: e.target.value })} /></label>
                    <label className="ax-form-row"><span>Year</span><input inputMode="numeric" value={addCar.year} onChange={(e) => setAddCar({ ...addCar, year: e.target.value })} /></label>
                    <label className="ax-form-row"><span>Colour</span><input value={addCar.color} onChange={(e) => setAddCar({ ...addCar, color: e.target.value })} /></label>
                    <label className="ax-form-row"><span>Size</span><select value={addCar.category} onChange={(e) => setAddCar({ ...addCar, category: e.target.value })}><option value="">Choose</option>{CATS.map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
                    <div className="ax-panel-actions"><button type="button" className="ax-button ax-button--primary" disabled={busy} onClick={() => void saveCar()}>Save car</button><button type="button" className="ax-button" onClick={() => setAddCar(null)}>Cancel</button></div>
                  </div>
                ) : null}
              </>
            )}
          </section>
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
