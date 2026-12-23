import { describe, it, expect, vi } from "vitest";
vi.mock("@react-native-async-storage/async-storage", () => ({ default: { getItem: vi.fn(async () => null), setItem: vi.fn(async () => undefined) } }));
import { addToBag, setBagQuantity, bagRows, bagTotals, buyAgainLines, newClientKey, noteViewed } from "./store-bag";

const scent = { id: "scent", name: "Studio scent", department: "Scent" as const, blurb: "", pricePaise: 89900, fittedAtStudio: false, facts: [], limitedCount: null, variants: [{ id: "clip", label: "Vent clip", soldOut: false }, { id: "refill", label: "Refill", soldOut: true }] };
const lights = { ...scent, id: "lights", name: "Light kit", department: "Mods" as const, pricePaise: 650000, fittedAtStudio: true, variants: [{ id: "warm", label: "Warm white", soldOut: false }] };

describe("store bag", () => {
  it("adds, merges, caps and removes lines", () => {
    let b = addToBag([], { productId: "scent", variantId: "clip", quantity: 1 });
    b = addToBag(b, { productId: "scent", variantId: "clip", quantity: 2 });
    expect(b).toEqual([{ productId: "scent", variantId: "clip", quantity: 3 }]);
    b = setBagQuantity(b, "scent", "clip", 50);
    expect(b[0]!.quantity).toBe(10);
    expect(setBagQuantity(b, "scent", "clip", 0)).toEqual([]);
  });

  it("prices from the latest catalogue, flags sold-out or missing items, and adds delivery only when chosen", () => {
    const bag = [{ productId: "scent", variantId: "clip", quantity: 2 }, { productId: "lights", variantId: "warm", quantity: 1 }, { productId: "scent", variantId: "refill", quantity: 1 }, { productId: "gone", variantId: "x", quantity: 1 }];
    const rows = bagRows(bag, [scent, lights]);
    expect(rows.map((r) => r.soldOut)).toEqual([false, false, true, true]);
    expect(bagTotals(rows.slice(0, 2), "collect", 9900)).toMatchObject({ count: 3, itemsPaise: 829800, deliveryPaise: 0, totalPaise: 829800, needsFitting: true });
    expect(bagTotals(rows.slice(0, 1), "deliver", 9900)).toMatchObject({ deliveryPaise: 9900, totalPaise: 189700, needsFitting: false });
  });

  it("makes a retry key the server accepts", () => {
    expect(newClientKey()).toMatch(/^[A-Za-z0-9_-]{16,64}$/);
  });

  it("buys again only what is still sold and not fitted, and remembers each viewed item once", () => {
    const old = [{ productId: "scent", variantId: "clip", quantity: 2, name: "x" }, { productId: "scent", variantId: "refill", quantity: 1 }, { productId: "lights", variantId: "warm", quantity: 1 }, { productId: "gone", variantId: "x", quantity: 1 }];
    expect(buyAgainLines(old, [scent, lights])).toEqual([{ productId: "scent", variantId: "clip", quantity: 2 }]);
    expect(noteViewed(["a", "b", "c"], "b")).toEqual(["b", "a", "c"]);
  });
});
