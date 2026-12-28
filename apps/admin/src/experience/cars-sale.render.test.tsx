import type React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("@autodeck/ui/car-list", () => ({ useCarList: () => undefined }));
vi.mock("next/link", () => ({ default: ({ children, ...p }: { children: unknown }) => <a {...(p as object)}>{children as never}</a> }));
vi.mock("./SidePanel", () => ({ SidePanel: ({ title, sub, foot, open, children }: Record<string, never>) => (open ? <section><h2>{title}</h2><p>{sub}</p>{children}{foot}</section> : null) }));
import { CarSalePanel, CarsView, LeadPanel, saleInput } from "./CarsView";

const text = (r: ReactTestRenderer) => JSON.stringify(r.toJSON());
const words = (n: unknown): string => (typeof n === "string" || typeof n === "number" ? String(n) : Array.isArray(n) ? n.map(words).join("") : n && typeof n === "object" && "props" in n ? words((n as { props: { children?: unknown } }).props.children) : "");
const draw = async (el: React.ReactElement) => { let r: ReactTestRenderer | undefined; await act(async () => { r = create(el); }); return r as ReactTestRenderer; };
const button = (r: ReactTestRenderer, w: string) => r.root.findAllByType("button").find((b) => words(b.props.children).includes(w));
const press = (r: ReactTestRenderer, w: string) => act(async () => { button(r, w)!.props.onClick(); });
beforeAll(() => { URL.createObjectURL = () => "blob:x"; URL.revokeObjectURL = () => undefined; });

const car = (more = {}) => ({ id: "c1", source: "studio", status: "live", make: "Honda", model: "City", variant: null, year: 2020, kmDriven: 30000, fuel: "petrol", gearbox: "manual", bodyType: "sedan", owners: 1, colour: "White", area: "Bopal", askingPrice: 80000000, description: "Clean", insuranceValidTill: null, photoUrls: ["https://x/a.jpg", "https://x/b.jpg"], photoPaths: ["t/a.jpg", "t/b.jpg"], mine: false, rejectionReason: null, createdAt: "2026-12-01T05:00:00Z", sellerName: "Ravi", sellerPhone: "+919800000009", registrationNumber: "GJ01AB1234", reservePrice: 75000000, adminNotes: "RC seen", expiresAt: null, ...more }) as never;
const lead = (more = {}) => ({ id: "l1", tenantId: "t", listingId: "c1", kind: "interest", buyerId: "b", buyerName: "Asha", buyerPhone: "+919800000101", note: null, status: "new", createdAt: "2026-12-20T05:00:00Z", updatedAt: "2026-12-20T05:00:00Z", ...more }) as never;
const acts = () => ({ save: vi.fn(async () => undefined), review: vi.fn(async () => undefined), website: vi.fn(async () => undefined), remove: vi.fn(async () => undefined), sell: vi.fn(async () => undefined) });
const noop = () => undefined;
const panel = (c: never, act_: ReturnType<typeof acts>, more = {}) => <CarSalePanel car={c} leads={[lead()]} open onClose={noop} onLead={noop} act={act_} onSite={undefined} {...more} />;

