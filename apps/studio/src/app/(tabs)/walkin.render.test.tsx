// The New car page as staff use it, with the real kit and the services mocked at the edge: one tap for a car
// on file, one button for a new one, the one-time code, and several services as one price the customer approves.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { createElement } from "react";

const h = vi.hoisted(() => ({
  register: vi.fn(), issue: vi.fn(), vehicle: vi.fn(), cars: vi.fn(), job: vi.fn(), prepare: vi.fn(), size: vi.fn(), replace: vi.fn(),
  feed: { revision: 0 }, supply: {} as Record<string, string>, order: vi.fn(), people: [] as { id: string; name: string; phone?: string }[], plates: new Map<string, string[]>(),
}));
vi.mock("expo-crypto", () => ({ randomUUID: () => "318c5ddc-de7c-4427-b36f-e4981ed97530" }));
vi.mock("expo-router", () => ({ useLocalSearchParams: () => ({}), useRouter: () => ({ push: () => {}, back: () => {}, canGoBack: () => false, replace: h.replace }) }));
const auth = vi.hoisted(() => ({ status: "ready", user: { uid: "staff" }, claims: { tenantId: "t", role: "studio", studioId: "s" } }));
vi.mock("../../hooks/useAuth", () => ({ useAuth: () => auth }));
const SERVICES = vi.hoisted(() => [
  { id: "wash", name: "SAMPLE Wash", category: "washing", requiredBayType: "wash", basePrice: 10000, active: true },
  { id: "deep", name: "SAMPLE Deep wash", category: "washing", requiredBayType: "wash", basePrice: 20000, active: true },
  { id: "coat", name: "SAMPLE Ceramic", category: "ceramic", requiredBayType: "protection", basePrice: 900000, active: true },
  { id: "f1", name: "SAMPLE Film one", brand: "Brand A", category: "ppf", requiredBayType: "protection", basePrice: 9000000, active: true },
  { id: "f2", name: "SAMPLE Film two", brand: "Brand B", category: "ppf", requiredBayType: "protection", basePrice: 8000000, active: true },
  { id: "svc-wash-regular", name: "SAMPLE Plain wash", category: "washing", requiredBayType: "wash", basePrice: 10000, active: true },
  { id: "look", name: "SAMPLE Brake noise", category: "garage", requiredBayType: "general", basePrice: 0, priceOnRequest: true, active: true },
  { id: "first-look", name: "OFFLINE FIRST LOOK", category: "washing", requiredBayType: "wash", basePrice: 0, active: true, customerMenu: { bookingMode: "walk_in", home: "washing", family: "Car wash", priceMode: "quote", priceNote: "", priceCondition: "" } },
]);
vi.mock("../../hooks/usePublishedServices", () => ({ usePublishedServices: () => ({ services: SERVICES, supply: h.supply, loading: false, error: null, revision: h.feed.revision, refresh: () => {}, isCurrent: () => true }) }));
vi.mock("../../lib/visit-intake-service", () => ({ prepareVisitIntake: (i: unknown) => h.prepare(i) }));
vi.mock("../../lib/studio-service", () => ({ listenToJobsByDate: () => () => {}, getStudioConfig: async () => ({ bays: [{ id: "b1", name: "Bay 1", bayType: "wash", active: true }, { id: "b2", name: "Bay 2", bayType: "wash", active: true }] }), createWalkinJob: (i: unknown) => h.job(i) }));
vi.mock("../../lib/lookup-service", () => ({ listenToDirectory: (_t: string, on: (d: unknown) => void) => { on({ customers: h.people, vehicles: [], plates: h.plates }); return () => {}; }, filterDirectory: (d: { customers: { name: string }[] }, q: string) => d.customers.filter((c) => c.name.toLowerCase().includes(q.toLowerCase())) }));
vi.mock("../../lib/walkin-service", () => ({ getVehiclesForCustomer: (...a: unknown[]) => h.cars(...a), orderForWalkin: (i: unknown) => h.order(i), registerWalkinCustomer: (i: unknown) => h.register(i), issueClaimCode: (id: string) => h.issue(id), createVehicleForCustomer: (i: unknown) => h.vehicle(i), saveCarSize: (...a: unknown[]) => h.size(...a), previewServicePrice: async () => ({ breakdown: { total: 59900, tax: 0 } }) }));
vi.mock("../../components/Sheet", () => ({ Sheet: (p: { open: boolean; title: string; children?: unknown }) => (p.open ? createElement("div", { "data-sheet": p.title }, p.title, p.children as never) : null) }));

