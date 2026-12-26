import { act, create } from "react-test-renderer";
import { expect, it, vi } from "vitest";
vi.mock("../lib/service-image", () => ({ uploadServiceImage: vi.fn() }));
vi.mock("./SidePanel", () => ({ SidePanel: ({ children }: any) => <div>{children}</div> }));
import { ServicesView } from "./ServicesView";

const make = (id: string, name: string, brand: string | null, category: string, family: string) => ({ id, name, brand, category, basePrice: 100000, description: "", active: true, vehicleCategoryPricing: [], customerMenu: { home: "paint", family, priceMode: "fixed", priceNote: "", priceCondition: "" } }) as any;
it("Protection lists each kind, then its brands, then the products", () => {
  const services = [make("a", "Film one", "Garware", "ppf", "PPF"), make("b", "Film two", "LLumar", "ppf", "PPF"), make("c", "Film three", "Garware", "ppf", "PPF"), make("d", "Standard PPS", "Standard", "ppf", "PPS"), make("e", "Keramic PPC", "Keramic", "ceramic", "Ceramic")];
  let root: any;
  act(() => { root = create(<ServicesView {...({ services, loading: false, busy: false, error: null, message: null, onSave: vi.fn() } as any)} />); });
  const words = root.root.findAll((n: any) => typeof n.type === "string" && ["h2", "h3", "b"].includes(n.type)).map((n: any) => (n.type === "h2" ? n.findByType("span").children[0] : n.children[0]));
  const at = (w: string) => words.indexOf(w);
  expect([at("PPC"), at("Keramic"), at("PPS"), at("AutoDeck"), at("PPF"), at("Garware"), at("LLumar")].every((n, i, all) => n >= 0 && (i === 0 || n > all[i - 1]!))).toBe(true);
  expect(words.slice(at("Garware") + 1, at("Garware") + 3)).toEqual(["Film one", "Film three"]);
});
