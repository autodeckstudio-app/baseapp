import { describe, expect, it } from "vitest";
import { CAR_MAKES } from "./car-models";
import { CAR_LOOKS, CAR_SHAPES, carLook, carShape, paintOfLook, shapeOfLook } from "./car-shapes";

describe("which car picture a car shows", () => {
  it("shows the car's own picture when we have it", () => {
    const own = { "Tata|Punch EV": "punch", "Honda|City": "city", "Hyundai|Creta SX (O)": "creta", "Kia|Seltos": "seltos", "Mahindra|Scorpio N": "scorpio", "Mahindra|Thar Roxx": "roxx", "Mahindra|Thar": "roxx", "Toyota|Innova Hycross": "innova", "Toyota|Innova Crysta": "innova", "Maruti|Fronx Alpha": "fronx", "Toyota|Taisor": "fronx" };
    for (const [car, shape] of Object.entries(own)) { const [make, model] = car.split("|"); expect(`${car} ${carShape({ make, model })}`).toBe(`${car} ${shape}`); }
  });
  it("tells the 2024 Swift from the one before it", () => {
    expect(carShape({ make: "Maruti Suzuki", model: "Swift", year: 2021 })).toBe("swift22");
    expect(carShape({ make: "Maruti", model: "Swift VXI", year: 2025 })).toBe("swift");
    expect(carShape({ make: "Maruti Suzuki", model: "Swift", year: null })).toBe("swift");
  });
  it("uses the same body type for a car without its own picture", () => {
    expect(carShape({ make: "Maruti Suzuki", model: "Baleno" })).toBe("swift");
    expect(carShape({ make: "Maruti Suzuki", model: "Dzire" })).toBe("city");
    expect(carShape({ make: "Tata", model: "Nexon" })).toBe("punch");
    expect(carShape({ make: "Tata", model: "Harrier" })).toBe("creta");
    expect(carShape({ make: "Maruti Suzuki", model: "Ertiga" })).toBe("innova");
    expect(carShape({ make: "Maruti Suzuki", model: "Jimny" })).toBe("roxx");
  });
  it("falls back to the size on the car's record, then to the Punch", () => {
    expect(carShape({ make: "Somebody", model: "New One", category: "sedan" })).toBe("city");
    expect(carShape({ make: "Somebody", model: "New One", category: "luxury" })).toBe("creta");
    expect(carShape(null)).toBe("punch");
  });
  it("gives every listed car a picture, in the customer's colour", () => {
    for (const m of CAR_MAKES) for (const list of Object.values(m.models)) for (const model of list ?? []) expect(CAR_SHAPES).toContain(carShape({ make: m.make, model }));
    expect(carLook({ make: "Tata", model: "Nexon", color: "Red" })).toBe("punch-red");
    expect(carLook({ make: "Tata", model: "Nexon" })).toBe("punch-white");
    expect(CAR_LOOKS).toHaveLength(100);
    expect(CAR_LOOKS.map(shapeOfLook).filter((s) => s === "swift22")).toHaveLength(10);
    expect(CAR_LOOKS.map(paintOfLook).filter((p) => p === "blue")).toHaveLength(10);
  });
});
