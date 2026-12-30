import React from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { BOOKING_RULES } from "@autodeck/core";
const h = vi.hoisted(() => ({ replace: vi.fn(), order: vi.fn(), link: vi.fn(async () => ({})), reload: vi.fn(), menu: vi.fn(async () => []), n: 0 }));
vi.mock("expo-router", () => ({ useRouter: () => ({ replace: h.replace }) }));
vi.mock("../lib/booking-service", () => ({ orderProduct: h.order, generateIdempotencyKey: () => `key-${++h.n}` }));
vi.mock("../lib/catalogue-service", () => ({ getServiceCatalogue: h.menu }));
vi.mock("../lib/payment-service", () => ({ requestAdvancePayment: h.link }));
vi.mock("./useBookingRules", () => ({ RULES_CHANGED_COPY: "Our terms changed.", rulesChanged: (e: { details?: { code?: string } }) => e.details?.code === "booking_rules_changed", useBookingRules: () => ({ rules: BOOKING_RULES, rulesVersion: 3, ready: true, reload: h.reload }) }));
import { useOrder } from "./useOrder";

let now: ReturnType<typeof useOrder>;
const changed = vi.fn();
const Probe = () => { now = useOrder(changed); return null; };
const work = { serviceId: "film", vehicleId: "v", vehicleCategory: "suv" as const, totalPaise: 11_500_000 };
const refused = (code: string) => Object.assign(new Error("no"), { details: { code } });
let t: ReactTestRenderer;
beforeEach(async () => { vi.clearAllMocks(); await act(async () => { t = create(<Probe />); }); });

it("asks for exactly half, then opens the order's own page, even when the payment link is slow", async () => {
  h.order.mockResolvedValue({ id: "b1" }); h.link.mockRejectedValueOnce(new Error("slow"));
  await act(async () => { await Promise.all([now.place(work), now.place(work)]); });
  expect(h.order).toHaveBeenCalledTimes(1);
  expect(h.order).toHaveBeenCalledWith(expect.objectContaining({ expectedTotalPaise: 11_500_000, expectedPayNowPaise: 5_750_000, rulesVersion: 3 }));
  expect(h.link).toHaveBeenCalledWith("b1", 5_750_000);
  expect(h.replace).toHaveBeenCalledWith({ pathname: "/(tabs)/bookings/[id]", params: { id: "b1", placed: "1", pay: "ready" } });
});

it("a second try for the same work is the same order; other work is a new one", async () => {
  h.order.mockRejectedValue(new Error("offline"));
  await act(async () => { await now.place(work); }); await act(async () => { await now.place(work); }); await act(async () => { await now.place({ ...work, vehicleId: "w" }); });
  const keys = h.order.mock.calls.map((c) => (c[0] as { idempotencyKey: string }).idempotencyKey);
  expect(keys[0]).toBe(keys[1]); expect(keys[2]).not.toBe(keys[0]);
  expect(now.problem).toBeTruthy();
});

it("a new price or new terms are shown before anything is paid, and a product that just came in is booked instead", async () => {
  h.order.mockRejectedValueOnce(refused("price_changed")); await act(async () => { await now.place(work); });
  expect(changed).toHaveBeenCalled(); expect(now.problem).toContain("price changed");
  h.order.mockRejectedValueOnce(refused("booking_rules_changed")); await act(async () => { await now.place(work); });
  expect(h.reload).toHaveBeenCalled();
  h.order.mockRejectedValueOnce(refused("in_stock")); await act(async () => { await now.place(work); });
  expect(h.menu).toHaveBeenCalledWith(undefined, { fresh: true });
  expect(h.replace).toHaveBeenCalledWith(expect.objectContaining({ pathname: "/(tabs)/book/[serviceId]" }));
  expect(h.link).not.toHaveBeenCalled();
  await act(async () => t.unmount());
});