import NewCarScreen from "./walkin";

type El = ReactTestRenderer;
const text = (el: El): string => { const walk = (n: unknown): string => (n === null || n === undefined || typeof n === "boolean" ? "" : typeof n === "string" ? n : Array.isArray(n) ? n.map(walk).join(" ") : walk((n as { children?: unknown }).children)); return walk(el.toJSON()).replace(/\s+/g, " ").trim(); };
const flush = () => act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); });
async function open() { let el!: El; await act(async () => { el = create(createElement(NewCarScreen)); }); await flush(); return el; }
async function type(el: El, label: string, value: string) { await act(async () => { el.root.find((n) => n.props.label === label && typeof n.props.onChangeText === "function").props.onChangeText(value); }); }
async function tap(el: El, words: string) {
  const own = (n: { children: unknown[] }): string => n.children.map((c) => (typeof c === "string" ? c : own(c as { children: unknown[] }))).join(" ");
  const hits = el.root.findAll((n) => typeof n.props.onPress === "function" && !n.props.disabled && (n.props.label === words || n.props.title === words || n.props.accessibilityLabel === words || own(n as never).includes(words)));
  if (!hits.length) throw new Error(`Missing "${words}" in: ${text(el)}`);
  await act(async () => { hits[hits.length - 1]!.props.onPress(); });
  await flush();
}
const creta = { id: "v", ownerId: "c", make: "Hyundai", model: "Creta", registrationNumber: "GJ01AB1234", category: "suv", color: "Atlas White" };
async function newCar(el: El) {
  await type(el, "Number plate", "gj 01 ab 1234"); await type(el, "Brand", "Hyundai"); await type(el, "Model", "Creta"); await type(el, "Year", "2022");
  await tap(el, "Wash"); await tap(el, "SAMPLE Wash");
}

beforeEach(() => {
  for (const f of [h.register, h.issue, h.vehicle, h.cars, h.job, h.prepare, h.size, h.replace]) f.mockReset();
  h.feed.revision = 0; h.supply = {}; h.order.mockReset(); h.people = []; h.plates = new Map();
  h.cars.mockResolvedValue([]); h.vehicle.mockResolvedValue(creta); h.job.mockResolvedValue({ job: { id: "j1" } });
});

it("protection goes kind, brand, product; a kind with one brand skips the brand", async () => {
  const el = await open(); await tap(el, "Protection"); await tap(el, "Paint protection film");
  expect(text(el)).toContain("Brand A"); expect(text(el)).not.toContain("SAMPLE Film");
  await tap(el, "Brand A"); expect(text(el)).toContain("SAMPLE Film one"); expect(text(el)).not.toContain("SAMPLE Film two");
  await tap(el, "Ceramic coating"); expect(text(el)).toContain("SAMPLE Ceramic"); expect(text(el)).not.toContain("Brand A");
});
describe("a car we have not seen before", () => {
  const asha = { id: "c", name: "Asha Rao", email: "asha@example.com", phone: null };
  async function fill(el: El) { await newCar(el); await type(el, "Name", "Asha Rao"); await type(el, "Email, to see the visit in the app", "Asha@example.com"); }

  it("saves the person, the car and the visit with one button, in that order, in a free bay", async () => {
    h.register.mockResolvedValue({ customer: { ...asha, email: null }, created: true });
    const el = await open(); await newCar(el); await type(el, "Name", "Asha Rao");
    await tap(el, "Car is here");
    expect(h.register).toHaveBeenCalledWith({ name: "Asha Rao" });
    expect(h.vehicle).toHaveBeenCalledWith(expect.objectContaining({ ownerId: "c", registrationNumber: "GJ01AB1234", make: "Hyundai", model: "Creta", year: 2022 }));
    expect(h.job).toHaveBeenCalledWith(expect.objectContaining({ serviceId: "wash", vehicleId: "v", customerId: "c", studioId: "s", bayId: "b1" }));
    expect(h.issue).not.toHaveBeenCalled();
    expect(h.replace).toHaveBeenCalledWith("/(tabs)/jobs/arrive/j1");
  });
  it("shows the one-time code once, and opens the car only after Done", async () => {
    h.register.mockResolvedValue({ customer: asha, created: true }); h.issue.mockResolvedValue({ code: "K7X2-9QWD", expiresAt: "" });
    const el = await open(); await fill(el); await tap(el, "Car is here");
    expect(h.issue).toHaveBeenCalledTimes(1); expect(h.issue).toHaveBeenCalledWith("c");
    expect(text(el)).toContain("K7X2-9QWD"); expect(text(el)).toContain("continue with Google using asha@example.com");
    expect(h.replace).not.toHaveBeenCalled();
    await tap(el, "Done");
    expect(h.replace).toHaveBeenCalledWith("/(tabs)/jobs/arrive/j1"); expect(text(el)).not.toContain("K7X2-9QWD");
  });
  it("a code that fails never stops the car", async () => {
    h.register.mockResolvedValue({ customer: asha, created: true }); h.issue.mockRejectedValue(new Error("unavailable"));
    const el = await open(); await fill(el); await tap(el, "Car is here");
    expect(h.job).toHaveBeenCalled(); expect(text(el)).toContain("continue with Google using asha@example.com"); expect(text(el)).not.toContain("Shown once");
  });
  it("someone already on file gets no code", async () => {
    h.register.mockResolvedValue({ customer: asha, created: false });
    const el = await open(); await fill(el); await tap(el, "Car is here");
    expect(h.issue).not.toHaveBeenCalled(); expect(h.replace).toHaveBeenCalled();
  });
  it("says what is missing and saves nothing", async () => {
    const el = await open(); await tap(el, "Car is here");
    expect(text(el)).toContain("Write the number plate."); expect(h.register).not.toHaveBeenCalled(); expect(h.job).not.toHaveBeenCalled();
  });
  it("a failed save keeps what was done, so the second tap does not add the person twice", async () => {
    h.register.mockResolvedValue({ customer: { ...asha, email: null }, created: true }); h.job.mockRejectedValueOnce(new Error("bay is occupied"));
    const el = await open(); await newCar(el); await type(el, "Name", "Asha Rao"); await tap(el, "Car is here");
    expect(text(el)).toContain("That bay was just taken"); expect(h.replace).not.toHaveBeenCalled();
    await tap(el, "Car is here");
    expect(h.register).toHaveBeenCalledTimes(1); expect(h.vehicle).toHaveBeenCalledTimes(1); expect(h.job).toHaveBeenCalledTimes(2); expect(h.replace).toHaveBeenCalled();
  });
});

