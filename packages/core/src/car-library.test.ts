import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CAR_MAKES, carPaint, isCutPhoto, REAL_CARS, realCar } from "./index.js";

const FILES = new URL("../../../apps/customer/public/cars/real/", import.meta.url);
describe("real photos of cars", () => {
  it("shows one only for that model, those years and that paint", () => {
    expect(realCar({ make: "Kia", model: "Seltos", year: 2024, color: "Glacier White" })).toBe("kia-seltos-white");
    expect(realCar({ make: "Kia", model: "Seltos", year: "2020", color: "Glacier White" })).toBeNull();
    expect(realCar({ make: "Kia", model: "Seltos", color: "Glacier White" })).toBeNull();
    expect(realCar({ make: "Mahindra", model: "Thar", year: 2022, color: "Everest White" })).toBeNull();
    expect(realCar({ make: "Mahindra", model: "Thar Roxx", year: 2024, color: "Tango Red" })).toBeNull();
    expect(realCar({ make: "Mahindra", model: "Thar", year: 2022, color: "Tango Red" })).toBe("mahindra-thar-red");
    expect(realCar(null)).toBeNull();
    expect(realCar({ make: null, model: null, year: null, color: null })).toBeNull();
  });
  it("has both sizes of every picture, and no picture nobody can reach", () => {
    expect(readdirSync(FILES).sort()).toEqual(REAL_CARS.flatMap((r) => [`${r.id}.webp`, `${r.id}-s.webp`]).sort());
  });
  it("names only models from our own car list", () => {
    for (const r of REAL_CARS) expect(CAR_MAKES.some((b) => r.make.test(b.make) && Object.values(b.models).flat().some((m) => r.model.test(m))), r.id).toBe(true);
    expect(carPaint("Platinum White")).toBe("white");
  });
  it("knows a finished studio picture from a plain photo", () => {
    expect(isCutPhoto("t/vehicles/v/cover.cut.3f-a.webp")).toBe(true);
    for (const p of ["t/vehicles/v/cover.3fa.jpg", "https://x/cover.png", null, undefined]) expect(isCutPhoto(p)).toBe(false);
  });
});
