import type React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { describe, expect, it, vi } from "vitest";
vi.mock("../lib/firebase", () => ({ db: {}, functions: {} }));
vi.mock("next/link", () => ({ default: ({ children, ...p }: { children: unknown }) => <a {...(p as object)}>{children as never}</a> }));
vi.mock("./SidePanel", () => ({ SidePanel: ({ title, sub, foot, open, children }: Record<string, never>) => (open ? <section><h2>{title}</h2><p>{sub}</p>{children}{foot}</section> : null) }));
import { StoreView, orderNext } from "./StoreView";
import { StockPanel, movement } from "./StockPanel";
import { StoreOrderPanel } from "./StoreOrderPanel";
import { SellPanel } from "./SellPanel";

const text = (r: ReactTestRenderer) => JSON.stringify(r.toJSON());
const draw = async (el: React.ReactElement) => { let r: ReactTestRenderer | undefined; await act(async () => { r = create(el); }); return r as ReactTestRenderer; };
const words = (n: unknown): string => (typeof n === "string" || typeof n === "number" ? String(n) : Array.isArray(n) ? n.map(words).join("") : n && typeof n === "object" && "props" in n ? words((n as { props: { children?: unknown } }).props.children) : "");
const button = (r: ReactTestRenderer, w: string) => r.root.findAllByType("button").find((b) => words(b.props.children).includes(w));
const press = (r: ReactTestRenderer, w: string) => act(async () => { button(r, w)!.props.onClick(); });
const type = (r: ReactTestRenderer, label: string, value: string) => act(async () => { r.root.findAll((n) => typeof n.type === "string" && n.props["aria-label"] === label)[0]!.props.onChange({ target: { value } }); });

const spray = { id: "p", tenantId: "t", name: "Shine spray", department: "Care", blurb: "", pricePaise: 45000, active: true, variants: [{ id: "v", label: "250 ml", stock: 18, sku: "SP" }] } as never;
const gone = { ...(spray as object), id: "g", name: "Tee", variants: [{ id: "v", label: "M", stock: 0, sku: "T" }] } as never;
const foam = { id: "i", name: "Wash foam", category: "WASH", unit: "ML", stockQty: 200, lowStockThreshold: 500, costPerUnit: 10, active: true } as never;
const line = { productId: "p", variantId: "v", name: "Shine spray", variantLabel: "250 ml", quantity: 1, linePaise: 45000, pricePaise: 45000, fittedAtStudio: false };
const order = (more = {}) => ({ id: "o", number: "S-1", channel: "app", customerId: "c", customerName: "Asha", customerPhone: "+919800000101", lines: [line], status: "placed", fulfilment: "collect", collectionCode: "4821", paid: false, totalPaise: 45000, discountPaise: 0, deliveryPaise: 0, refundedPaise: 0, refunds: [], createdAt: "2026-12-24T05:00:00Z", ...more }) as never;
const settings = { open: true, deliveryPaise: 0 } as never;
const page = (more = {}) => <StoreView products={[spray, gone]} orders={[order(), order({ id: "d", customerName: "Bina", status: "completed", paid: true })]} stock={[foam]} settings={settings} isAdmin error={null} closed={null} filter="all" onFilter={() => undefined} onOpen={() => undefined} onSell={() => undefined} {...more} />;

describe("Store page", () => {
  it("shows open orders by their next step, what is left, and what runs low", async () => {
    const r = await draw(page());
    for (const w of ["Asha", "Pack", "18 left", "Sold out", "Wash foam", "Running low"]) expect(text(r)).toContain(w);
    expect(text(r)).not.toContain("Bina");
    await press(r, "Past orders"); expect(text(r)).toContain("Bina");
  });
  it("search covers orders, items and materials; staff see no Sell or Add", async () => {
    const r = await draw(page({ isAdmin: false }));
    expect(button(r, "Sell")).toBeUndefined(); expect(button(r, "Add")).toBeUndefined();
    await type(r, "Find an item, order or material", "bina");
    expect(text(r)).toContain("Bina"); expect(text(r)).toContain("No item found"); expect(text(r)).toContain("Nothing found");
  });
  it("workshop stock stays usable while the store is not switched on", async () => {
    const r = await draw(page({ closed: "Not live", products: null, orders: null }));
    expect(text(r)).toContain("Not live"); expect(text(r)).toContain("Wash foam"); expect(text(r)).not.toContain("On the shelf");
  });
  it("a failed read says so once and never keeps on loading", async () => {
    const r = await draw(page({ error: "The store could not load.", products: null, orders: null }));
    expect(text(r)).toContain("The store could not load."); expect(text(r)).toContain("Wash foam"); expect(text(r)).not.toContain("Loading");
  });
});

