import { describe, expect, it } from "vitest";
import { CAR_MAKES, carSizeLabel, findCarMake, findCarModel, listedCarSize, suggestCarMakes, suggestCarModels } from "./car-models";
import { CAR_COLOURS, CAR_PAINTS, FACTORY_CARS, carPaint, coloursFor } from "./car-colours";

describe("car models", () => {
  it("lists every model once per brand", () => {
    for (const m of CAR_MAKES) {
      const names = Object.values(m.models).flat().map((n) => n.toLowerCase().replace(/[^a-z0-9]/g, ""));
      expect(new Set(names).size, m.make).toBe(names.length);
    }
  });
  it("offers only listed models first", () => {
    for (const m of CAR_MAKES) for (const t of m.top ?? []) expect(Object.values(m.models).flat(), `${m.make} ${t}`).toContain(t);
    expect(suggestCarModels("Hyundai", "", 2)).toEqual(["Creta", "Venue"]);
  });
  it("knows a brand by its short names", () => {
    expect(findCarMake("maruti")?.make).toBe("Maruti Suzuki");
    expect(findCarMake(" VW ")?.make).toBe("Volkswagen");
    expect(findCarMake("")).toBeNull();
    expect(findCarMake("Bugatti")).toBeNull();
  });
  it("sets the size from the car", () => {
    expect(listedCarSize("Maruti Suzuki", "Swift")).toBe("hatchback");
    expect(listedCarSize("Honda", "City")).toBe("sedan");
    expect(listedCarSize("Hyundai", "Creta")).toBe("suv");
    expect(listedCarSize("Toyota", "Innova Crysta")).toBe("van");
    expect(listedCarSize("Mahindra", "XUV700")).toBe("van");
    expect(listedCarSize("Tata", "Something new")).toBeNull();
  });
  it("ignores spacing, dashes and the trim, and prefers the longer name", () => {
    expect(findCarModel("maruti", "wagonr")?.model).toBe("Wagon R");
    expect(findCarModel("Maruti Suzuki", "Wagon-R VXI")?.model).toBe("Wagon R");
    expect(findCarModel("Hyundai", "Creta SX (O)")?.model).toBe("Creta");
    expect(findCarModel("Hyundai", "Hyundai Creta")?.model).toBe("Creta");
    expect(findCarModel("Mahindra", "Thar Roxx AX7L")?.model).toBe("Thar Roxx");
    expect(findCarModel("Maruti Suzuki", "Swift Dzire")?.size).toBe("sedan");
    expect(findCarModel("Mahindra", "XUV 700")?.model).toBe("XUV700");
  });
  it("does not guess from half a name", () => {
    expect(findCarModel("Hyundai", "Cre")).toBeNull();
    expect(findCarModel("Hyundai", "Citybus")).toBeNull();
  });
  it("tells Compact SUV from SUV, and trusts the saved size over the list", () => {
    expect(carSizeLabel({ make: "Tata", model: "Nexon", category: "suv" })).toBe("Compact SUV");
    expect(carSizeLabel({ make: "Tata", model: "Harrier", category: "suv" })).toBe("SUV");
    expect(carSizeLabel({ make: "Tata", model: "Nexon", category: "sedan" })).toBe("Sedan");
    expect(carSizeLabel({ make: "Rare", model: "One", category: "luxury" })).toBe("SUV");
    expect(carSizeLabel({ make: "Rare", model: "One", category: null })).toBeNull();
  });
  it("suggests brands and models while typing", () => {
    expect(suggestCarMakes("")[0]).toBe("Maruti Suzuki");
    expect(suggestCarMakes("hy")).toEqual(["Hyundai"]);
    expect(suggestCarMakes("range")).toEqual(["Land Rover"]);
    expect(suggestCarModels("Hyundai", "cr")).toContain("Creta");
    expect(suggestCarModels("Unknown", "")).toEqual([]);
  });
});

describe("car colours", () => {
  it("every car with factory colours is in the car list under the same name", () => {
    expect(FACTORY_CARS.length).toBeGreaterThan(60);
    for (const c of FACTORY_CARS) expect(findCarModel(c.make, c.model), `${c.make} ${c.model}`).toMatchObject(c);
  });
  it("offers the car's own colours first, then the plain ones, each once", () => {
    const seltos = coloursFor(findCarModel("Kia", "Seltos HTX")).map((c) => c.name);
    expect(seltos[0]).toBe("Aurora Black"); expect(seltos).toContain("White"); expect(new Set(seltos).size).toBe(seltos.length);
    for (const c of FACTORY_CARS) for (const { name, hex } of coloursFor(c)) { expect(name).not.toMatch(/roof|\(|dual/i); expect(name.length).toBeLessThanOrEqual(24); if (hex) expect(hex).toMatch(/^#[0-9A-F]{6}$/); }
  });
  it("falls back to plain colours", () => { expect(coloursFor(null)).toEqual(CAR_COLOURS); expect(coloursFor({ make: "Honda", model: "City" })).toEqual(CAR_COLOURS); });
});

describe("car picture for a colour", () => {
  it("lands every listed colour on a paint we have a picture for", () => {
    for (const c of FACTORY_CARS) for (const { name, hex } of coloursFor(c)) if (hex) expect(CAR_PAINTS).toContain(carPaint(name));
  });
  it("reads plain, factory and typed names", () => {
    const want: Record<string, string> = { White: "white", "atlas white": "white", "Abyss Black": "black", "Starry Night": "blue", "Fiery Red": "red", "Titan Grey": "grey", "Typhoon Silver": "silver", "Robust Emerald": "green", "Caffeine Brown": "brown", "Lucent Orange": "orange", "Cosmic Gold": "gold", "dark maroon": "red", "pearl white": "white", "olive green": "green" };
    for (const [name, paint] of Object.entries(want)) expect(`${name}: ${carPaint(name)}`).toBe(`${name}: ${paint}`);
    expect(carPaint("")).toBeNull();
    expect(carPaint("zebra")).toBeNull();
  });
});
