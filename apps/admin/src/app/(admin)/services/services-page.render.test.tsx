import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { beforeEach, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ auth: { claims: { tenantId: "automodz", role: "admin" } }, services: vi.fn(), old: vi.fn(), save: vi.fn() }));
vi.mock("../../../lib/auth-context", () => ({ useAdminAuth: () => h.auth }));
vi.mock("../../../lib/catalogue-service", () => ({ getServicesIncludingHidden: h.services }));
vi.mock("../../../lib/service-save", () => ({ getOldChanges: h.old, saveServices: h.save }));
vi.mock("../../../lib/service-image", () => ({ uploadServiceImage: vi.fn() }));
vi.mock("next/link", () => ({ default: ({ children, ...p }: { children: unknown }) => <a {...(p as object)}>{children as never}</a> }));
vi.mock("../../../experience/SidePanel", () => ({ SidePanel: ({ title, sub, foot, open, children }: Record<string, never>) => (open ? <section><h2>{title}</h2><p>{sub}</p>{children}{foot}</section> : null) }));
import Page from "./page";

const wash = { id: "w", name: "Regular Wash", brand: null, category: "washing", description: "Foam wash", basePrice: 60000, estimatedDurationMinutes: 60, active: true, updatedAt: "v1", displayOrder: 1, vehicleCategoryPricing: [], requiredBayType: "wash", membershipWashEligible: true, warrantyLabel: null, warrantyDurationValue: null, warrantyDurationUnit: null, customerMenu: { home: "washing", family: "Exterior wash", priceMode: "fixed", priceNote: "", priceCondition: "" } };
const says = (n: { children: unknown[] }): string => n.children.map((c) => (typeof c === "string" ? c : says(c as never))).join(" ");
const text = (r: ReactTestRenderer) => JSON.stringify(r.toJSON());
const draw = async () => { let r: ReactTestRenderer | undefined; await act(async () => { r = create(<Page />); }); return r as ReactTestRenderer; };
const tap = (r: ReactTestRenderer, words: string) => act(async () => { const b = r.root.findAll((n) => n.type === "button" && says(n as never).includes(words))[0]; expect(b, words).toBeTruthy(); b?.props.onClick(); });
const price = (r: ReactTestRenderer, v: string) => act(async () => { r.root.findAll((n) => n.type === "input" && n.props.placeholder === "1299")[0]?.props.onChange({ target: { value: v } }); });
const submit = (r: ReactTestRenderer) => act(async () => { await r.root.findAllByType("form")[0]?.props.onSubmit({ preventDefault() {} }); });
beforeEach(() => { h.auth = { claims: { tenantId: "automodz", role: "admin" } }; h.services.mockReset().mockResolvedValue([wash]); h.old.mockReset().mockResolvedValue([]); h.save.mockReset().mockResolvedValue(undefined); });

it("change a price, Save, and it is live: no publish step anywhere", async () => {
  const r = await draw();
  expect(text(r)).not.toMatch(/publish|draft/i);
  await tap(r, "Regular Wash"); expect(text(r)).toContain("Live as soon as you save");
  await price(r, "650"); await submit(r);
  expect(h.save).toHaveBeenCalledTimes(1);
  expect(h.save.mock.calls[0]?.[0]).toMatchObject({ removeDrafts: [], items: [{ serviceId: "w", expectedUpdatedAt: "v1", payload: { name: "Regular Wash", basePrice: 65000, description: "Foam wash" } }] });
  expect(text(r)).toContain("Regular Wash is saved and live."); expect(h.services).toHaveBeenCalledTimes(2);
});
it("a save that fails says why and keeps what was typed", async () => {
  h.save.mockRejectedValue(new Error("Regular Wash was changed on another screen."));
  const r = await draw(); await tap(r, "Regular Wash"); await price(r, "650"); await submit(r);
  expect(text(r)).toContain("changed on another screen"); expect(r.root.findAll((n) => n.type === "input" && n.props.placeholder === "1299")[0]?.props.value).toBe("650");
});
it("off the menu in two taps, live at once", async () => {
  const r = await draw(); await tap(r, "Regular Wash"); await tap(r, "Take off"); await tap(r, "Yes, take off");
  expect(h.save.mock.calls[0]?.[0].items[0]).toMatchObject({ serviceId: "w", payload: { active: false, basePrice: 60000 } });
});
it("changes that never went live: see what each one does, put it live or remove them all, then the card is gone", async () => {
  const payload = (more: object) => ({ ...wash, id: undefined, updatedAt: undefined, ...more });
  h.old.mockResolvedValueOnce([{ id: "d1", serviceId: "w", updatedAt: "u", payload: payload({ basePrice: 80000 }) }, { id: "d2", serviceId: null, updatedAt: "u", payload: payload({ name: "Detail SPA", basePrice: 250000 }) }]);
  const r = await draw();
  expect(text(r)).toContain("2 changes never went live");
  await tap(r, "See them"); expect(text(r)).toContain("Price ₹600 to ₹800"); expect(text(r)).toContain("New, ₹2,500");
  h.old.mockResolvedValueOnce([{ id: "d2", serviceId: null, updatedAt: "u", payload: payload({ name: "Detail SPA" }) }]);
  await tap(r, "Price ₹600"); await tap(r, "Put it live");
  expect(h.save.mock.calls[0]?.[0]).toMatchObject({ removeDrafts: ["d1"], items: [{ serviceId: "w", expectedUpdatedAt: "v1", payload: { basePrice: 80000 } }] });
  await tap(r, "Remove all"); expect(h.save).toHaveBeenCalledTimes(1); await tap(r, "Yes, remove all 1"); expect(h.save).toHaveBeenLastCalledWith({ items: [], removeDrafts: ["d2"] });
  expect(text(r)).not.toContain("never went live");
});
it("puts all live after one yes: the newest change of each service, never a service twice", async () => {
  const c = (id: string, serviceId: string | null, more: object) => ({ id, serviceId, updatedAt: "u", payload: { ...wash, id: undefined, updatedAt: undefined, ...more } });
  h.old.mockResolvedValueOnce([c("new", "w", { basePrice: 80000 }), c("older", "w", { basePrice: 70000 }), c("same", "w", {}), c("twin", null, { name: "regular wash" }), c("gone", "x", { name: "Old one" }), c("fresh", null, { name: "Detail SPA" })]);
  const r = await draw(); await tap(r, "See them");
  for (const w of ["The menu already says this", "Already on the menu", "This service is gone"]) expect(text(r)).toContain(w);
  await tap(r, "Put all live"); expect(h.save).not.toHaveBeenCalled(); await tap(r, "Yes, put 2 live");
  const sent = h.save.mock.calls[0]?.[0];
  expect(sent.items.map((i: { serviceId: string | null; payload: { name: string; basePrice: number } }) => [i.serviceId, i.payload.name, i.payload.basePrice])).toEqual([["w", "Regular Wash", 80000], [null, "Detail SPA", 60000]]);
  expect(sent.removeDrafts).toEqual(["new", "older", "same", "twin", "gone", "fresh"]);
});
it("only the owner's account sees the menu", async () => {
  h.auth = { claims: { tenantId: "other", role: "admin" } };
  expect(text(await draw())).toContain("Sign in with the owner account"); expect(h.services).not.toHaveBeenCalled();
});
