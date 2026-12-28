import { describe, expect, it } from "vitest";
import type { Customer } from "@autodeck/core";
import { NO_CAR, NO_PERSON, carInput, carProblem, draftSize, personInput, personProblem, plateOk, platesLike } from "./new-car";

const dir = { customers: [{ id: "a", name: "Asha" }, { id: "b", name: "Bharat" }] as Customer[], vehicles: [], plates: new Map([["a", ["GJ01AB1234"]], ["b", ["GJ 05 CD 1234", "MH12XY9999"]]]) };

describe("new car", () => {
  it("finds cars already here from part of a plate", () => {
    expect(platesLike(dir, "1234").map((m) => m.customer.id)).toEqual(["a", "b"]);
    expect(platesLike(dir, "gj-05 cd")).toEqual([{ customer: dir.customers[1], plate: "GJ 05 CD 1234" }]);
    expect(platesLike(dir, "12")).toEqual([]);
    expect(platesLike(null, "1234")).toEqual([]);
  });
  it("asks for one missing thing at a time and never assumes a size", () => {
    expect(carProblem(NO_CAR)).toMatch(/number plate/);
    expect(carProblem({ ...NO_CAR, plate: "GJ1" })).toMatch(/Check the number plate/);
    const plate = { ...NO_CAR, plate: "gj 01 ab 1234" };
    expect(carProblem(plate)).toMatch(/brand and model/);
    const old = { ...plate, make: "Contessa", model: "Classic", year: "1990" };
    expect(draftSize(old)).toBeNull();
    expect(carProblem(old)).toMatch(/size/);
    expect(carProblem({ ...old, size: "sedan", year: "90" })).toMatch(/year/);
    expect(carProblem({ ...old, size: "sedan" })).toBeNull();
    const creta = { ...plate, make: "Hyundai", model: "Creta", year: "2022" };
    expect(draftSize(creta)).not.toBeNull();
    expect(carProblem(creta)).toBeNull();
  });
  it("saves a clean plate and says when the colour was not given", () => {
    expect(carInput({ ...NO_CAR, plate: "gj-01 ab 1234", make: " Hyundai ", model: "Creta", year: "2022" }, "c1", "sedan")).toEqual({ ownerId: "c1", registrationNumber: "GJ01AB1234", make: "Hyundai", model: "Creta", year: 2022, color: "Unspecified", category: "sedan" });
  });
  it("needs a name; mobile and email may be empty", () => {
    expect(personProblem(NO_PERSON)).toMatch(/name/);
    expect(personProblem({ ...NO_PERSON, name: "Asha" })).toBeNull();
    expect(personProblem({ name: "Asha", phone: "98", email: "" })).toMatch(/10 digit/);
    expect(personProblem({ name: "Asha", phone: "", email: "x@" })).toMatch(/email/);
    expect(personInput({ name: " Asha ", phone: "98250 11223", email: "A@B.IN" })).toEqual({ name: "Asha", phone: "9825011223", email: "a@b.in" });
    expect(plateOk("GJ01A1234")).toBe(true);
  });
});
