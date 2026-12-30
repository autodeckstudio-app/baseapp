import React, { useState } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { setAddedCars } from "@autodeck/core";
import { CarListPanel } from "./CarListPanel";
import { CarFields, carFieldsSize, type CarWords } from "../components/car-fields";

const h = vi.hoisted(() => ({ decide: vi.fn(), waiting: vi.fn(), picture: vi.fn() }));
vi.mock("next/link", () => ({ default: ({ children, ...props }: { children?: unknown }) => React.createElement("a", props, children as never) }));
vi.mock("./SidePanel", () => ({ SidePanel: ({ title, children }: { title: string; children: unknown }) => React.createElement("section", null, title, children as never) }));
vi.mock("../lib/car-list", () => ({ useCarList: () => undefined, getCarRequests: h.waiting, decideCarRequest: h.decide, sharedCarUrl: h.picture }));

const row = { id: "r1", kind: "car", make: "Tesla", model: "Model Y", sizeKey: null, times: 2, firstSeenAt: "2026-12-24T00:00:00Z" };
const text = (r: ReactTestRenderer) => JSON.stringify(r.toJSON());
const field = (r: ReactTestRenderer, label: string) => { const f = r.root.findAll((n) => typeof n.type === "string" && n.props["aria-label"] === label)[0]; if (!f) throw new Error(`no field ${label}`); return f; };
const type = (r: ReactTestRenderer, label: string, value: string) => act(async () => { field(r, label).props.onChange({ target: { value } }); });
const add = (r: ReactTestRenderer) => act(async () => { r.root.findByType("form").props.onSubmit({ preventDefault: () => undefined }); });
const panel = async (rows: unknown[]) => { h.waiting.mockResolvedValue(rows); let r!: ReactTestRenderer; await act(async () => { r = create(<CarListPanel open onClose={() => undefined} />); }); return r; };
beforeEach(() => { vi.clearAllMocks(); h.decide.mockResolvedValue(undefined); setAddedCars([]); });

it("adds a typed car once its size is chosen, then takes it off the list", async () => {
  const r = await panel([{ ...row, sizeKey: "hatchback" }]);
  expect(text(r)).toContain("Tesla Model Y"); expect(text(r)).toContain("Typed 2 times, as Hatchback");
  await add(r);
  expect(text(r)).toContain("Fill in the brand, model and size."); expect(h.decide).not.toHaveBeenCalled();
  await type(r, "Size", "suv"); await add(r);
  expect(h.decide).toHaveBeenCalledWith({ id: "r1", decision: "add_car", make: "Tesla", model: "Model Y", sizeKey: "suv" });
  expect(text(r)).toContain("All added");
});
it("a corrected spelling points to the real car, and its own size is used", async () => {
  const r = await panel([{ ...row, make: "Marutti", model: "Swfit" }]);
  await type(r, "Brand", "Maruti"); await type(r, "Model", "Swift");
  expect(field(r, "Size").props.disabled).toBe(true); expect(text(r)).toContain("Use this car");
  await add(r);
  expect(h.decide).toHaveBeenCalledWith(expect.objectContaining({ model: "Swift", sizeKey: "hatchback" }));
});
it("a colour needs the closest picture", async () => {
  const r = await panel([{ ...row, id: "c1", kind: "colour", make: "Hyundai", model: "Creta", colour: "Sunset Glow", paint: null }]);
  await add(r); expect(h.decide).not.toHaveBeenCalled();
  await type(r, "Closest colour", "orange"); await add(r);
  expect(h.decide).toHaveBeenCalledWith({ id: "c1", decision: "add_colour", colour: "Sunset Glow", paint: "orange" });
});
it("one tap shares a customer's studio picture, or leaves it", async () => {
  h.picture.mockResolvedValue("https://files/p.webp");
  const pic = { ...row, id: "p1", kind: "picture", make: "Hyundai", model: "Creta", paint: "white", year: 2022 };
  const press = (r: ReactTestRenderer, words: string) => act(async () => { r.root.findAll((n) => n.type === "button" && n.children.includes(words))[0]!.props.onClick(); });
  const r = await panel([pic]);
  expect(r.root.findByType("img").props.src).toBe("https://files/p.webp"); expect(text(r)).toContain("2022, white");
  await press(r, "Use picture");
  expect(h.decide).toHaveBeenLastCalledWith({ id: "p1", decision: "add_picture" }); expect(text(r)).toContain("All added");
  await press(await panel([pic]), "Not needed");
  expect(h.decide).toHaveBeenLastCalledWith({ id: "p1", decision: "ignore" });
});
it("a failed save keeps the car on the list and says so", async () => {
  h.decide.mockRejectedValue(new Error("This was already decided. Refresh."));
  const r = await panel([row]); await type(r, "Size", "suv"); await add(r);
  expect(text(r)).toContain("already decided"); expect(text(r)).toContain("Tesla Model Y");
});

let now: CarWords;
function Form() { const [car, set] = useState<CarWords>({ make: "", model: "", color: "", category: "" }); now = car; return <CarFields car={car} onChange={(p) => set((c) => ({ ...c, ...p }))} />; }
const pick = (r: ReactTestRenderer, label: string, want: string) => {
  const box = r.root.findAll((n) => n.type === "label" && n.findAll((x) => x.type === "span" && x.children.includes(label)).length > 0)[0]?.findByType("select");
  const option = box?.findAllByType("option").find((o) => o.children.includes(want));
  if (!box || !option) throw new Error(`no ${want} in ${label}`);
  return act(async () => { box.props.onChange({ target: { value: option.props.value } }); });
};
it("a listed car is picked and its size is known", async () => {
  let r!: ReactTestRenderer; await act(async () => { r = create(<Form />); });
  await pick(r, "Brand", "Hyundai"); await pick(r, "Model", "Creta"); await pick(r, "Colour", "White");
  expect(now).toMatchObject({ make: "Hyundai", model: "Creta", color: "White" }); expect(carFieldsSize(now)).toBe("suv");
  expect(r.root.findAll((n) => n.type === "input" && n.props.readOnly).map((n) => n.props.value)).toEqual(["SUV"]);
});
it("Other opens typing for brand, model and colour, and the size is asked", async () => {
  let r!: ReactTestRenderer; await act(async () => { r = create(<Form />); });
  for (const [label, words] of [["Brand", "Tesla"], ["Model", "Model Y"], ["Colour", "Sunset Glow"]] as const) { await pick(r, label, "Other"); await type(r, `${label}, typed`, words); }
  await pick(r, "Size", "SUV");
  expect(now).toEqual({ make: "Tesla", model: "Model Y", color: "Sunset Glow", category: "suv" }); expect(carFieldsSize(now)).toBe("suv");
});
