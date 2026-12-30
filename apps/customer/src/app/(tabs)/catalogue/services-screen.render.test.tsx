import React from "react";
import { act, create } from "react-test-renderer";
import { beforeEach, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ owner: "one", rows: [] as any[], reads: [] as ((rows: any[]) => void)[], published: null as null | (() => void), area: null as any, list: null as any, visit: null as any, picker: null as any, cars: [] as any[], choose: vi.fn(), ids: [] as string[], params: {} as any, router: { push: vi.fn(), replace: vi.fn(), navigate: vi.fn(), back: vi.fn(), setParams: vi.fn(), canGoBack: vi.fn(() => false) } }));
vi.mock("expo-router", () => ({ useRouter: () => h.router, useLocalSearchParams: () => h.params }));
vi.mock("../../../ui/services/ServicesArea", () => ({ ServicesArea: (p: any) => { h.area = p; return null; }, ServicesAreaScene: () => null }));
vi.mock("../../../ui/services/ServicesList", () => ({ ServicesList: (p: any) => { h.list = p; return null; } }));
vi.mock("../../../ui/services/ServicesVisit", () => ({ ServicesVisit: (p: any) => { h.visit = p; return null; }, useVisitDock: () => null }));
vi.mock("../../../ui/services/service-pieces", () => ({ VisitBar: ({ count, onPress }: any) => <button data-count={count} onClick={onPress} /> }));
vi.mock("../../../ui/NavIcon", () => ({ NavIcon: () => null }));
vi.mock("../../../ui/floor", () => ({ Ghost: () => <i />, Section: ({ children }: any) => <div>{children}</div>, Panel: ({ children }: any) => <div>{children}</div>, PanelRow: (p: any) => <a title={p.title} onClick={p.onPress} /> }));
vi.mock("../../../ui/stage", () => ({ HeadRow: ({ title }: any) => <h1>{title}</h1> }));
vi.mock("../../../ui/kit", () => ({ formatPlate: (x: string) => x, Screen: ({ children, dock, header, onBack }: any) => <section data-back={onBack}>{header}{children}{dock}</section> }));
vi.mock("../../../hooks/useAuth", () => ({ useAuth: () => (h.owner === "guest" ? { status: "unauthenticated" } : { status: "ready", user: { uid: h.owner }, claims: { tenantId: "tenant" } }) }));
vi.mock("../../../hooks/useForegroundRefresh", () => ({ useForegroundRefresh: (run: () => void, scope: string) => { React.useEffect(run, [scope]); } }));
vi.mock("../../../hooks/useCataloguePublication", () => ({ useCataloguePublication: (run: () => void) => { h.published = run; } }));
vi.mock("../../../hooks/useVisitCart", () => ({ useVisitCart: () => ({ ids: h.ids, state: {} }) }));
vi.mock("../../../ui/CarPicker", () => ({ CarPicker: (p: any) => { h.picker = p; return null; } }));
vi.mock("../../../lib/require-sign-in", () => ({ requireSignIn: vi.fn() }));
vi.mock("../../../lib/vehicle-size", () => ({ usePricingVehicle: () => ({ vehicle: h.cars[0] ?? null, vehicles: h.cars, choose: h.choose, category: null }), useVehiclePrices: () => ({}), servicePriceText: (s: any) => "live " + s.id }));
vi.mock("../../../lib/catalogue-service", () => ({ cachedServiceTotal: () => undefined, peekCatalogue: () => h.rows, getServiceCatalogue: () => new Promise((resolve) => h.reads.push(resolve)) }));
import Services from "./index";

const row = (id: string) => ({ id, name: id, active: true, category: "washing", basePrice: 60000, customerMenu: { home: "washing", family: "Exterior wash" } });
const mount = async () => { let r: any; await act(async () => { r = create(<Services />); }); return r; };
const shown = () => h.area.p.all.map((s: any) => s.id);
beforeEach(() => { h.owner = "one"; h.rows = [row("current")]; h.reads = []; h.params = { home: "washing" }; h.ids = []; h.cars = []; h.area = h.list = h.visit = null; for (const f of Object.values(h.router)) f.mockClear(); h.router.canGoBack.mockReturnValue(false); });

