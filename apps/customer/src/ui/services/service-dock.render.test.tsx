import { describe, expect, it, vi } from "vitest";
vi.mock("../../lib/vehicle-service", () => ({ resolveVehiclePhotoUrl: async () => null, sharedCarUrl: async () => null }));
import type { Service } from "@autodeck/core";
import { serviceDock, type ServiceViewProps } from "./ServiceView";

const film = { id: "film", name: "Garware Premium", brand: "Garware", category: "ppf", active: true, basePrice: 11500000, priceOnRequest: false, estimatedDurationMinutes: 480, description: "", customerMenu: { home: "paint", family: "PPF", priceMode: "car_size" } } as unknown as Service;
const cart = (ids: string[], extra: object = {}) => ({ ids, has: (id: string) => ids.includes(id), can: () => true, toggle: vi.fn(() => true), remove: vi.fn(), takeSwap: vi.fn(), hush: vi.fn(), note: null, swap: null, state: { selected: [], checks: [], priced: [], invalidSelection: false, scopeIssue: null, ...extra } }) as unknown as ServiceViewProps["cart"];
const base = (change: Partial<ServiceViewProps> = {}): ServiceViewProps => ({
  service: film, menu: [film], cart: cart([]), visit: { total: 11500000, loading: false, failed: false, retry: vi.fn() }, amount: null, menuPrice: "\u20b91,15,000", price: () => null, guest: false, look: "swift-blue",
  supply: null, car: { model: "Creta", sized: true, colour: null }, reviews: null, onOpen: vi.fn(), onPath: vi.fn(), onBook: vi.fn(), onVisit: vi.fn(), onAsk: vi.fn(), onAskStudio: vi.fn(), onCall: vi.fn(), onSignIn: vi.fn(), onCar: vi.fn(), onReview: vi.fn(), ...change,
});

describe("the one button on a service page", () => {
  it("books this service alone, at the server's price", () => {
    const p = base(), d = serviceDock(p);
    expect(d.main.label).toBe("Pick a time");
    expect(d.price).toBe("\u20b91,15,000");
    expect(d.sub).toBe("For your Creta");
    d.main.onPress();
    expect(p.onBook).toHaveBeenCalledWith(["film"]);
    expect(d.other?.label).toBe("Add");
  });
  it("says Order it when we must order the product", () => {
    const p = base({ supply: "order" }), d = serviceDock(p);
    expect(d.main.label).toBe("Order it");
    d.main.onPress();
    expect(p.onBook).toHaveBeenCalledWith(["film"]);
  });
  it("waits for the server's price, and offers a retry when it fails", () => {
    expect(serviceDock(base({ visit: { total: null, loading: true, failed: false, retry: vi.fn() } })).main.disabled).toBe(true);
    const retry = vi.fn(), d = serviceDock(base({ visit: { total: null, loading: false, failed: true, retry } }));
    expect(d.price).toBeNull();
    expect(d.main.label).toBe("Try again");
    d.main.onPress();
    expect(retry).toHaveBeenCalled();
  });
  it("never guesses a car's size: it asks for the car first", () => {
    const none = base({ car: null }), unsized = base({ car: { model: "Creta", sized: false, colour: null } });
    expect(serviceDock(none).main.label).toBe("Add your car");
    expect(serviceDock(unsized).main.label).toBe("Set car size");
    serviceDock(unsized).main.onPress();
    expect(unsized.onCar).toHaveBeenCalled();
    expect(unsized.onBook).not.toHaveBeenCalled();
  });
  it("adds to a visit that already has other work, and then books the whole visit", () => {
    const other = base({ cart: cart(["glass"]) }), add = serviceDock(other);
    expect(add.main.label).toBe("Add to visit");
    add.main.onPress();
    expect(other.cart.toggle).toHaveBeenCalledWith(film);
    const both = base({ cart: cart(["film", "glass"]), visit: { total: 11850000, loading: false, failed: false, retry: vi.fn() } }), d = serviceDock(both);
    expect(d).toMatchObject({ price: "\u20b91,18,500", sub: "2 services, one visit" });
    expect(d.other?.label).toBe("Remove");
    d.main.onPress();
    expect(both.onBook).toHaveBeenCalledWith(["film", "glass"]);
  });
  it("sends a visit that clashes to its review, not to booking", () => {
    const p = base({ cart: cart(["film", "glass"], { scopeIssue: "Ask the studio" }) });
    serviceDock(p).main.onPress();
    expect(p.onReview).toHaveBeenCalled();
    expect(p.onBook).not.toHaveBeenCalled();
  });
  it("asks for a price when there is none, and never shows a made-up one", () => {
    const wrap = { ...film, id: "wrap", name: "Vinyl Wraps", brand: null, category: "ppf", priceOnRequest: true, customerMenu: { home: "modifications", family: "Wraps" } } as unknown as Service;
    const p = base({ service: wrap }), d = serviceDock(p);
    expect(d.price).toBeNull();
    expect(d.main.label).toBe("Ask for a price");
    d.main.onPress();
    expect(p.onAsk).toHaveBeenCalled();
  });
  it("a repair that needs a look first gets a day, not a time", () => {
    const pads = { ...film, id: "pads", name: "Brake Pads", brand: null, category: "garage", priceOnRequest: true, customerMenu: { home: "garage", family: "Brakes", priceMode: "inspection" } } as unknown as Service;
    const p = base({ service: pads }), d = serviceDock(p);
    expect(d).toMatchObject({ price: "Free check", sub: "You see the price before any work" });
    d.main.onPress();
    expect(p.onVisit).toHaveBeenCalledWith(["pads"]);
  });
  it("a guest sees the starting price and signs in to book", () => {
    const p = base({ guest: true }), d = serviceDock(p);
    expect(d).toMatchObject({ price: "\u20b91,15,000", main: { label: "Sign in to book" }, other: null });
    d.main.onPress();
    expect(p.onSignIn).toHaveBeenCalled();
    expect(p.onBook).not.toHaveBeenCalled();
  });
  it("a walk-in check is free and is not booked online", () => {
    const d = serviceDock(base({ service: { ...film, customerMenu: { bookingMode: "walk_in" } } as unknown as Service }));
    expect(d).toMatchObject({ price: "Free", main: { label: "Ask the studio" }, other: null });
  });
});
