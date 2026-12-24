import React from "react"; import fs from "node:fs"; import path from "node:path";
import { act, create } from "react-test-renderer"; import { beforeEach, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ runtime: null as any }));
vi.mock("./runtime", () => ({ useExperienceRuntime: () => h.runtime })); vi.mock("./LiveExtras", () => ({ LiveExtras: () => null })); vi.mock("./LiveCartReview", () => ({ liveCartCSS: "", LiveCartReview: () => null }));
vi.mock("expo-asset", () => ({ Asset: { fromModule: (x: any) => ({ uri: x }) } }));
import { ExperienceView } from "./ExperienceView";
const rows = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../../test/fixtures/service-menu-20261122.json"), "utf8")).services;
const toggle = vi.fn(() => ({ ok: true, error: null, replacedIds: [] }));
const setup = (p: any, ids: string[] = []) => { h.runtime = { services: rows, original: rows, theme: "light", path: p, eligible: (s: any) => !s.priceOnRequest && !s.customerMenu.bookingMode, price: (s: any) => (s.priceOnRequest ? "Quote on request" : "\u20b9" + s.basePrice / 100), priceLabel: () => "", cart: { ids, state: { selected: [], crossBay: false, invalidSelection: false, scopeIssue: null }, toggle, remove: vi.fn(), clear: vi.fn() }, onOpen: vi.fn(), onPath: vi.fn(), onQuote: vi.fn(), selection: { scope: "s" }, pricingVehicle: { category: "suv" }, onHelp: vi.fn(), onCoordinate: vi.fn(), onBookSelection: vi.fn(), onChooseCar: vi.fn(), refreshError: false, onRefresh: vi.fn() }; };
const mount = async () => { let r: any; await act(async () => { r = create(<ExperienceView />); }); return r; };
const cards = (r: any) => r.root.findAllByType("article");
const press = (r: any, label: string) => act(async () => r.root.findAllByType("button").find((b: any) => b.props["aria-label"] === label).props.onClick());
beforeEach(() => { toggle.mockClear(); vi.stubGlobal("document", { activeElement: null }); vi.stubGlobal("HTMLElement", class {}); });

it.each(["washing", "detailing", "garage", "modifications"])("%s lists every option on one page, and a filter narrows it", async (home) => {
  setup({ home }); const r = await mount(); const total = rows.filter((s: any) => s.active && s.customerMenu.home === home).length;
  expect(cards(r)).toHaveLength(total); expect(r.root.findAllByType("h1")).toHaveLength(1);
  const chips = r.root.findByProps({ className: "ap-chips" }).findAllByType("button"); expect(chips[0].props["aria-pressed"]).toBe(true);
  await act(async () => chips[1].props.onClick()); expect(cards(r).length).toBeLessThan(total); expect(cards(r).length).toBeGreaterThan(0);
  expect(h.runtime.onPath).toHaveBeenCalledWith({ home, family: expect.any(String) });
  await press(r, "Show all"); expect(cards(r)).toHaveLength(total); expect(h.runtime.onPath).toHaveBeenLastCalledWith({ home }); await act(async () => r.unmount());
});
it("the row opens the service; its small button only adds it", async () => {
  setup({ home: "washing" }); const r = await mount(); const card = cards(r)[0], id = card.props["data-service-id"];
  await act(async () => card.findByProps({ className: "ap-row-open" }).props.onClick()); expect(h.runtime.onOpen).toHaveBeenCalledWith(id); expect(toggle).not.toHaveBeenCalled();
  await act(async () => card.findByProps({ className: "ap-add" }).props.onClick()); expect(toggle).toHaveBeenCalledOnce(); expect(h.runtime.onOpen).toHaveBeenCalledOnce(); await act(async () => r.unmount());
});
it("ceramic shows three picks, then one brand at a time", async () => {
  setup({ home: "paint" }); const r = await mount(); expect(cards(r)).toHaveLength(3); expect(r.root.findAllByType("em").filter((e: any) => e.children[0] === "Our pick")).toHaveLength(1);
  const brand = r.root.findByProps({ className: "ap-brands" }).findAllByType("button")[0]; await act(async () => brand.props.onClick()); expect(cards(r).length).toBeGreaterThan(3);
  await act(async () => r.root.findByProps({ className: "ap-brands" }).findAllByType("button")[0].props.onClick()); expect(cards(r)).toHaveLength(3); await act(async () => r.unmount());
});
it("the cart bar shows only when something is added", async () => {
  setup({ home: "washing" }); let r = await mount(); expect(r.root.findAllByProps({ className: "ap-bar" })).toHaveLength(0); await act(async () => r.unmount());
  setup({ home: "washing" }, [rows[0].id]); r = await mount(); expect(JSON.stringify(r.toJSON())).toContain("Review and book"); await act(async () => r.unmount());
});
