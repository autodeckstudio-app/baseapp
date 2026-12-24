import { describe, expect, it } from "vitest";
import type { Customer, Invoice, Vehicle } from "@autodeck/core";
import { couldBeBill, findAnything } from "./find-anything";

const data = {
  customers: [{ id: "c1", name: "Asha Rao", phone: "+919800000101" }, { id: "c2", name: "Dev Mehta", phone: "+919800000102" }] as Customer[],
  vehicles: [{ id: "v1", ownerId: "c1", make: "Hyundai", model: "Creta", registrationNumber: "GJ01AB1234" }, { id: "v2", ownerId: "c2", make: "Tata", model: "Nexon", registrationNumber: "GJ 05 XY 9876" }] as Vehicle[],
  invoices: [{ id: "i1", invoiceNumber: "INV-2026-00012" }] as Invoice[],
};
const find = (q: string) => findAnything(q, data);

describe("find anything", () => {
  it("finds a car by plate however it is typed, with its owner's name", () => {
    expect(find("gj05xy").cars.map((x) => [x.car.id, x.owner])).toEqual([["v2", "Dev Mehta"]]);
    expect(find("gj 01 ab").cars.map((x) => x.car.id)).toEqual(["v1"]);
  });
  it("finds a car by its name and a person by name, phone or plate", () => {
    expect(find("tata nex").cars.map((x) => x.car.id)).toEqual(["v2"]);
    expect(find("asha").people.map((c) => c.id)).toEqual(["c1"]);
    expect(find("98000 00102").people.map((c) => c.id)).toEqual(["c2"]);
    expect(find("GJ01AB1234").people.map((c) => c.id)).toEqual(["c1"]);
  });
  it("finds a bill by any part of its number, and reads bills only when it could be one", () => {
    expect(find("00012").bills.map((i) => i.id)).toEqual(["i1"]);
    expect(find("inv-2026-00012").bills.map((i) => i.id)).toEqual(["i1"]);
    expect(couldBeBill("asha")).toBe(false);
    expect(couldBeBill("0012")).toBe(true);
  });
  it("finds pages by name, including pages merged into another", () => {
    expect(find("past bills").pages.map((p) => p.href)).toEqual(["/invoices/past"]);
    expect(find("stories").pages.map((p) => p.href)).toEqual(["/offers"]);
    expect(find("stock").pages.map((p) => p.href)).toEqual(["/store?show=workshop"]);
  });
  it("shows cars before anything is typed and nothing for words that match nothing", () => {
    expect(find("").cars).toHaveLength(2);
    const none = find("zzzz");
    expect([none.cars, none.people, none.bills, none.pages].flat()).toEqual([]);
  });
});
