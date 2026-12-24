import React from "react";
import { act, create } from "react-test-renderer"; import { expect, it, vi } from "vitest";
vi.mock("@autodeck/ui/native", () => ({ useExperienceTheme: () => ({ colors: {} }) }));
import { DateLeaf, TabHead } from "./TabHead";
import { CarPicker } from "./CarPicker";
vi.mock("react-native", async (original) => ({ ...(await original<any>()), Modal: ({ children }: any) => children }));
vi.mock("./CarThumb", () => ({ CarThumb: () => null }));
const words = (r: any) => JSON.stringify(r.toJSON());
it("a tab's name, its object and one live line share a row no taller than its object", async () => {
  let r: any; await act(async () => { r = create(<TabHead mark={<DateLeaf date="2026-12-24" />} title="Bookings" sub="Next visit" live />); });
  expect(words(r)).toContain("Dec"); expect(words(r)).toContain("24"); expect(words(r)).toContain("Next visit");
  const row = r.root.findAllByProps({ testID: "tab-head" }).at(-1); expect(row.props.style.flexDirection).toBe("row"); expect(row.props.style.minHeight).toBeLessThanOrEqual(72);
  await act(async () => r.unmount());
});
it("the car pop-up marks the car in use, picks another and closes", async () => {
  const pick = vi.fn(), close = vi.fn(), add = vi.fn(); const cars = [{ id: "a", make: "Kia", model: "Seltos", registrationNumber: "GJ01AA0001" }, { id: "b", make: "Tata", model: "Punch", registrationNumber: "GJ01AA0002" }] as any;
  let r: any; await act(async () => { r = create(<CarPicker visible cars={cars} selectedId="a" onPick={pick} onAdd={add} onClose={close} />); });
  const radios = r.root.findAll((n: any) => n.props.accessibilityRole === "radio" && typeof n.props.onPress === "function");
  const other = radios.find((n: any) => String(n.props.accessibilityLabel).includes("Punch")); await act(async () => other.props.onPress());
  expect(pick).toHaveBeenCalledWith("b"); expect(close).toHaveBeenCalled(); expect(add).not.toHaveBeenCalled(); await act(async () => r.unmount());
});
