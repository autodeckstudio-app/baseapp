import { afterEach, describe, expect, it } from "vitest";
import { setAddedCars, type CarAddition } from "./car-additions";
import { findCarMake, findCarModel, listedCarSize, suggestCarMakes, suggestCarModels, unlistedParts } from "./car-models";
import { carPaint, coloursFor } from "./car-colours";

const car = (make: string, model: string, sizeKey: string, typedMake = make, typedModel = model): CarAddition => ({ kind: "car", make, model, sizeKey, typedMake, typedModel });
afterEach(() => setAddedCars([]));

describe("cars the office added", () => {
  it("a new model of a known brand is offered, found and sized like any other", () => {
    expect(listedCarSize("Maruti", "Zuma")).toBeNull();
    setAddedCars([car("Maruti Suzuki", "Zuma", "compact-suv")]);
    expect(findCarModel("maruti", "Zuma ZXi")).toMatchObject({ make: "Maruti Suzuki", model: "Zuma", sizeLabel: "Compact SUV" });
    expect(suggestCarModels("Maruti Suzuki", "zu")).toEqual(["Zuma"]);
  });
  it("a new brand joins the brands", () => {
    setAddedCars([car("Tesla", "Model Y", "suv")]);
    expect(findCarMake("tesla")?.make).toBe("Tesla");
    expect(suggestCarMakes("tes")).toEqual(["Tesla"]);
    expect(suggestCarModels("Tesla", "")).toEqual(["Model Y"]);
  });
  it("a spelling put right once points to the real car, without touching a listed brand", () => {
    setAddedCars([car("Maruti Suzuki", "Swift", "hatchback", "Marutti", "Swfit"), car("Hyundai", "Creta", "suv", "Honda", "Creta")]);
    expect(findCarModel("Marutti", "Swfit")).toMatchObject({ make: "Maruti Suzuki", model: "Swift" });
    expect(findCarModel("Honda", "Creta")).toMatchObject({ make: "Hyundai", model: "Creta" });
    expect(findCarMake("Honda")?.make).toBe("Honda");
    expect(findCarModel("Honda", "City")?.make).toBe("Honda");
  });
  it("a new colour is offered for its car and shows the right picture", () => {
    setAddedCars([{ kind: "colour", make: "Hyundai", model: "Creta", colour: "Sunset Glow", paint: "orange" }]);
    expect(coloursFor({ make: "Hyundai", model: "Creta" }).map((c) => c.name)).toContain("Sunset Glow");
    expect(coloursFor({ make: "Hyundai", model: "Venue" }).map((c) => c.name)).not.toContain("Sunset Glow");
    expect(carPaint("sunset glow")).toBe("orange");
  });
  it("only what is really new goes to the office", () => {
    expect(unlistedParts({ make: "Hyundai", model: "Creta SX", color: "white" })).toEqual([]);
    expect(unlistedParts({ make: "Hyundai", model: "Creta", color: "Unspecified" })).toEqual([]);
    expect(unlistedParts({ make: "Hyundai", model: "Creta", color: "Sunset Glow" })).toEqual([{ kind: "colour", make: "Hyundai", model: "Creta", colour: "Sunset Glow" }]);
    expect(unlistedParts({ make: "Tesla", model: "Model Y", color: "Red" })).toEqual([{ kind: "car", make: "Tesla", model: "Model Y" }]);
    expect(unlistedParts({ make: "--", model: "??", color: "Red" })).toEqual([]);
  });
});
