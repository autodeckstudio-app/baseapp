import type React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { expect, it, vi } from "vitest";
vi.mock("next/link", () => ({ default: "a" }));
vi.mock("./SidePanel", () => ({ SidePanel: ({ title, sub, foot, open, children }: Record<string, never>) => (open ? <section><h2>{title}</h2><p>{sub}</p>{children}{foot}</section> : null) }));
import type { Records, RemovalPlan } from "../lib/customer-records";
import { customersCsv, pickOf, recordsShown } from "../lib/customer-records";
import { RecordsView } from "./RecordsView";

const text = (r: ReactTestRenderer) => JSON.stringify(r.toJSON());
const draw = async (el: React.ReactElement) => { let r: ReactTestRenderer | undefined; await act(async () => { r = create(el); }); return r as ReactTestRenderer; };
const says = (n: { children: unknown[] }): string => n.children.map((c) => (typeof c === "string" ? c : says(c as never))).join(" ");
const tap = (r: ReactTestRenderer, words: string) => act(async () => { r.root.findAll((n) => n.type === "button" && says(n as never).includes(words))[0]?.props.onClick(); });

const visit = (id: string, kind: "booking" | "walkin" = "booking") => ({ id, kind, what: "Wash", car: "Kia Seltos", date: "2026-12-18", status: "DELIVERED", paidPaise: 50000, onlinePaise: 0, bills: 1 });
const who = (id: string, over = {}) => ({ id, name: id, phone: "+919800000000", email: "", onApp: false, deleted: false, appSince: null, addedAt: "2026-12-01T00:00:00Z", team: false, cars: ["Kia Seltos, GJ01AA0001"], visits: [], paidPaise: 0, onlinePaise: 0, bills: 0, ...over });
const data: Records = { customers: [who("Test", { visits: [visit("b1")], paidPaise: 50000 }), who("Asha", { onApp: true, visits: [visit("b2"), visit("w3", "walkin")] }), who("Owner", { onApp: true, team: true })], removals: [{ id: "r1", at: "2026-12-24T05:00:00Z", names: ["Old test"], records: 4, state: "removed" }] };
const plan: RemovalPlan = { key: "k", records: 5, counts: [{ what: "Bookings", n: 1 }], onlinePaise: 50000, counterPaise: 0, returnedPaise: 0, stops: [], removalId: null };
const props = (over = {}) => ({ data, today: "2026-12-25", onBack: vi.fn(), onCheck: vi.fn(async () => plan), onRemove: vi.fn(async () => undefined), onSeparate: vi.fn(async () => undefined), onBringBack: vi.fn(async () => undefined), ...over });

it("a person takes their visits along; one visit can go alone", () => {
  expect(pickOf(data.customers, new Set(["Test", "b1", "b2", "w3"]))).toEqual({ customerIds: ["Test"], bookingIds: ["b2"], walkinIds: ["w3"] });
  expect(recordsShown(data.customers, "app", "").map((c) => c.id)).toEqual(["Asha", "Owner"]);
  expect(recordsShown(data.customers, "all", "gj01 aa")).toHaveLength(3);
  expect(customersCsv(data.customers)).toContain("Test,Walk-in,919800000000");
});

it("shows what goes before it goes, and never offers a team member", async () => {
  const p = props(), r = await draw(<RecordsView {...p} />);
  const box = (name: string) => r.root.findAll((n) => n.type === "input" && n.props["aria-label"] === `Choose ${name}`)[0]!;
  const choose = (name: string) => act(async () => { box(name).props["onChange"]({ target: { checked: true } }); });
  expect(box("Owner").props["disabled"]).toBe(true);
  await choose("Test");
  await tap(r, "Check what goes");
  expect(p.onCheck).toHaveBeenCalledWith({ customerIds: ["Test"], bookingIds: [], walkinIds: [] });
  expect(p.onRemove).not.toHaveBeenCalled();
  expect(text(r)).toContain("Razorpay keeps its own record");
  await tap(r, "Remove 5 records");
  expect(p.onRemove).toHaveBeenCalledWith({ customerIds: ["Test"], bookingIds: [], walkinIds: [] }, "k");
  expect(text(r)).toContain("Removed 1 customer");
  await tap(r, "Bring back"); expect(p.onBringBack).toHaveBeenCalledWith("r1");
});

it("offers no button when something stops it", async () => {
  const p = props({ onCheck: vi.fn(async () => ({ ...plan, stops: ["A refund is still on its way."] })) }), r = await draw(<RecordsView {...p} />);
  await act(async () => { r.root.findAll((n) => n.type === "input" && n.props["aria-label"] === "Choose Asha")[0]!.props["onChange"]({ target: { checked: true } }); });
  await tap(r, "Check what goes");
  expect(text(r)).toContain("A refund is still on its way."); expect(text(r)).not.toContain("Remove 5 records");
});

it("two joined records can be taken apart again", async () => {
  const p = props({ data: { ...data, joins: [{ id: "j1", at: "2026-12-28T10:00:00Z", names: ["Asha", "Asha P"] }] } }), r = await draw(<RecordsView {...p} />);
  expect(text(r)).toContain("Asha and Asha P");
  await tap(r, "Take apart");
  expect(p.onSeparate).toHaveBeenCalledWith("j1"); expect(text(r)).toContain("two customers again");
});
