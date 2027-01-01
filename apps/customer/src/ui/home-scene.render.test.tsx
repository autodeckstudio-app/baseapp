import React from "react";
import { expect, it, vi } from "vitest";
import { act, create } from "react-test-renderer";
import { Pressable } from "react-native";
vi.mock("react-native", async () => ({ ...await vi.importActual<any>("react-native"), Image: "Image" }));
vi.mock("../lib/imagery", () => ({ sceneImagery: {}, serviceImagery: {}, detailingImage: 1, vehicleImagery: {} }));
vi.mock("./CampaignSlot", () => ({ CampaignSlot: "CampaignSlot" }));
vi.mock("./StudioFooterMockup", () => ({ StudioFooterMockup: "StudioFooterMockup" }));
vi.mock("../lib/vehicle-service", () => ({ resolveVehiclePhotoUrl: async () => null }));
import { HomeScene, HomeStageScene } from "./HomeScene";
import type { HomeViewProps } from "./home-view";

const noop = () => {};
const base = (): HomeViewProps => ({
  unread: 2, need: false, headline: "Sample is looking good", book: { label: "Book a wash, ₹900", onPress: noop },
  cars: [{ id: "car-a", title: "Sample car", plate: "SAMPLE", look: "creta-white", colour: "White" }],
  services: [{ id: "a", area: "wash", name: "A", price: "₹900" }, { id: "b", area: "wash", name: "B", price: "From ₹600" }, { id: "c", area: "protect", name: "C", price: "Quote on request" }],
  reminders: [], live: null, studio: { address: "HIDDEN", hours: "HOURS", openText: "OPEN" },
  onBell: noop, onAllServices: noop, onCategory: noop, onCar: noop, onAddCar: noop, onReminders: noop, onBook: noop, onStudio: noop, onMembership: noop, onMessage: noop,
} as unknown as HomeViewProps);
const Home = ({ p }: { p: HomeViewProps }) => <><HomeStageScene p={p} gutter={20} /><HomeScene p={p} gutter={20} /></>;
const draw = async (p: HomeViewProps) => { let r: any; await act(async () => { r = create(<Home p={p} />); }); return r; };
const button = (r: any, label: string) => r.root.findAllByType(Pressable).find((x: any) => x.props.accessibilityLabel === label);
const tap = async (r: any, label: string) => { const b = button(r, label); expect(b, label).toBeTruthy(); await act(async () => b.props.onPress()); };
const text = (r: any) => JSON.stringify(r.toJSON());
const materials = (r: any) => r.root.findByProps({ testID: "home-services" }).findAllByType(Pressable).filter((b: any) => b.props.accessibilityLabel !== "Explore every service");

it("the five materials open the five service areas, with the lowest real price and never a quote as a price", async () => {
  const p = base(), category = vi.fn(); p.onCategory = category;
  const r = await draw(p);
  for (const b of materials(r).slice(0, 5)) await act(async () => b.props.onPress());
  expect(category.mock.calls.map((x) => x[0]).sort()).toEqual(["detailing", "garage", "modifications", "paint", "washing"]);
  expect(text(r)).toContain("from ₹600"); expect(text(r)).not.toContain("Quote on request");
  await act(async () => r.unmount());
});

it.each([["Needs your OK", "See it"], ["Payment due", "See the bill"], ["Live now", "Watch it"], ["Next visit", "See the visit"]])("one event owns the scene: %s", async (kicker, label) => {
  const go = vi.fn(), book = vi.fn(), p = base();
  p.live = { kicker, title: "EVENT TITLE", detail: "Confirmed", onPress: go }; p.book = { label: "Book a wash, ₹900", onPress: book };
  const r = await draw(p);
  await tap(r, label);
  expect(go).toHaveBeenCalledOnce(); expect(book).not.toHaveBeenCalled(); expect(button(r, "Book a wash, ₹900")).toBeUndefined();
  await act(async () => r.unmount());
});

it("with two cars, the name line changes the chosen car, not only the picture", async () => {
  const p = base(), pick = vi.fn(); p.onSelectCar = pick; p.cars = [...p.cars, { id: "car-b", title: "Other car", plate: "OTHER", look: "punch-white", colour: null }];
  const r = await draw(p);
  await tap(r, "Sample car, car 1 of 2. Show the next car"); expect(pick).toHaveBeenCalledWith("car-b");
  await act(async () => r.unmount());
});

it("with no car, one add action and no book button", async () => {
  const p = base(), add = vi.fn(); p.onAddCar = add; p.cars = [];
  const r = await draw(p);
  expect(button(r, "Book a wash, ₹900")).toBeUndefined(); await tap(r, "Add your car"); expect(add).toHaveBeenCalledOnce();
  await act(async () => r.unmount());
});

