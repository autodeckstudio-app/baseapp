"use client";
// Pick a customer by mobile number and one of their cars, or add either on the spot. The customer is not messaged.
import { useEffect, useRef, useState } from "react";
import { httpsCallable } from "firebase/functions";
import { carLook, type Customer, type Vehicle } from "@autodeck/core";
import { functions } from "../lib/firebase";
import { CarFields, carFieldsSize } from "./car-fields";
import { CarPic, Named, Note, Row, Rows, Sec } from "../experience/office-kit";
import { formatPlate } from "../lib/format";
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
    if (!reg || !addCar.make.trim() || !addCar.model.trim() || !addCar.color.trim() || !Number.isInteger(year) || year < 1980 || !carFieldsSize(addCar)) { setMsg("Fill in plate, year, brand, model, colour and size."); return; }
    setMsg(null); setBusy(true);
    try {
      const r = await httpsCallable<unknown, { vehicleId?: string; id?: string }>(functions, "createVehicle")({ registrationNumber: reg, make: addCar.make.trim(), model: addCar.model.trim(), year, color: addCar.color.trim(), category: carFieldsSize(addCar), ownerId: customer.id });
      const nid = r.data.vehicleId ?? r.data.id;
      if (nid) setNewCarId(nid);
      setAddCar(null);
    } catch (e) { setMsg(e instanceof Error ? e.message : "Could not add the car."); } finally { setBusy(false); }
  }

  const digits = phone.replace(/[^0-9]/g, "").length >= 10;
  return (
    <>
      <Sec title="Customer" end={customer ? <button type="button" className="of-link" onClick={() => { onCustomer(null); setSearched(false); }}>Change</button> : null}>
        {customer ? <Rows><Row title={customer.name} sub={customer.phone ?? ""} /></Rows> : (
          <div className="of-card of-write">
            <Named name="Mobile number"><span className="of-size"><input className="of-field" inputMode="tel" value={phone} onChange={(e) => { setPhone(e.target.value); setSearched(false); }} onKeyDown={(e) => { if (e.key === "Enter" && !busy && digits) void lookup(); }} /><button type="button" className="of-btn" disabled={busy || !digits} onClick={() => void lookup()}>Find</button></span></Named>
            {searched ? (
              <Named name="New here. Their name" hint="They are not sent anything."><span className="of-size"><input className="of-field" value={newName} onChange={(e) => setNewName(e.target.value)} /><button type="button" className="of-btn" disabled={busy || newName.trim().length < 2} onClick={() => void quickCustomer()}>Add</button></span></Named>
            ) : null}
          </div>
        )}
      </Sec>
      <Sec title="Car" end={customer && !addCar ? <button type="button" className="of-link" onClick={() => setAddCar({ reg: "", make: "", model: "", year: "", color: "", category: "" })}>Add a car</button> : null}>
        {!customer ? <Note title="Choose the customer first" /> : vehicles.length ? (
          <Rows>{vehicles.map((v) => <Row key={v.id} onPress={() => onVehicle(v)} pic={<CarPic look={carLook(v)} />} title={`${v.make} ${v.model}`} sub={formatPlate(v.registrationNumber)} end={v.id === vehicle?.id ? "Chosen" : "Choose"} tone={v.id === vehicle?.id ? "ok" : "act"} />)}</Rows>
        ) : addCar ? null : <Note title="No car yet" />}
        {vehicle && !vehicle.category ? <p className="of-error">This car has no size. Set it on the customer&apos;s page first.</p> : null}
        {customer && addCar ? (
          <div className="of-card of-write of-visit--next">
            <div className="of-pair">
              <Named name="Number plate"><input className="of-field" value={addCar.reg} onChange={(e) => setAddCar({ ...addCar, reg: e.target.value })} /></Named>
              <Named name="Year"><input className="of-field" inputMode="numeric" value={addCar.year} onChange={(e) => setAddCar({ ...addCar, year: e.target.value })} /></Named>
            </div>
            <CarFields car={addCar} onChange={(part) => setAddCar((c) => (c ? { ...c, ...part } : c))} />
            <div className="of-pair"><button type="button" className="of-btn" onClick={() => setAddCar(null)}>Cancel</button><button type="button" className="of-btn of-btn--main" disabled={busy} onClick={() => void saveCar()}>{busy ? "Saving" : "Save car"}</button></div>
          </div>
        ) : null}
      </Sec>
      {msg ? <p className="of-error" role="alert">{msg}</p> : null}
    </>
  );
}
