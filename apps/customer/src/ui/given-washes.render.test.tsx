import React from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
const h = vi.hoisted(() => ({ push: vi.fn(), navigate: vi.fn(), code: vi.fn(async () => ({ code: "GW-AAAA-BBBB" })), pending: vi.fn(), members: [] as unknown[], plans: vi.fn(async () => [{ id: "starter", name: "Starter", active: true, priceInPaise: 90000, includedWashes: 2 }]) }));
vi.mock("expo-router", () => ({ useRouter: () => ({ push: h.push, navigate: h.navigate }) }));
vi.mock("./floor", () => ({ Section: ({ children }: any) => <>{children}</>, Panel: ({ children }: any) => <>{children}</>, PanelRow: (p: any) => <button {...p} /> }));
vi.mock("./kit", () => ({ T: ({ children }: any) => <span>{children}</span>, rupees: (n: number) => `Rs ${n / 100}` }));
vi.mock("../lib/gift", () => ({ setPendingGiftCode: h.pending }));
vi.mock("../lib/gift-service", () => ({ fetchGiftCode: h.code }));
vi.mock("../lib/membership-service", () => ({ getMembershipPlans: h.plans }));
vi.mock("../lib/home-service", () => ({ listenToMyMemberships: (_t: string, _c: string, cb: (r: unknown[]) => void) => { cb(h.members); return () => undefined; } }));
import { GivenWashes } from "./GivenWashes";
import { ClubToday } from "./ClubToday";

const gift = (over: object) => ({ id: "g", serviceId: "svc-wash-regular", serviceName: "Regular Wash", state: "unused", tail: "BBBB", amountPaise: 0, expiresAt: "2027-03-01T06:00:00Z", purchasedAt: null, redeemedAt: null, refundRequested: false, refundable: false, ...over }) as never;
const draw = async (el: React.ReactElement) => { let t!: ReactTestRenderer; await act(async () => { t = create(el); }); return t; };
beforeEach(() => { vi.clearAllMocks(); h.members = []; });

it("books a care wash for its own car, from the day the coat has settled", async () => {
  const t = await draw(<GivenWashes gifts={[gift({ earned: { why: "care", fromDay: "2027-01-02", vehicleId: "v1", weekdaysOnly: false } }), gift({ id: "bought" }), gift({ id: "used", state: "redeemed", earned: { why: "friend" } })]} />);
  expect(t.root.findAllByType("button")).toHaveLength(1);
  await act(async () => t.root.findByType("button").props.onPress());
  expect(h.pending).toHaveBeenCalledWith("GW-AAAA-BBBB", "svc-wash-regular");
  expect(h.push).toHaveBeenCalledWith(expect.objectContaining({ params: { serviceId: "svc-wash-regular", vehicleId: "v1", day: "2027-01-02" } }));
});

it("a friend's wash says when it can be used, and one missed before goes through a message", async () => {
  const t = await draw(<GivenWashes gifts={[gift({ byMessage: true, earned: { why: "friend", fromDay: null, vehicleId: null, weekdaysOnly: true } })]} />);
  expect(t.root.findByType("button").props.sub).toContain("Monday to Friday");
  await act(async () => t.root.findByType("button").props.onPress());
  expect(h.navigate).toHaveBeenCalledWith("/(tabs)/messages");
  expect(h.code).not.toHaveBeenCalled();
});

const now = new Date().toISOString();
const wash = { id: "j", status: "DELIVERED", paymentStatus: "paid", sealedAt: now, statusHistory: [], serviceId: "svc-wash-regular", totalAmount: 60000, priceBreakdown: { basePrice: 60000, scopeAdjustment: 0, addOns: [], subtotal: 60000, membershipDiscount: null, tax: 0, taxRatePercent: 0, pickupFee: 0, dropFee: 0, total: 60000 } } as never;

it("offers the Club after a paid wash today, and says nothing to members or on other days", async () => {
  const t = await draw(<ClubToday tenantId="t" customerId="c" jobs={[wash]} />);
  expect(t.root.findByType("button").props.title).toBe("Join the Club for Rs 300 more");
  expect(t.root.findByType("button").props.sub).toBe("Only today. Your wash counts, and one more wash waits for you.");
  h.members = [{ status: "active" }];
  expect((await draw(<ClubToday tenantId="t" customerId="c" jobs={[wash]} />)).toJSON()).toBeNull();
  h.members = []; h.plans.mockClear();
  expect((await draw(<ClubToday tenantId="t" customerId="c" jobs={[{ ...(wash as object), sealedAt: "2026-01-01T06:00:00Z" } as never]} />)).toJSON()).toBeNull();
  expect(h.plans).not.toHaveBeenCalled();
});
