import { customerMatches, normalizePlate, plateIndex, type Customer, type Invoice, type Vehicle } from "@autodeck/core";
import { SECTIONS } from "../experience/nav";

export const FIND_LIMIT = 6;
export type FoundPage = { href: string; label: string; section: string };
export type Found = { cars: { car: Vehicle; owner: string }[]; people: Customer[]; bills: Invoice[]; pages: FoundPage[] };

/** Bills are read only when the words could be a bill number, so opening Find costs little. */
export const couldBeBill = (q: string): boolean => /inv|\d{4}/i.test(q);

export const PAGES: FoundPage[] = SECTIONS.flatMap((s) => s.links.flatMap((l) => (l.views ?? [{ href: l.href, label: l.label }]).map((v) => ({ href: v.href, label: l.views && v.label !== l.label ? `${l.label}: ${v.label.toLowerCase()}` : l.label, section: s.label }))));

/** Things people still call by an older name, or that sit inside a page. */
const PARTS: readonly (readonly [string, string, string])[] = [
  ["Stories", "/offers", "Shop"], ["Offers", "/offers", "Shop"], ["Club plans and members", "/offers?show=club", "Shop"], ["Gifts", "/offers?show=club", "Shop"],
  ["Stock", "/store?show=workshop", "Shop"], ["Store orders", "/store?show=orders", "Shop"], ["Sell at the counter", "/store?sell=1", "Shop"],
  ["Opening hours, holidays and bays", "/studio", "Shop"], ["Audit log", "/audit", "Shop"], ["Price changes", "/audit?show=prices", "Shop"],
  ["Money out", "/payments?show=out", "Money"], ["Day close", "/payments?close=1", "Money"], ["Coming in", "/jobs", "Cars"],
];
const NAMED: FoundPage[] = [...PAGES, ...PARTS.map(([label, href, section]) => ({ label, href, section }))];

/** Cars by plate or name, people by name, phone or plate, bills by number, and pages by name. */
export function findAnything(raw: string, data: { customers: Customer[]; vehicles: Vehicle[]; invoices: Invoice[] }): Found {
  const q = raw.trim().toLowerCase();
  const names = new Map(data.customers.map((c) => [c.id, c.name]));
  const car = (v: Vehicle) => ({ car: v, owner: names.get(v.ownerId) ?? "" });
  if (!q) return { cars: data.vehicles.slice(0, FIND_LIMIT).map(car), people: [], bills: [], pages: [] };
  const plate = normalizePlate(q);
  const cars = data.vehicles.filter((v) => (plate.length >= 2 && normalizePlate(v.registrationNumber ?? "").includes(plate)) || `${v.make ?? ""} ${v.model ?? ""}`.toLowerCase().includes(q));
  const plates = plateIndex(data.vehicles);
  return {
    cars: cars.slice(0, FIND_LIMIT).map(car),
    people: data.customers.filter((c) => customerMatches(c, q, plates)).slice(0, FIND_LIMIT),
    bills: plate.length >= 3 ? data.invoices.filter((i) => normalizePlate(i.invoiceNumber ?? "").includes(plate)).slice(0, FIND_LIMIT) : [],
    pages: NAMED.filter((p) => p.label.toLowerCase().includes(q) || p.section.toLowerCase() === q).slice(0, FIND_LIMIT),
  };
}
