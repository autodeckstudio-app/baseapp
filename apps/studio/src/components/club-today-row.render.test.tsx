import React from "react";
import { expect, it, vi } from "vitest";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
const h = vi.hoisted(() => ({ push: vi.fn(), member: [] as unknown[], reads: vi.fn() }));
vi.mock("expo-router", () => ({ useRouter: () => ({ push: h.push }) }));
vi.mock("firebase/firestore", () => ({
  collection: (_d: unknown, name: string) => name, query: (c: unknown) => c, where: () => null, doc: () => "customer",
  getDocs: async (c: string) => { h.reads(c); const rows = c === "membershipPlans" ? [{ id: "s", active: true, priceInPaise: 90000, includedWashes: 2 }] : h.member; return { docs: rows.map((r) => ({ data: () => r })) }; },
  getDoc: async () => ({ data: () => ({ phone: "+919800000123" }) }),
}));
vi.mock("../lib/firebase", () => ({ db: {} }));
vi.mock("./floor-kit", () => ({ ListRow: (p: Record<string, unknown>) => React.createElement("row", p) }));
import { ClubTodayRow } from "./ClubTodayRow";

const now = new Date().toISOString();
const job = { id: "j", tenantId: "t", customerId: "c", status: "DELIVERED", paymentStatus: "paid", sealedAt: now, statusHistory: [], serviceId: "svc-wash-regular", totalAmount: 60000, priceBreakdown: { basePrice: 60000, scopeAdjustment: 0, addOns: [], subtotal: 60000, membershipDiscount: null, tax: 0, taxRatePercent: 0, pickupFee: 0, dropFee: 0, total: 60000 } };
const draw = async (j: object) => { let t!: ReactTestRenderer; await act(async () => { t = create(<ClubTodayRow job={j as never} />); }); return t; };

it("offers the Club after a paid wash, with the customer already found", async () => {
  const t = await draw(job), row = t.root.findByType("row" as never);
  expect(row.props["sub"]).toContain("₹300 more today");
  row.props["onPress"]();
  expect(h.push).toHaveBeenCalledWith({ pathname: "/(tabs)/memberships", params: { phone: "+919800000123" } });
});

it("stays away for members and for any unpaid visit, without reading anything for the last", async () => {
  h.member = [{ status: "active" }];
  expect((await draw(job)).toJSON()).toBeNull();
  h.reads.mockClear();
  expect((await draw({ ...job, paymentStatus: "unpaid" })).toJSON()).toBeNull();
  expect(h.reads).not.toHaveBeenCalled();
});
