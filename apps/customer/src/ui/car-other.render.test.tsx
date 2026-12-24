import React, { useState } from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { expect, it, vi } from "vitest";
import { CarColourField, CarNameFields } from "./CarNameFields";

vi.mock("react-native", () => ({ View: "View" }));
vi.mock("./kit", () => ({ Field: "Field", T: "T" }));
vi.mock("./inputs", () => ({ SelectField: "SelectField" }));
vi.mock("@autodeck/ui/native", () => ({ PickRow: "PickRow" }));
vi.mock("../lib/vehicle-size", () => ({ VEHICLE_SIZES: [] }));

let now = { make: "", model: "", color: "" };
function Form() {
  const [car, set] = useState(now); now = car;
  return <><CarNameFields make={car.make} model={car.model} onMake={(make) => set((c) => ({ ...c, make }))} onModel={(model) => set((c) => ({ ...c, model }))} /><CarColourField make={car.make} model={car.model} value={car.color} onChange={(color) => set((c) => ({ ...c, color }))} /></>;
}
const at = (r: ReactTestRenderer, kind: string, label: string) => r.root.findAll((n) => (n.type as unknown) === kind && n.props.label === label)[0];

it("Other opens typing for brand, model and colour, and says it will be added", async () => {
  let r!: ReactTestRenderer; await act(async () => { r = create(<Form />); });
  for (const [row, label, words] of [["Car brands", "Make", "Tesla"], ["Car colours", "Colour", "Sunset Glow"]] as const) {
    await act(async () => at(r, "PickRow", row)?.props.onOther());
    expect(at(r, "Field", label)?.props.autoFocus).toBe(true);
    await act(async () => at(r, "Field", label)?.props.onChangeText(words));
  }
  await act(async () => at(r, "Field", "Model")?.props.onChangeText("Model Y"));
  expect(now).toEqual({ make: "Tesla", model: "Model Y", color: "Sunset Glow" });
  expect(r.root.findAll((n) => (n.type as unknown) === "T" && String(n.props.children).startsWith("New to us")).length).toBe(2);
});
it("a listed car still takes two taps", async () => {
  now = { make: "", model: "", color: "" };
  let r!: ReactTestRenderer; await act(async () => { r = create(<Form />); });
  await act(async () => at(r, "PickRow", "Car brands")?.props.onPick("Hyundai"));
  await act(async () => at(r, "PickRow", "Car models")?.props.onPick("Creta"));
  expect(now).toMatchObject({ make: "Hyundai", model: "Creta" });
  expect(at(r, "PickRow", "Car models")?.props.onOther).toBeUndefined();
});
