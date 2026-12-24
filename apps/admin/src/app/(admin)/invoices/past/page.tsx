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
import { formatDate, formatPaise, formatPlate } from "../../../../lib/format";
import { Chips } from "../../../../experience/floor-view";
import { Head, Named, Note, Row, Rows, Sec } from "../../../../experience/office-kit";

type Method = "cash" | "upi_manual" | "bank_transfer" | "unpaid";
const METHOD_LABEL: Record<Method, string> = { cash: "Cash", upi_manual: "UPI", bank_transfer: "Bank transfer", unpaid: "Not paid yet" };
const ymd = (d: Date) => new Date(d.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);

export default function PastServicePage() {
  const { claims, loading } = useAdminAuth();
  if (loading || !claims) return <p className="of-soft" role="status">Loading</p>;
  if (!["admin"].includes(claims.role)) return <Note title="Admin only" />;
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
      <div className="of-page">
        <Head title="Past bill added" onBack={() => router.push("/invoices")} />
        <Note title={`Bill ${done.invoiceNumber}`}>{`Dated ${formatDate(date)}. The customer was not told.`}</Note>
        <Rows><Row href={`/invoices/${done.invoiceId}`} title="See the bill" sub="Print it or send it" end="Open" /></Rows>
      </div>
    );
  }

  return (
    <div className="of-page">
      <Head title="Add a past bill" sub="For work already done" onBack={() => router.push("/invoices")} />
      <div className="of-cols of-cols--flat">
        <div className="of-stack">
          <CustomerCarPicker tenantId={tenantId} customer={customer} vehicle={vehicle} onCustomer={(c) => { setCustomer(c); setVehicle(null); }} onVehicle={setVehicle} />
          <Sec title="Work">
            <div className="of-card of-write">
              <Named name="Service"><select className="of-field" value={serviceId} onChange={(e) => setServiceId(e.target.value)}><option value="">Choose</option>{services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Named>
              <Named name="Day it was done"><input className="of-field" type="date" value={date} min="2024-01-01" max={today} onChange={(e) => setDate(e.target.value)} /></Named>
              <Named name="Amount in rupees, tax included" hint="Only for this bill. Your prices do not change."><input className="of-field" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></Named>
              <Chips label="Paid with" value={method} options={(Object.keys(METHOD_LABEL) as Method[]).map((m) => [m, METHOD_LABEL[m]] as const)} onPick={setMethod} />
              {method === "upi_manual" || method === "bank_transfer" ? <Named name="Payment reference"><input className="of-field" value={reference} onChange={(e) => setReference(e.target.value)} /></Named> : null}
              <Named name="Note"><input className="of-field" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} /></Named>
            </div>
          </Sec>
        </div>
        <div className="of-stack of-stick">
          <Sec title="Check and add">
            <div className="of-write">
              <Rows>
                <Row title="Customer" end={customer?.name ?? "Not chosen"} tone="plain" />
                <Row title="Car" end={vehicle ? formatPlate(vehicle.registrationNumber) : "Not chosen"} tone="plain" />
                <Row title="Work" sub={service?.name ?? ""} end={service ? "" : "Not chosen"} tone="plain" />
                <Row title="Day" end={dateOk ? formatDate(date) : "Check the day"} tone={dateOk ? "plain" : "late"} />
                <Row title="Total" sub={METHOD_LABEL[method]} end={Number.isInteger(amountPaise) ? formatPaise(amountPaise) : "Not written"} tone="plain" />
              </Rows>
              {msg ? <p className="of-error" role="alert">{msg}</p> : null}
              {studio === null && !studioId ? <p className="of-error">No studio found for this account.</p> : null}
              <button type="button" className="of-go" disabled={!ready} onClick={() => void submit()}>{busy ? "Saving" : "Add bill"}</button>
              <p className="of-soft">No message goes to the customer.</p>
            </div>
          </Sec>
        </div>
      </div>
    </div>
  );
}
