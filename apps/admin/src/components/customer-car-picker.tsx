"use client";
// Pick a customer by mobile number and one of their cars, or add either on the spot. The customer is not messaged.
import { useEffect, useRef, useState } from "react";
import { httpsCallable } from "firebase/functions";
import { coloursFor, findCarModel, STAFF_SEGMENTS, listedCarSize, suggestCarMakes, suggestCarModels, type Customer, type Vehicle } from "@autodeck/core";
import { functions } from "../lib/firebase";
import { listenToCustomerVehicles } from "../lib/customers-service";
import { findCustomerByPhone, normalizePhone } from "../lib/membership-service";

export type PickedCustomer = Pick<Customer, "id" | "name" | "phone">;

export function CustomerCarPicker({ tenantId, customer, vehicle, onCustomer, onVehicle }: {
  tenantId: string;
  customer: PickedCustomer | null;
  vehicle: Vehicle | null;
  onCustomer: (c: PickedCustomer | null) => void;
  onVehicle: (v: Vehicle | null) => void;
}) {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [phone, setPhone] = useState("");
  const [searched, setSearched] = useState(false);
  const [newName, setNewName] = useState("");
  const [addCar, setAddCar] = useState<{ reg: string; make: string; model: string; year: string; color: string; category: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  // A car just added is picked as soon as it appears in the list.
  const [newCarId, setNewCarId] = useState<string | null>(null);
  const pick = useRef(onVehicle); pick.current = onVehicle;
  useEffect(() => { const v = newCarId ? vehicles.find((x) => x.id === newCarId) : undefined; if (v) { pick.current(v); setNewCarId(null); } }, [newCarId, vehicles]);
  useEffect(() => {
    if (!customer) { setVehicles([]); return undefined; }
    return listenToCustomerVehicles(customer.id, tenantId, (v) => setVehicles(v.filter((x) => !x.deletedAt)), () => undefined);
  }, [customer, tenantId]);

  async function lookup() {
    setMsg(null); setBusy(true);
    try {
      const c = await findCustomerByPhone(tenantId, normalizePhone(phone));
      onCustomer(c ? { id: c.id, name: c.name, phone: c.phone } : null);
      setSearched(true);
    } catch (e) { setMsg(e instanceof Error ? e.message : "Could not search."); } finally { setBusy(false); }
  }
  async function quickCustomer() {
    setMsg(null); setBusy(true);
    try {
      const r = await httpsCallable<{ name: string; phone: string }, { customer: Customer }>(functions, "createWalkinCustomer")({ name: newName.trim(), phone: normalizePhone(phone) });
      onCustomer({ id: r.data.customer.id, name: r.data.customer.name, phone: r.data.customer.phone });
    } catch (e) { setMsg(e instanceof Error ? e.message : "Could not add the customer."); } finally { setBusy(false); }
  }
  async function saveCar() {
    if (!customer || !addCar) return;
    const year = Number(addCar.year);
    const reg = addCar.reg.trim().toUpperCase().replace(/[\s-]+/g, "");
    if (!reg || !addCar.make.trim() || !addCar.model.trim() || !addCar.color.trim() || !Number.isInteger(year) || year < 1980 || !(addCar.category || listedCarSize(addCar.make, addCar.model))) { setMsg("Fill the registration, make, model, year, colour and size."); return; }
    setMsg(null); setBusy(true);
    try {
      const r = await httpsCallable<unknown, { vehicleId?: string; id?: string }>(functions, "createVehicle")({ registrationNumber: reg, make: addCar.make.trim(), model: addCar.model.trim(), year, color: addCar.color.trim(), category: addCar.category || listedCarSize(addCar.make, addCar.model), ownerId: customer.id });
      const nid = r.data.vehicleId ?? r.data.id;
      if (nid) setNewCarId(nid);
      setAddCar(null);
    } catch (e) { setMsg(e instanceof Error ? e.message : "Could not add the car."); } finally { setBusy(false); }
  }


  return (
    <>
          <section className="ax-panel">
            <span className="ax-label">Customer</span>
            {customer ? (
              <div className="kv"><span>{customer.name}{customer.phone ? ` · ${customer.phone}` : ""}</span><button type="button" className="ax-button" onClick={() => { onCustomer(null); setSearched(false); }}>Change</button></div>
            ) : (
              <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
                <label className="ax-form-row"><span>Mobile number</span><input value={phone} onChange={(e) => { setPhone(e.target.value); setSearched(false); }} onKeyDown={(e) => { if (e.key === "Enter" && !busy && phone.replace(/[^0-9]/g, "").length >= 10) void lookup(); }} placeholder="10 digit number" /></label>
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
                  {vehicles.map((v) => <button key={v.id} type="button" className={`ax-button${v.id === vehicle?.id ? " ax-button--primary" : ""}`} onClick={() => onVehicle(v)}>{v.registrationNumber} · {v.make} {v.model}</button>)}
                  {!addCar ? <button type="button" className="ax-button" onClick={() => setAddCar({ reg: "", make: "", model: "", year: "", color: "", category: "" })}>Add a car</button> : null}
                </div>
                {vehicle && !vehicle.category ? <p className="ax-note" style={{ color: "var(--ad-warning)" }}>This car has no size set. Set it on the customer page first.</p> : null}
                {addCar ? (
                  <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
                    <label className="ax-form-row"><span>Registration</span><input value={addCar.reg} onChange={(e) => setAddCar({ ...addCar, reg: e.target.value })} /></label>
                    <label className="ax-form-row"><span>Make</span><input list="car-makes" value={addCar.make} onChange={(e) => setAddCar({ ...addCar, make: e.target.value })} /></label>
                    <label className="ax-form-row"><span>Model</span><input list="car-models" value={addCar.model} onChange={(e) => setAddCar({ ...addCar, model: e.target.value })} /></label>
                    <label className="ax-form-row"><span>Year</span><input inputMode="numeric" value={addCar.year} onChange={(e) => setAddCar({ ...addCar, year: e.target.value })} /></label>
                    <label className="ax-form-row"><span>Colour</span><input list="car-colours" value={addCar.color} onChange={(e) => setAddCar({ ...addCar, color: e.target.value })} /></label>
                    <label className="ax-form-row"><span>Size</span><select value={addCar.category || (listedCarSize(addCar.make, addCar.model) ?? "")} onChange={(e) => setAddCar({ ...addCar, category: e.target.value })}><option value="">Choose</option>{STAFF_SEGMENTS.map((c) => <option key={c.key} value={c.value}>{c.label}</option>)}</select></label>
                    <datalist id="car-makes">{suggestCarMakes("", 60).map((m) => <option key={m} value={m} />)}</datalist>
                    <datalist id="car-models">{suggestCarModels(addCar.make, "", 80).map((m) => <option key={m} value={m} />)}</datalist>
                    <datalist id="car-colours">{coloursFor(findCarModel(addCar.make, addCar.model)).map((c) => <option key={c.name} value={c.name} />)}</datalist>
                    <div className="ax-panel-actions"><button type="button" className="ax-button ax-button--primary" disabled={busy} onClick={() => void saveCar()}>Save car</button><button type="button" className="ax-button" onClick={() => setAddCar(null)}>Cancel</button></div>
                  </div>
                ) : null}
              </>
            )}
          </section>
      {msg ? <p className="ax-note" role="alert" style={{ color: "var(--ad-warning)" }}>{msg}</p> : null}
    </>
  );
}