describe("Stock", () => {
  it("sends only the difference of a count, and refuses nonsense", () => {
    expect([movement("PURCHASE", "5", 2), movement("USAGE", "5", 9), movement("ADJUSTMENT", "7", 10), movement("ADJUSTMENT", "10", 10), movement("USAGE", "-1", 9), movement("USAGE", "", 9)]).toEqual([5, -5, -3, null, null, null]);
  });
  it("records what was used", async () => {
    const record = vi.fn(async () => undefined);
    const r = await draw(<StockPanel item={foam} txns={[]} isAdmin={false} open onClose={() => undefined} record={record} stop={async () => undefined} />);
    expect(button(r, "Counted")).toBeUndefined();
    await press(r, "Used"); await type(r, "How many", "50");
    await act(async () => { r.root.findByType("form").props.onSubmit({ preventDefault() {} }); });
    expect(record).toHaveBeenCalledWith(foam, "USAGE", -50, "");
  });
});

const act_ = () => ({ step: vi.fn(async () => undefined), pay: vi.fn(async () => undefined), link: vi.fn(async () => undefined), refund: vi.fn(async () => undefined), exchange: vi.fn(async () => undefined) });
describe("Order", () => {
  it("says the next step, and takes the money before a part leaves", async () => {
    expect(orderNext(order())).toEqual({ word: "Pack", tone: "go" });
    expect(orderNext(order({ status: "ready" })).word).toContain("₹450");
    const a = act_();
    const r = await draw(<StoreOrderPanel order={order({ status: "ready" })} products={[]} visits={[]} isAdmin open onClose={() => undefined} act={a} />);
    expect(text(r)).toContain("4821");
    await press(r, "and finish");
    expect(a.pay).toHaveBeenCalledWith(expect.objectContaining({ id: "o" }), { method: "cash" }, true);
  });
  it("asks before cancelling, and never offers it once paid", async () => {
    const a = act_();
    const r = await draw(<StoreOrderPanel order={order()} products={[]} visits={[]} isAdmin open onClose={() => undefined} act={a} />);
    await press(r, "Cancel this order"); expect(a.step).not.toHaveBeenCalled();
    await press(r, "Yes, cancel"); expect(a.step).toHaveBeenCalledWith(expect.anything(), "cancelled");
    const paid = await draw(<StoreOrderPanel order={order({ paid: true })} products={[]} visits={[]} isAdmin={false} open onClose={() => undefined} act={act_()} />);
    expect(text(paid)).not.toContain("Cancel this order"); expect(text(paid)).not.toContain("Give money back");
  });
});

describe("Sell", () => {
  it("a retry after a failure sends the same key, and a new sale gets a new one", async () => {
    const sell = vi.fn().mockRejectedValueOnce(new Error("No internet")).mockResolvedValue({ number: "S-2", totalPaise: 45000, status: "completed" });
    const r = await draw(<SellPanel open products={[spray]} isAdmin onClose={() => undefined} findCustomer={async () => null} sell={sell as never} />);
    const add = async () => { await type(r, "Find an item", "shine"); await press(r, "Shine spray"); };
    await add(); await press(r, "Take"); expect(text(r)).toContain("Look in Orders");
    await press(r, "Take"); expect(sell.mock.calls[0]![0].clientKey).toBe(sell.mock.calls[1]![0].clientKey);
    await press(r, "New sale"); await add(); await press(r, "Take");
    expect(sell.mock.calls[2]![0].clientKey).not.toBe(sell.mock.calls[0]![0].clientKey);
  });
  it("says why when the shelf cannot be read, instead of loading for ever", async () => {
    const r = await draw(<SellPanel open products={null} problem="The Store is not open yet." isAdmin onClose={() => undefined} findCustomer={async () => null} sell={vi.fn() as never} />);
    expect(text(r)).toContain("The Store is not open yet."); expect(text(r)).not.toContain("Loading"); expect(text(r)).not.toContain("Payment");
  });
});