describe("a car already with us", () => {
  beforeEach(() => { h.people = [{ id: "c", name: "Riya Shah", phone: "+919876543210" }]; h.plates = new Map([["c", ["GJ01AB1234"]]]); h.cars.mockResolvedValue([creta]); });

  it("is one tap from part of the plate, and the person comes along", async () => {
    const el = await open(); await type(el, "Number plate", "1234"); await tap(el, "GJ01AB1234");
    expect(text(el)).toContain("Hyundai Creta"); expect(text(el)).toContain("Riya Shah");
    await tap(el, "Wash"); expect(text(el)).not.toContain("OFFLINE FIRST LOOK"); await tap(el, "SAMPLE Wash");
    expect(text(el)).toContain("₹599"); await tap(el, "Car is here");
    expect(h.register).not.toHaveBeenCalled(); expect(h.vehicle).not.toHaveBeenCalled();
    expect(h.job).toHaveBeenCalledWith({ serviceId: "wash", vehicleId: "v", vehicleCategory: "suv", customerId: "c", studioId: "s", bayId: "b1" });
  });
  it("none on the shelf: half in cash goes on the list to order, with no bay and no job today", async () => {
    h.supply = { f1: "order" };
    const el = await open(); await type(el, "Number plate", "1234"); await tap(el, "GJ01AB1234"); await tap(el, "Protection"); await tap(el, "Paint protection film"); await tap(el, "Brand A"); await tap(el, "SAMPLE Film one");
    expect(text(el)).toContain("We must order this"); expect(text(el)).not.toContain("No bay is free");
    // Half of 599 rupees, in whole rupees.
    await tap(el, "\u20b9300 paid in cash");
    expect(h.job).not.toHaveBeenCalled();
    expect(h.order).toHaveBeenCalledWith(expect.objectContaining({ serviceId: "f1", vehicleId: "v", expectedTotalPaise: 59900, expectedPayNowPaise: 30000, counter: { customerId: "c", method: "cash" } }));
    expect(text(el)).toContain("On the list to order"); await tap(el, "Next car"); expect(text(el)).toContain("Type the plate first");
  });
  it("the last one was taken a moment ago: the same page offers to order it", async () => {
    h.job.mockRejectedValue(Object.assign(new Error("None on the shelf."), { details: { code: "must_order" } }));
    const el = await open(); await type(el, "Number plate", "1234"); await tap(el, "GJ01AB1234"); await tap(el, "Wash"); await tap(el, "SAMPLE Wash"); await tap(el, "Car is here");
    expect(text(el)).toContain("The last one was just taken"); expect(text(el)).toContain("We must order this");
  });
  it("work priced after a look waits in the free area, with no bay", async () => {
    const el = await open(); await type(el, "Number plate", "1234"); await tap(el, "GJ01AB1234"); await tap(el, "Repair"); await tap(el, "SAMPLE Brake noise");
    expect(text(el)).toContain("Waits in the free area"); await tap(el, "Car is here");
    expect(h.job).toHaveBeenCalledWith(expect.objectContaining({ serviceId: "look", waitingArea: true })); expect(h.job.mock.calls[0]![0]).not.toHaveProperty("bayId");
  });

  async function two(el: El) { await type(el, "Number plate", "1234"); await tap(el, "GJ01AB1234"); await tap(el, "Wash"); await tap(el, "SAMPLE Wash"); await tap(el, "Something else too?"); await tap(el, "Wash"); await tap(el, "SAMPLE Deep wash"); }
  it("several services are one price the customer approves: no bay kept, no work started", async () => {
    h.prepare.mockResolvedValue({ id: "i", status: "offered", totalAmount: 30000, lines: [{ id: "a", name: "SAMPLE Wash", totalAmount: 10000 }, { id: "b", name: "SAMPLE Deep wash", totalAmount: 20000 }] });
    const el = await open(); await two(el); expect(text(el)).not.toContain("Free now"); await tap(el, "Ask the customer");
    expect(h.prepare).toHaveBeenCalledWith({ operationId: "318c5ddc-de7c-4427-b36f-e4981ed97530", studioId: "s", customerId: "c", vehicleId: "v", serviceIds: ["wash", "deep"] });
    expect(h.job).not.toHaveBeenCalled(); expect(text(el)).toContain("Waiting for the customer's yes"); expect(text(el)).toContain("No work started and no bay kept yet");
    await tap(el, "Next car"); expect(text(el)).toContain("Type the plate first");
  });
  it("a car on file with no size is asked once, and the size is saved before several services are priced", async () => {
    h.cars.mockResolvedValue([{ ...creta, category: undefined }]); h.prepare.mockResolvedValue({ id: "i", status: "offered", totalAmount: 30000, lines: [] });
    const el = await open(); await two(el); expect(text(el)).toContain("How big is it?");
    await tap(el, "Ask the customer"); expect(h.prepare).not.toHaveBeenCalled();
    await tap(el, "SUV"); await tap(el, "Ask the customer");
    expect(h.size).toHaveBeenCalledWith("v", expect.any(String)); expect(h.prepare).toHaveBeenCalledOnce();
    expect(h.size.mock.invocationCallOrder[0]!).toBeLessThan(h.prepare.mock.invocationCallOrder[0]!);
  });
  it("a wash next to ceramic says why and is not sent to the customer", async () => {
    const el = await open(); await type(el, "Number plate", "1234"); await tap(el, "GJ01AB1234"); await tap(el, "Protection"); expect(text(el)).not.toContain("SAMPLE Ceramic"); await tap(el, "Ceramic coating"); await tap(el, "SAMPLE Ceramic"); await tap(el, "Something else too?"); await tap(el, "Wash"); await tap(el, "SAMPLE Plain wash");
    expect(text(el)).toContain("SAMPLE Ceramic already includes a wash. SAMPLE Plain wash is not needed.");
    await tap(el, "Ask the customer"); expect(h.prepare).not.toHaveBeenCalled();
  });
  it("a change to the service list drops the choice and an answer still on its way", async () => {
    let answer!: (v: unknown) => void; h.prepare.mockImplementationOnce(() => new Promise((r) => { answer = r; }));
    const el = await open(); await two(el); await tap(el, "Ask the customer"); expect(h.prepare).toHaveBeenCalled();
    h.feed.revision = 1; await act(async () => { el.update(createElement(NewCarScreen)); }); await flush();
    await act(async () => { answer({ id: "OLD", status: "offered", totalAmount: 30000, lines: [{ id: "x", name: "STALE ESTIMATE", totalAmount: 30000 }] }); }); await flush();
    expect(text(el)).not.toContain("STALE ESTIMATE"); expect(text(el)).not.toContain("Waiting for the customer"); expect(text(el)).toContain("What is it here for?");
  });
});
