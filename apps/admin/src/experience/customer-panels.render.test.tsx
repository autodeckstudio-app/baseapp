import React from "react";
import { expect, it, vi } from "vitest";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import type { Booking, Membership } from "@autodeck/core";
import { carToSave, ClubPanel, GiftPanel, MovePanel } from "./customer-panels";

vi.mock("../lib/firebase", () => ({ db: {}, functions: {} }));
vi.mock("next/link", () => ({ default: ({ children, ...props }: { children?: unknown }) => React.createElement("a", props, children as never) }));
vi.mock("./SidePanel", () => ({ SidePanel: ({ title, foot, children }: { title: string; foot?: unknown; children: unknown }) => React.createElement("section", null, title, children as never, foot as never) }));

const text = (r: ReactTestRenderer) => JSON.stringify(r.toJSON());
const button = (r: ReactTestRenderer, words: string) => r.root.findAll((n) => n.type === "button" && n.findAll((x) => x.children.includes(words)).length > 0)[0]!;
const press = (r: ReactTestRenderer, words: string) => act(async () => { button(r, words).props.onClick(); });
const show = async (el: React.ReactElement) => { let r!: ReactTestRenderer; await act(async () => { r = create(el); }); return r; };
const shut = { open: true, onClose: () => undefined };

it("a new car needs every detail; a saved car sends only what is written", () => {
  const empty = { reg: "", year: "", make: "", model: "", color: "", category: "" };
  expect(carToSave(empty, true)).toHaveProperty("error");
  expect(carToSave({ ...empty, color: " Red " }, false)).toEqual({ color: "Red" });
  expect(carToSave({ ...empty, year: "21" }, false)).toHaveProperty("error");
  expect(carToSave({ ...empty, reg: "gj 01-ab 1234", year: "2021", make: "Kia", model: "Seltos", color: "Blue" }, true)).toMatchObject({ registrationNumber: "GJ01AB1234", year: 2021, make: "Kia" });
});

const plans = [{ id: "a", name: "Silver", priceInPaise: 100000, includedWashes: 4 }, { id: "b", name: "Gold", priceInPaise: 250000, includedWashes: 6 }] as never;
it("a wash paid today is taken off the plan", async () => {
  const now = new Date().toISOString();
  const wash = { id: "j", status: "DELIVERED", paymentStatus: "paid", sealedAt: now, statusHistory: [], serviceId: "svc-wash-regular", totalAmount: 60000, priceBreakdown: { basePrice: 60000, scopeAdjustment: 0, addOns: [], subtotal: 60000, membershipDiscount: null, tax: 0, taxRatePercent: 0, pickupFee: 0, dropFee: 0, total: 60000 } } as never;
  const r = await show(<ClubPanel {...shut} plans={plans} active={undefined} now={undefined} visits={[wash]} onSell={async () => undefined} />);
  expect(text(r)).toContain("Today's wash counts"); expect(text(r)).toContain("₹400 taken");
});
it("moving up a plan costs the difference, or the full price once a wash is used", async () => {
  for (const [washesUsed, due, words] of [[0, "₹1,500", "They pay the difference"], [1, "₹2,500", "They pay the full price"]] as const) {
    const sell = vi.fn(async () => undefined);
    const r = await show(<ClubPanel {...shut} plans={plans} active={{ planId: "a", washesUsed, pickupsUsed: 0 } as unknown as Membership} now={(plans as { id: string }[])[0] as never} visits={[]} onSell={sell} />);
    await press(r, "Gold");
    expect(text(r)).toContain(words);
    await press(r, `${due} taken`);
    expect(sell).toHaveBeenCalledWith("b", "cash", "");
  }
});

it("a sold gift shows its code and cannot be sold twice from the same panel", async () => {
  const r = await show(<GiftPanel {...shut} onSell={async () => ({ code: "GIFT-1234", amountPaise: 60000 })} />);
  await press(r, "Money taken");
  expect(text(r)).toContain("GIFT-1234");
  expect(button(r, "Money taken")).toBeUndefined();
});

it("a visit moves only to a time that was offered and chosen", async () => {
  const slot = { date: "2026-12-27", startAt: "2026-12-27T04:30:00.000Z" }, move = vi.fn(async () => undefined);
  const booking = { id: "bk", scheduledAt: "2026-12-26T04:30:00.000Z" } as unknown as Booking;
  const r = await show(<MovePanel {...shut} booking={booking} what="Kia Seltos" onLoadSlots={async () => [slot] as never} onReschedule={move} />);
  expect(button(r, "Choose a time").props.disabled).toBe(true);
  await act(async () => { r.root.findAll((n) => n.type === "button" && n.props.className === "of-chip" && n.props["aria-pressed"] === false).at(-1)!.props.onClick(); });
  await act(async () => { r.root.findByProps({ className: "of-go" }).props.onClick(); });
  expect(move).toHaveBeenCalledWith(booking, slot);
});
