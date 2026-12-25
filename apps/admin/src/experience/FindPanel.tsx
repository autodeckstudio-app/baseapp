"use client";

// Find: one box for cars, people, bills and pages, from any page (also Ctrl or Command with K).
import { useEffect, useMemo, useState } from "react";
import { carLook, type Customer, type Invoice, type Vehicle } from "@autodeck/core";
import { useAdminAuth } from "../lib/auth-context";
import { listenToCustomers, listenToTenantVehicles } from "../lib/customers-service";
import { listenToInvoices } from "../lib/invoices-service";
import { formatPaise } from "../lib/format";
import { couldBeBill, findAnything } from "../lib/find-anything";
import { SidePanel } from "./SidePanel";
import { CarPic, Note, Row, Rows, Sec } from "./office-kit";

export function FindPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { claims } = useAdminAuth();
  const [q, setQ] = useState("");
  const [customers, setCustomers] = useState<Customer[] | null>(null);
  const [vehicles, setVehicles] = useState<Vehicle[] | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [failed, setFailed] = useState(false);
  const tenant = claims?.tenantId;
  const bills = open && couldBeBill(q);
  useEffect(() => { if (open) { setQ(""); setFailed(false); } }, [open]);
  useEffect(() => {
    if (!open || !tenant) return undefined;
    const no = () => setFailed(true);
    const offs = [listenToCustomers(tenant, setCustomers, no), listenToTenantVehicles(tenant, setVehicles, no)];
    return () => offs.forEach((off) => off());
  }, [open, tenant]);
  useEffect(() => (bills && tenant ? listenToInvoices(tenant, setInvoices, () => setFailed(true)) : undefined), [bills, tenant]);
  const found = useMemo(() => findAnything(q, { customers: customers ?? [], vehicles: vehicles ?? [], invoices }), [q, customers, vehicles, invoices]);
  const waiting = !failed && (!customers || !vehicles);
  const none = !waiting && !failed && q.trim() !== "" && !found.cars.length && !found.people.length && !found.bills.length && !found.pages.length;
  return (
    <SidePanel open={open} title="Find anything" onClose={onClose}>
      <input data-first className="of-field" type="search" aria-label="Find a car, person, bill or page" placeholder="Plate, name, phone or bill number" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
      {failed ? <Note title="The full list did not load">Check the internet, close this and try again.</Note> : null}
      {waiting ? <p className="of-soft" role="status">Loading</p> : null}
      {found.cars.length ? <Sec title="Cars"><Rows>{found.cars.map(({ car, owner }) => <Row key={car.id} href={`/customers/${car.ownerId}`} onPress={onClose} pic={<CarPic look={carLook(car)} />} title={[car.make, car.model].filter(Boolean).join(" ") || "Car"} sub={[car.registrationNumber, owner].filter(Boolean).join(", ")} end="Open" />)}</Rows></Sec> : null}
      {found.people.length ? <Sec title="People"><Rows>{found.people.map((c) => <Row key={c.id} href={`/customers/${c.id}`} onPress={onClose} title={c.name || "Customer"} {...(c.phone ? { sub: c.phone } : {})} end="Open" />)}</Rows></Sec> : null}
      {found.bills.length ? <Sec title="Bills"><Rows>{found.bills.map((i) => <Row key={i.id} href={`/invoices/${i.id}`} onPress={onClose} title={i.invoiceNumber} sub={formatPaise(i.total)} end="Open" />)}</Rows></Sec> : null}
      {found.pages.length ? <Sec title="Pages"><Rows>{found.pages.map((p) => <Row key={p.label} href={p.href} onPress={onClose} title={p.label} sub={p.section} end="Open" />)}</Rows></Sec> : null}
      {none ? <Note title="Nothing found">Try fewer letters.</Note> : null}
      <Rows><Row href="/menu" onPress={onClose} title="All pages" end="See" /></Rows>
    </SidePanel>
  );
}
