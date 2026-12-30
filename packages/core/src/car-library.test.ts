import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CAR_MAKES, carPaint, isCutPhoto, pictureOf, REAL_CARS, realCar, setAddedCars, sharedPicture } from "./index.js";

const FILES = new URL("../../../apps/customer/public/cars/real/", import.meta.url);
describe("real photos of cars", () => {
  it("shows one only for that model, those years and that paint", () => {
    expect(realCar({ make: "Kia", model: "Seltos", year: 2024, color: "Glacier White" })).toBe("kia-seltos-white");
    expect(realCar({ make: "Kia", model: "Seltos", year: "2020", color: "Glacier White" })).toBeNull();
    expect(realCar({ make: "Kia", model: "Seltos", color: "Glacier White" })).toBeNull();
    expect(realCar({ make: "Mahindra", model: "Thar", year: 2022, color: "Everest White" })).toBe("mahindra-thar-white");
    expect(realCar({ make: "BMW", model: "X5", year: 2021, color: "Alpine White" })).toBeNull();
    expect(realCar({ make: "Mahindra", model: "Thar Roxx", year: 2024, color: "Tango Red" })).toBeNull();
    expect(realCar({ make: "Mahindra", model: "Thar", year: 2022, color: "Tango Red" })).toBe("mahindra-thar-red");
    expect(realCar(null)).toBeNull();
    expect(realCar({ make: null, model: null, year: null, color: null })).toBeNull();
  });
  it("has both sizes of every picture, and no picture nobody can reach", () => {
    expect(readdirSync(FILES).sort()).toEqual(REAL_CARS.flatMap((r) => r.paints.flatMap((p) => [`${r.id}-${p}.webp`, `${r.id}-${p}-s.webp`])).sort());
  });
  it("a picture the office shared is for that model and paint, and the closest year wins", () => {
    const one = (id: string, year: number, paint: "white" | "red") => ({ kind: "picture" as const, id, make: "Hyundai", model: "Creta", year, paint });
    setAddedCars([one("w21", 2021, "white"), one("w22", 2022, "white"), one("r22", 2022, "red")]);
    const car = { make: "hyundai", model: "Creta ", year: 2022, color: "Polar White" };
    expect(sharedPicture(car)).toBe("w22");
    expect(sharedPicture({ ...car, year: 2020 })).toBe("w21");
    for (const other of [{ ...car, year: 2024 }, { ...car, year: null }, { ...car, color: "Titan Grey" }, { ...car, color: "Mystery" }, { ...car, model: "Creta N Line" }, null]) expect(sharedPicture(other)).toBeNull();
    setAddedCars([]);
    expect(sharedPicture(car)).toBeNull();
    expect(pictureOf(car)).toEqual({ make: "hyundai", model: "Creta", year: 2022, paint: "white" });
  });
  it("names only models from our own car list", () => {
    for (const r of REAL_CARS) for (const m of r.models) expect(CAR_MAKES.some((b) => b.make === r.make && Object.values(b.models).flat().includes(m)), `${r.id} ${m}`).toBe(true);
    expect(carPaint("Platinum White")).toBe("white");
  });
  it("knows a finished studio picture from a plain photo", () => {
    expect(isCutPhoto("t/vehicles/v/cover.cut.3f-a.webp")).toBe(true);
    for (const p of ["t/vehicles/v/cover.3fa.jpg", "https://x/cover.png", null, undefined]) expect(isCutPhoto(p)).toBe(false);
  });
});
