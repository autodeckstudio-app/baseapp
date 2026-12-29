import React from "react";
import { act, create } from "react-test-renderer";
import { expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ placed: [] as Record<string, unknown>[], priced: [] as unknown[] }));
const svc = (id: string, name: string, category: string) => ({ id, name, category, active: true, brand: null });
vi.mock("expo-router", () => ({ useRouter: () => ({ push() {}, navigate() {} }), useLocalSearchParams: () => ({ serviceId: "wash", extras: "film" }) }));
vi.mock("../../../hooks/useAuth", () => ({ useAuth: () => ({ status: "ready" }) }));
vi.mock("../../../hooks/useOrder", async () => { const { BOOKING_RULES } = await import("@autodeck/core"); return { useOrder: () => ({ rules: BOOKING_RULES, ready: true, busy: false, problem: null, place: async (w: Record<string, unknown>) => { h.placed.push(w); } }) }; });
vi.mock("../../../lib/vehicle-size", () => { const car = { id: "v", make: "Kia", model: "Seltos", registrationNumber: "GJ01AB1234", category: "suv" }; return { usePricingVehicle: () => ({ vehicles: [car], vehicle: car }) }; });
vi.mock("../../../lib/catalogue-service", () => ({
  getServiceCatalogue: async () => [svc("wash", "Regular Wash", "washing"), svc("film", "Premium Film", "ppf")],
  supplyFor: (id: string) => (id === "film" ? "order" : null),
  calculateServicePrice: async (id: string, _s: string, extras: string[]) => { h.priced.push([id, ...extras]); const total = id === "film" ? 100000 : 160000; return { breakdown: { basePrice: total, scopeAdjustment: 0, addOns: [], tax: 0, total } }; },
}));
vi.mock("../../../ui/CarPicker", () => ({ CarPicker: () => null }));
vi.mock("../../../ui/ObjectHeader", () => ({ ObjectHeader: () => null }));
vi.mock("../../../ui/services/service-pieces", () => ({ VisitSteps: () => null }));
vi.mock("../../../ui/HalfNow", () => ({ HalfNowTerms: () => null }));
vi.mock("../../../ui/floor", () => ({ Panel: ({ children }: { children: React.ReactNode }) => <>{children}</>, PanelRow: () => null, Section: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock("../../../ui/choices", () => ({ Facts: () => null, Choice: (p: object) => React.createElement("choice", p) }));
vi.mock("../../../ui/Dock", () => ({ DOCK_ROOM: 0, STEP_ROOM: 0, Dock: (p: object) => React.createElement("dock", p) }));
vi.mock("../../../ui/kit", () => ({ Button: () => null, Loading: () => null, Notice: () => null, T: () => null, formatPlate: (x: string) => x, rupees: (p: number) => `R${p / 100}`, Screen: ({ children, dock }: { children: React.ReactNode; dock: React.ReactNode }) => <>{children}{dock}</> }));
import OrderScreen from "./order";

it("a wash with a film we must order: together by default, or the wash first and only the film ordered", async () => {
  let r!: ReturnType<typeof create>;
  await act(async () => { r = create(<OrderScreen />); });
  const choice = (title: string) => r.root.findAll((n) => String(n.type) === "choice" && n.props.title === title)[0]!;
  const pay = () => act(async () => { r.root.findAll((n) => String(n.type) === "dock")[0]!.props.main.onPress(); });
  await pay();
  expect(h.placed[0]).toMatchObject({ serviceId: "wash", extraIds: ["film"], totalPaise: 160000 });
  expect(h.placed[0]).not.toHaveProperty("next");
  await act(async () => { choice("Regular Wash now").props.onPress(); });
  await pay();
  expect(h.priced.at(-1)).toEqual(["film"]);
  expect(h.placed[1]).toMatchObject({ serviceId: "film", extraIds: [], totalPaise: 100000, next: ["wash"] });
});