it("bell, car, book, Club, services, gift, cars, papers and studio each go to their own place", async () => {
  const p = base(), calls: string[] = [], to = (n: string) => () => { calls.push(n); };
  Object.assign(p, { onBell: to("bell"), onCar: (c: any) => calls.push(c.id), book: { label: "Book a wash, ₹900", onPress: to("book") }, onMembership: to("club"), onStudio: to("studio"), onAllServices: to("services"), onGift: to("gift"), onBuyCar: to("cars"), onReminders: to("papers") });
  p.reminders = [{ title: "Insurance", detail: "Expired", chip: "Expired", danger: true }];
  const r = await draw(p);
  for (const t of ["Notifications, 2 unread", "Open Sample car", "Book a wash, ₹900", "Explore the Club", "Explore every service"]) await tap(r, t);
  for (const t of ["Insurance", "Gift a wash", "Buy or sell a car", "The studio"]) await act(async () => r.root.findAllByType(Pressable).find((x: any) => x.props.accessibilityLabel?.startsWith(t)).props.onPress());
  expect(calls).toEqual(["bell", "car-a", "book", "club", "services", "papers", "gift", "cars", "studio"]);
  expect(text(r)).not.toContain("HIDDEN");
  await act(async () => r.unmount());
});

it("a plan shows its washes and Use a wash; no plan shows the invitation", async () => {
  const p = base(), use = vi.fn(); p.club = { left: 4, total: 6, detail: "until 22 Dec", tier: "Gold" }; p.onUseWash = use;
  const r = await draw(p);
  expect(text(r)).toContain("Gold"); expect(text(r)).toContain("until 22 Dec"); await tap(r, "Use a wash"); expect(use).toHaveBeenCalledOnce(); expect(button(r, "View plan")).toBeTruthy();
  await act(async () => r.update(<Home p={{ ...p, club: null }} />));
  expect(button(r, "Use a wash")).toBeUndefined(); expect(button(r, "Explore the Club")).toBeTruthy();
  await act(async () => r.unmount());
});

it("care and reviews show only when their records exist", async () => {
  const p = base(), r = await draw(p);
  for (const id of ["home-care", "home-reviews"]) expect(r.root.findAllByProps({ testID: id })).toHaveLength(0);
  await act(async () => r.update(<Home p={{ ...p, care: [{ key: "shine", label: "Shine", value: 0.2, detail: "24 days ago", tone: "accent" }], reviews: { average: 4.8, count: 12, recent: [{ rating: 5, comment: "Came back better than new", date: "2026-12-01" }] } } as HomeViewProps} />));
  for (const t of ["24 days ago", "Came back better than new", "4.8 of 5"]) expect(text(r)).toContain(t);
  await act(async () => r.unmount());
});

it("studio contacts keep every action, a spoken name and a 44px target", async () => {
  const p = base(), icons = ["call", "whatsapp", "directions", "channel", "instagram"] as const, names = ["Call", "WhatsApp", "Directions", "Channel", "Instagram"], fns = names.map(() => vi.fn());
  p.quick = [0, 1, 2].map((i) => ({ key: icons[i]!, label: names[i]!, icon: icons[i]!, onPress: fns[i]! })); p.social = [3, 4].map((i) => ({ key: icons[i]!, title: names[i]!, icon: icons[i]!, onPress: fns[i]! })) as never;
  const r = await draw(p), row = r.root.findByProps({ testID: "home-studio-contacts" }).findAllByType(Pressable);
  expect(row.map((b: any) => b.props.accessibilityLabel)).toEqual(names);
  for (const [i, b] of row.entries()) { const s = b.props.style({ pressed: true }); expect(Math.min(s.width, s.height)).toBeGreaterThanOrEqual(44); expect(s.transform).toBeUndefined(); await act(async () => b.props.onPress()); expect(fns[i]).toHaveBeenCalledOnce(); }
  await act(async () => r.unmount());
});

it("opens each first-visit concern and keeps live work first", async () => {
  const p = base(), open = vi.fn();
  p.onCategory = open;
  const r = await draw(p);
  for (const label of ["Dirty glass", "Dull paint", "Odd noise"]) await tap(r, label);
  expect(open.mock.calls.map(call => call[0])).toEqual(["washing", "paint", "garage"]);
  await act(async () => r.update(<Home p={{ ...p, live: { kicker: "Live now", title: "Working", detail: "", onPress: noop } }} />));
  expect(button(r, "Odd noise")).toBeUndefined();
  await act(async () => r.unmount());
});

it("greets the current owner and opens history for their selected vehicle", async () => {
  const p = base(), onHistory = vi.fn();
  const r = await draw({ ...p, firstName: "Meet", onHistory });
  expect(text(r)).toContain("Welcome back, Meet");
  await tap(r, "History");
  expect(onHistory).toHaveBeenCalledWith(p.cars[0]);
  await act(async () => r.unmount());
});