it("shows the live menu with live prices, and opens a service", async () => {
  await mount();
  expect(h.area.view.area).toBe("wash");
  expect(shown()).toEqual(["current"]);
  expect(h.area.p.price(row("current"))).toBe("live current");
  h.area.p.onOpen(row("current"));
  expect(h.router.push).toHaveBeenLastCalledWith({ pathname: "/(tabs)/catalogue/[id]", params: { id: "current" } });
});
it("a new publication replaces the menu, and an older answer arriving late is ignored", async () => {
  await mount();
  await act(async () => h.published!());
  expect(h.reads).toHaveLength(2);
  await act(async () => h.reads[1]!([row("new")]));
  await act(async () => h.reads[0]!([row("stale")]));
  expect(shown()).toEqual(["new"]);
});
it("one account's menu is never shown to the next", async () => {
  const r = await mount();
  h.area = null;
  await act(async () => { h.owner = "two"; r.update(<Services />); });
  expect(h.area).toBeNull();
  await act(async () => h.reads[0]!([row("private-old")]));
  expect(h.area).toBeNull();
  await act(async () => h.reads[1]!([row("new-owner")]));
  expect(shown()).toEqual(["new-owner"]);
});
it("areas change in place, so Back still leaves Services", async () => {
  await mount();
  await act(async () => h.area.onArea("protect", "dirt"));
  expect(h.router.setParams).toHaveBeenCalledWith(expect.objectContaining({ family: undefined }));
  expect(h.router.push).not.toHaveBeenCalled();
});
it("the open protection is in the address, so Back from a brand returns to it", async () => {
  h.params = { home: "paint" };
  await mount();
  expect(h.area.view.level).toBe("ppf");
  await act(async () => h.area.onLevel("ceramic"));
  expect(h.router.setParams).toHaveBeenLastCalledWith({ level: "ceramic" });
  h.params = { home: "paint", level: "ceramic" };
  await mount();
  expect(h.area.view.level).toBe("ceramic");
  h.params = { home: "paint", level: "nonsense" };
  await mount();
  expect(h.area.view.level).toBe("ppf");
});
it("a brand opens on its own page, under its name", async () => {
  h.params = { home: "paint", family: "PPF", brand: "Garware" };
  const r = await mount();
  expect(r.root.findByType("h1").props.children).toBe("Garware");
  expect(h.list).toMatchObject({ brand: "Garware", list: { kinds: ["film"] } });
  expect(h.list.asks.every((a: any) => a.sub === "Garware")).toBe(true);
});
it("a full list opened from Home goes back to Home", async () => {
  h.params = { home: "paint", family: "Ceramic", returnTo: "home", homeEntry: "coat" };
  const r = await mount();
  expect(h.list.list.kinds).toContain("ceramic");
  r.root.findByType("section").props["data-back"]();
  expect(h.router.navigate).toHaveBeenLastCalledWith("/(tabs)");
});
it("what is in the visit stays one tap away, and books as one visit", async () => {
  h.ids = ["wash", "leather"];
  const r = await mount();
  const bar = r.root.findByType("button");
  expect(bar.props["data-count"]).toBe(2);
  bar.props.onClick();
  expect(h.router.push).toHaveBeenLastCalledWith({ pathname: "/(tabs)/catalogue", params: { review: "1" } });
  h.params = { review: "1" };
  await act(async () => r.update(<Services />));
  h.visit.onBook(["wash", "leather"]);
  expect(h.router.push).toHaveBeenLastCalledWith({ pathname: "/(tabs)/book/[serviceId]", params: { serviceId: "wash", extras: "leather" } });
  h.visit.onVisit(["wash", "garage"]);
  expect(h.router.push).toHaveBeenLastCalledWith({ pathname: "/(tabs)/visit", params: { services: "wash,garage" } });
});
it("changing the car opens the picker here and never leaves the page", async () => {
  h.cars = [{ id: "a", make: "Tata", model: "Punch", registrationNumber: "" }, { id: "b" }];
  h.params = { review: "1" };
  await mount();
  await act(async () => h.visit.onCar());
  expect(h.picker.visible).toBe(true);
  h.picker.onPick("b");
  expect(h.choose).toHaveBeenCalledWith("b");
  expect(h.router.push).not.toHaveBeenCalled();
});
it("a guest sees starting prices and a way to sign in", async () => {
  h.owner = "guest";
  const r = await mount();
  expect(r.root.findAll((n: any) => n.props.title === "Starting prices").length).toBeGreaterThan(0);
  expect(h.area.car).toBeNull();
});

it("a plain Services entry shows five care areas rather than defaulting to protection", async () => {
  h.params = {};
  const r = await mount();
  expect(h.area).toBeNull();
  const rows = r.root.findAllByType("a").filter((n: any) => ["Protect", "Detail", "Wash", "Repair", "Modifications"].includes(n.props.title));
  expect(rows).toHaveLength(5);
  rows.find((n: any) => n.props.title === "Wash")!.props.onClick();
  expect(h.router.setParams).toHaveBeenCalledWith(expect.objectContaining({ home: "washing" }));
});
it("a successfully loaded empty menu does not spin forever", async () => {
  h.rows = [];
  const r = await mount();
  await act(async () => h.reads[0]!([]));
  expect(r.root.findAllByType("a").some((n: any) => n.props.title === "No services available right now")).toBe(true);
  expect(r.root.findAllByType("i")).toHaveLength(0);
});
