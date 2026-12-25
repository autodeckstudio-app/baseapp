import React from "react";
import { act, create } from "react-test-renderer";
import { expect, it, vi } from "vitest";

const shown = vi.hoisted(() => ({ rows: [] as any[], pick: null as any }));
vi.mock("../floor", () => ({ Panel: ({ children }: any) => <div>{children}</div>, PanelRow: (p: any) => { shown.rows.push(p); return null; }, Section: ({ children }: any) => <div>{children}</div> }));
vi.mock("../TabPills", () => ({ TabPills: () => null }));
vi.mock("./PaintDemo", () => ({ PaintDemo: () => null }));
vi.mock("./service-pieces", () => ({ AreaTabs: () => null, BrandMark: () => null, PaintDots: () => null, ProductMark: () => null, WorkScene: () => null, PickCard: (p: any) => { shown.pick = p; return null; } }));
import { areaView, type Level } from "../../lib/services-area";
import { ServicesArea } from "./ServicesArea";
import { ServicesList } from "./ServicesList";

const make = (id: string, name: string, brand: string, basePrice: number, category = "ppf", family = "PPF") => ({ id, name, brand, basePrice, category, description: "", active: true, customerMenu: { home: "paint", family, priceMode: "fixed", priceNote: "", priceCondition: "" } }) as any;
const all = [make("gp", "Garware Plus", "Garware", 95000), make("ap", "AVVYX Prime", "AVVYX", 75000), make("gt", "Garware Titanium", "Garware", 130000), make("pps", "Standard PPS", "Standard", 40000, "ppf", "PPS"), make("ppc", "Keramic PPC", "Keramic", 40000, "ceramic", "Ceramic")];
const p = { all, price: (s: any) => `Rs ${s.basePrice}`, amount: () => null, onOpen: vi.fn(), onAsk: vi.fn(), onPath: vi.fn() };
const open = (level: Level) => { shown.rows = []; act(() => { create(<ServicesArea p={p} view={{ ...areaView({ home: "paint" }), level }} car={null} paint={"white" as any} onLevel={vi.fn()} onArea={vi.fn()} onClub={vi.fn()} onTell={vi.fn()} />); }); return (title: string) => shown.rows.find((r) => r.title === title); };

it("PPF shows its brands, lowest price first, and a brand opens its products", () => {
  const row = open("ppf");
  expect(shown.rows.slice(0, 3).map((r) => [r.title, r.sub, r.value])).toEqual([["AVVYX", "Prime", "Rs 75000"], ["Garware", "2 films", "From Rs 95000"], ["Every film", undefined, undefined]]);
  row("Garware").onPress();
  expect(p.onPath).toHaveBeenLastCalledWith({ home: "paint", family: "PPF", brand: "Garware" });
  row("AVVYX").onPress();
  expect(p.onOpen).toHaveBeenLastCalledWith(expect.objectContaining({ id: "ap" }));
});
it("PPC and PPS have one product, so the brand is on the card and no list of brands follows", () => {
  for (const [level, name] of [["ppc", "Keramic PPC"], ["pps", "AutoDeck PPS"]] as const) {
    expect(open(level)("Every PPC")).toBeUndefined();
    expect(shown.pick.name).toBe(name);
  }
});
it("a brand's page holds only its own products, without the brand said twice", () => {
  shown.rows = [];
  act(() => { create(<ServicesList p={p} list={areaView({ home: "paint", family: "PPF" }).list!} brand="Garware" asks={[]} />); });
  expect(shown.rows.map((r) => r.title)).toEqual(["Plus", "Titanium"]);
});
