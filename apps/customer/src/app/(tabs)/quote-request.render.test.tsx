import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { Pressable } from "react-native";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const menu = (id: string, name: string, home: string, family: string) => ({ id, name, active: true, category: home, description: "", basePrice: 0, estimatedDurationMinutes: 0, priceOnRequest: true, customerMenu: { home, family, priceMode: "inspection", priceNote: "", priceCondition: "" } });
const h = vi.hoisted(() => ({ params: {} as Record<string, string>, auth: null as any, cars: [] as any[], services: [] as any[], ask: vi.fn(), range: vi.fn(), nav: vi.fn(), seq: 0 }));
vi.mock("expo-router", () => ({ useLocalSearchParams: () => h.params, useRouter: () => ({ push: h.nav, replace: h.nav, navigate: h.nav }), useSegments: () => [], useFocusEffect: () => {}, usePathname: () => "/quote-request" }));
vi.mock("../../hooks/useAuth", () => ({ useAuth: () => h.auth }));
vi.mock("../../lib/catalogue-service", () => ({ getServiceCatalogue: async () => h.services }));
vi.mock("../../lib/vehicle-size", () => ({ usePricingVehicle: () => ({ vehicle: h.cars[0] ?? null, vehicles: h.cars, choose: vi.fn() }) }));
vi.mock("../../lib/service-quote", () => ({ requestServiceQuote: h.ask, requestReferenceQuote: h.range, quoteOperationId: () => `op-${++h.seq}` }));
vi.mock("../../ui/CarThumb", () => ({ CarThumb: () => null }));
vi.mock("../../ui/kit", async (original) => ({ ...(await original<object>()), Field: (p: object) => React.createElement("words", p) }));
vi.mock("../../ui/CarPicker", () => ({ CarPicker: () => null }));
import AskForPrice from "./quote-request";

let r: ReactTestRenderer;
const text = () => JSON.stringify(r.toJSON());
const open = async (params: Record<string, string>) => { h.params = params; await act(async () => { r = create(<AskForPrice />); }); };
const tap = async (label: string) => act(async () => { await r.root.findAllByType(Pressable).find((b) => b.props.accessibilityLabel === label)!.props.onPress(); });
const button = (label: string) => r.root.findAllByType(Pressable).find((b) => b.props.accessibilityLabel === label);
beforeEach(() => {
  vi.clearAllMocks(); h.seq = 0;
  h.auth = { status: "ready", user: { uid: "u" }, claims: { role: "customer", tenantId: "t" }, customerDocId: "c" };
  h.cars = [{ id: "car", make: "Hyundai", model: "Creta", registrationNumber: "GJ01AB1234" }];
  h.services = [menu("tint", "3M film", "modifications", "Window tint"), menu("wrap", "Vinyl Wraps", "modifications", "Wraps"), menu("brakes", "Brake work", "garage", "Brakes")];
  h.ask.mockResolvedValue({ id: "q" }); h.range.mockResolvedValue({ id: "q" });
});
afterEach(async () => { await act(async () => r.unmount()); });

it("asks about windows for window film and sends the answers the office reads", async () => {
  await open({ serviceId: "tint" });
  expect(text()).toContain("Which windows?");
  expect(text()).not.toContain("inspection");
  expect(button("Ask for a price")!.props.disabled).toBe(true);
  await tap("All windows"); await tap("Light tint"); await tap("Ask for a price");
  expect(h.ask).toHaveBeenCalledWith("op-1", expect.any(String), { serviceId: "tint", productKey: null, vehicleId: "car", coverage: "3M film\nWindows: All windows\nLook: Light tint" });
  expect(text()).toContain("Sent to the studio");
  await tap("See my requests");
  expect(h.nav).toHaveBeenCalledWith("/(tabs)/quotes");
});
it("asks about colour and finish for wraps, and keeps one request when the first try fails", async () => {
  h.ask.mockRejectedValueOnce(new Error("offline"));
  await open({ serviceId: "wrap" });
  await tap("Full car"); await tap("Matte");
  await act(async () => { r.root.findByType("words" as never).props.onChangeText("Dark green"); });
  await tap("Ask for a price");
  expect(text()).toContain("Not sent");
  await tap("Ask for a price");
  expect(h.ask.mock.calls.map((c) => c[0])).toEqual(["op-1", "op-1"]);
  expect(h.ask.mock.calls[1]![2].coverage).toBe("Vinyl Wraps\nWhere: Full car\nFinish: Matte\nColour: Dark green");
});
it("says so when this car already has an open request", async () => {
  h.ask.mockResolvedValue({ id: "q", alreadyRequested: true });
  await open({ serviceId: "wrap" });
  await tap("Full car"); await tap("Gloss"); await tap("Ask for a price");
  expect(text()).toContain("You already asked");
});
it("sends garage work to the free look at the car", async () => {
  await open({ serviceId: "brakes" });
  expect(h.nav).toHaveBeenCalledWith({ pathname: "/(tabs)/visit", params: { services: "brakes" } });
  expect(h.ask).not.toHaveBeenCalled();
});
it("asks about a brand range by its own key", async () => {
  await open({ referenceKey: "xpel-ppf" });
  await tap("Front only"); await tap("Like new"); await tap("Ask for a price");
  expect(h.range).toHaveBeenCalledWith("op-1", expect.any(String), "xpel-ppf", "car", "Where: Front only\nPaint now: Like new");
});
it.each([["no service chosen", { params: {} }, "Choose a service first"], ["a staff account", { params: { serviceId: "wrap" }, doc: null }, "Use your customer account"], ["no car yet", { params: { serviceId: "wrap" }, cars: [] }, "Which car is it for?"]] as Array<[string, { params: Record<string, string>; doc?: null; cars?: [] }, string]>)("never sends anything with %s", async (_, given, words) => {
  if (given.doc === null) h.auth = { ...h.auth, customerDocId: null };
  if (given.cars) h.cars = given.cars;
  await open(given.params);
  expect(text()).toContain(words);
  const ask = button("Ask for a price");
  if (ask) expect(ask.props.disabled).toBe(true);
  expect(h.ask).not.toHaveBeenCalled();
});