describe("Cars for sale", () => {
  it("a car waiting for a yes comes first, and people who asked can be called", async () => {
    const r = await draw(<CarsView listings={[car(), car({ id: "p", status: "pending", model: "Amaze" }), car({ id: "s", status: "sold", model: "Jazz" })]} leads={[lead(), lead({ id: "l2", buyerName: "Old", status: "closed" })]} error={null} onOpen={noop} />);
    for (const w of ["Waiting for your yes", "Amaze", "2020 Honda City", "1 asked", "Asha", "Call"]) expect(text(r)).toContain(w);
    expect(text(r)).not.toContain("Jazz"); expect(text(r)).not.toContain('"Old"');
    await press(r, "Hidden and sold"); expect(text(r)).toContain("Jazz");
  });
  it("a car whose time is over is never called on sale, says so, and goes back for as long as the office picks", async () => {
    const over = car({ id: "o", model: "Civic", status: "expired", expiresAt: "2026-12-01T05:00:00Z" });
    const r = await draw(<CarsView listings={[car({ expiresAt: "2027-02-01T05:00:00Z" }), over]} leads={[]} error={null} onOpen={noop} />);
    for (const w of ["Time over", "Civic", "ended 1 Dec", "until 1 Feb"]) expect(text(r)).toContain(w);
    await press(r, "Hidden and sold"); expect(text(r).split("Civic")).toHaveLength(2);
    const a = acts(), p = await draw(panel(over, a));
    expect(text(p)).toContain("Buyers do not see it"); expect(text(p)).toContain("Its time ended on 1 Dec");
    await press(p, "Put it on sale"); expect(a.sell).toHaveBeenLastCalledWith(expect.objectContaining({ id: "o" }), null);
    await press(p, "30 days"); await press(p, "Put it on sale"); expect(a.sell).toHaveBeenLastCalledWith(expect.anything(), 30);
    const theirs = await draw(panel(car({ id: "m", source: "customer", status: "expired" }), a));
    await press(theirs, "Put it on sale"); expect(a.sell).toHaveBeenLastCalledWith(expect.anything(), 60);
  });
  it("changing details never puts a car on sale or takes it off, and a car on sale is hidden by its own button", async () => {
    const a = acts();
    for (const status of ["expired", "live", "reserved"]) {
      const r = await draw(panel(car({ status }), a));
      await press(r, "Change the details"); expect(text(r)).not.toContain("Buyers can see it");
      await act(async () => { r.root.findByType("form").props.onSubmit({ preventDefault: noop }); });
      expect((a.save.mock.lastCall as unknown as [object])[0]).not.toHaveProperty("status");
    }
    const r = await draw(panel(car(), a)); expect(text(r)).toContain("Until it is sold");
    await press(r, "Stop showing it"); expect(a.save).toHaveBeenLastCalledWith(expect.objectContaining({ status: "draft" }), []);
  });
  it("a test car goes after one question", async () => {
    const a = acts(), r = await draw(panel(car(), a));
    await press(r, "A test or a mistake"); expect(a.remove).not.toHaveBeenCalled();
    await press(r, "Yes, remove"); expect(a.remove).toHaveBeenCalledWith(expect.objectContaining({ id: "c1" }));
  });
  it("a no needs a reason the seller can read", async () => {
    const a = acts(); const r = await draw(panel(car({ status: "pending" }), a));
    expect(button(r, "Edit")).toBeUndefined();
    await press(r, "Not this one"); expect(button(r, "Tell the seller")!.props.disabled).toBe(true);
    await act(async () => { r.root.findAll((n) => n.type === "input" && n.props["aria-label"] === "Why, for the seller")[0]!.props.onChange({ target: { value: "Loan open" } }); });
    await press(r, "Tell the seller"); expect(a.review).toHaveBeenCalledWith(expect.anything(), false, "Loan open");
  });
  it("selling asks first and keeps every other detail, private ones included", async () => {
    const a = acts(); const r = await draw(panel(car(), a));
    await press(r, "It is sold"); expect(a.save).not.toHaveBeenCalled(); await press(r, "Yes, sold");
    expect(a.save).toHaveBeenCalledWith(expect.objectContaining({ listingId: "c1", status: "sold", askingPrice: 80000000, reservePrice: 75000000, sellerPhone: "+919800000009", adminNotes: "RC seen", photoPaths: ["t/a.jpg", "t/b.jpg"] }), []);
  });
  it("approves one photo for the website", async () => {
    const a = acts(); const r = await draw(panel(car(), a));
    await press(r, "Photo on the website"); expect(text(r)).toContain("No plate, people or papers");
    await act(async () => { r.root.findAll((n) => n.type === "button" && n.props["aria-label"] === "Use photo 2 on the website")[0]!.props.onClick(); });
    expect(a.website).toHaveBeenCalledWith(expect.anything(), "t/b.jpg");
  });
  it("says what to fix before a car can be saved", () => {
    const f = { make: "Honda", model: "City", variant: "", year: "2020", km: "", fuel: "petrol", gearbox: "manual", body: "", owners: "1", colour: "White", area: "Bopal", price: "8,00,000", description: "", insurance: "", sellerName: "", sellerPhone: "", reg: "", reserve: "", notes: "" } as const;
    expect(saleInput(f, "live", ["a"])).toEqual({ error: "Check the year, kilometres and owners." });
    expect(saleInput({ ...f, km: "30,000" }, "live", [])).toEqual({ error: "Add a photo." });
    expect(saleInput({ ...f, km: "30,000" }, "live", ["a"])).toMatchObject({ input: { askingPrice: 80000000, kmDriven: 30000, reservePrice: null } });
  });
  it("marks a buyer as called", async () => {
    const mark = vi.fn(async () => undefined); const r = await draw(<LeadPanel lead={lead()} car={car()} open onClose={noop} onCar={noop} mark={mark} />);
    expect(text(r)).toContain("tel:+919800000101"); await press(r, "I called them"); expect(mark).toHaveBeenCalledWith(expect.anything(), "contacted");
  });
});
