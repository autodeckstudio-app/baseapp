// The Office's next step on a real JobControls: one press hands the car over with its warranty card in view, and an
// armed confirm never survives a move of the stage, the account or the route.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { create, act } from "react-test-renderer";
import { createElement } from "react";
import type { Protection, ServiceJob, WarrantyCardView, WarrantyFace } from "@autodeck/core";

const advanceCallable = vi.fn(), handOver = vi.fn();
vi.mock("firebase/firestore", () => ({ collection: () => ({}), query: () => ({}), where: () => ({}), doc: () => ({}), getDocs: async () => ({ docs: [] }), getDoc: async () => ({ exists: () => false, data: () => undefined }) }));
vi.mock("firebase/functions", () => ({ httpsCallable: (_f: unknown, name: string) => (payload: unknown) => advanceCallable(payload, name) }));
vi.mock("../lib/firebase", () => ({ db: {}, functions: {} }));
vi.mock("../lib/visit-service", () => ({ handOverVisit: (id: string) => handOver(id), getVisit: async () => ({ status: "ungrouped" }), getVisitBayOptions: async () => ({}), getVisitJoinOptions: async () => ({ options: [] }) }));

type AuthValue = { user: { uid: string } | null; claims: { role: string; tenantId: string; studioId: string | null } | null; loading: boolean };
const owner: AuthValue = { user: { uid: "u1" }, claims: { role: "admin", tenantId: "t", studioId: "s1" }, loading: false };
let authValue = owner;
vi.mock("../lib/auth-context", () => ({ useAdminAuth: () => authValue }));

import { JobControls } from "./JobControls";

const job = (o: Partial<ServiceJob> = {}): ServiceJob => ({ updatedAt: "fixture-v1", id: "jA", vehicleId: "vA", tenantId: "t", studioId: "s1", status: "READY_FOR_DELIVERY", paymentStatus: "paid", serviceId: "sv1", ...o }) as ServiceJob;
const face: WarrantyFace = { lineId: "booked-0", serviceId: "sv1", kind: "ceramic", type: "Ceramic coating", product: "Koch Chemie Cb0.01", brand: "Koch Chemie", area: "full_body", roll: null, term: null, label: null, asks: true };
const view: WarrantyCardView = { key: "booked-0", lineId: "booked-0", type: "Ceramic coating", product: "Koch Chemie Cb0.01", detail: "Full car", covered: "", dates: "Starts at handover", asks: true, warranty: null };
const old = { id: "p1", kind: "ppf", provider: "NAR M190", coverage: "full_front", revision: 2 } as Protection;
const warranty = (o: object = {}) => ({ views: [view], faces: [face], older: [old], refresh: vi.fn(), ...o });

/* eslint-disable @typescript-eslint/no-explicit-any */
const words = (n: any): string => (n === null || n === undefined || typeof n === "boolean" ? "" : typeof n === "string" ? n : Array.isArray(n) ? n.map(words).join(" ") : words(n.children));
const textOf = (el: any): string => words(el.toJSON()).replace(/\s+/g, " ").trim();
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
const show = (props: object = {}) => { let el: any; act(() => { el = create(createElement(JobControls, { job: job(), warranty: warranty(), car: "Hyundai Creta", ...props } as never)); }); return el; };
const press = async (el: any, label: string) => {
  const hit = el.root.findAll((n: any) => n.type === "button" && n.props.disabled !== true && words(n.children.map((c: any) => (typeof c === "string" ? c : words(c.props.children)))).trim() === label);
  if (!hit.length) throw new Error(`no button ${label}; saw ${textOf(el)}`);
  act(() => { hit[0].props.onClick(); });
  await flush();
};
beforeEach(() => { advanceCallable.mockReset().mockResolvedValue({ data: {} }); handOver.mockReset().mockResolvedValue(undefined); authValue = owner; });

describe("handing the car over", () => {
  it("shows the card filled from the job, asks nothing about the work, and sends one bound command", async () => {
    const el = show();
    expect(textOf(el)).toContain("Koch Chemie Cb0.01");
    expect(el.root.findAllByType("select")).toHaveLength(0);
    await press(el, "Hand over car");
    await press(el, "Yes, hand it over");
    expect(advanceCallable).toHaveBeenCalledTimes(1);
    expect(advanceCallable.mock.calls[0]![0]).toMatchObject({ jobId: "jA", expectedStatus: "READY_FOR_DELIVERY", expectedUpdatedAt: "fixture-v1" });
    expect(advanceCallable.mock.calls[0]![0]).not.toHaveProperty("protectionWork");
    expect(advanceCallable.mock.calls[0]![0]).not.toHaveProperty("takenOff");
  });
  it("a free Club wash is closed with the plan in the same tap, then the car goes", async () => {
    advanceCallable.mockResolvedValueOnce({ data: { updatedAt: "after-club" } });
    const el = show({ job: job({ paymentStatus: "unpaid", totalAmount: 0, membershipWashUsed: true }) });
    await press(el, "Hand over car");
    await press(el, "Yes, hand it over");
    expect(advanceCallable.mock.calls.map((c) => c[1])).toEqual(["settleMembershipCoveredJob", "advanceJobStatus"]);
    expect(advanceCallable.mock.calls[1]![0]).toMatchObject({ jobId: "jA", expectedUpdatedAt: "after-club" });
  });
  it("one tap says how long the product is covered", async () => {
    const cards = warranty(), el = show({ warranty: cards });
    await press(el, "3 yr");
    expect(advanceCallable).toHaveBeenCalledWith({ jobId: "jA", lineId: "booked-0", value: 3, unit: "years" }, "setWarrantyTerm");
    expect(cards.refresh).toHaveBeenCalled();
  });
  it("older film goes only when it is ticked", async () => {
    const el = show();
    await press(el, "Hand over car");
    expect(textOf(el)).toContain("Old NAR M190, full front was taken off");
    act(() => { el.root.findByProps({ type: "checkbox" }).props.onChange({ target: { checked: true } }); });
    await press(el, "Yes, hand it over");
    expect(advanceCallable.mock.calls[0]![0]).toMatchObject({ takenOff: [{ targetProtectionId: "p1", expectedRevision: 2 }] });
  });
  it("a joined visit goes home as one, and a refusal stays on the screen", async () => {
    handOver.mockRejectedValueOnce(new Error("Settle every service before handover."));
    const el = show({ job: job({ visitId: "v1" }) });
    await press(el, "Hand over car");
    await press(el, "Yes, hand it over");
    expect(handOver).toHaveBeenCalledWith("jA");
    expect(advanceCallable).not.toHaveBeenCalled();
    expect(textOf(el)).toContain("Settle every service before handover.");
  });
  it.each<[string, () => object]>([
    ["the stage", () => ({ job: job({ status: "QUALITY_CHECK" }) })],
    ["another car", () => ({ job: job({ id: "jB" }) })],
    ["the car went home", () => ({ job: job({ status: "DELIVERED" }) })],
    ["the account", () => { authValue = { ...owner, claims: { ...owner.claims!, studioId: null } }; return {}; }],
    ["a sign-in check", () => { authValue = { ...owner, loading: true }; return {}; }],
  ])("an armed confirm never survives a change: %s", async (_name, move) => {
    const el = show();
    await press(el, "Hand over car");
    expect(textOf(el)).toContain("Yes, hand it over");
    const props = { job: job(), warranty: warranty(), car: "Hyundai Creta" };
    act(() => { el.update(createElement(JobControls, { ...props, ...move() } as never)); });
    expect(textOf(el)).not.toContain("Yes, hand it over");
    authValue = owner;
    act(() => { el.update(createElement(JobControls, props as never)); });
    expect(textOf(el)).not.toContain("Yes, hand it over");
  });
});
it('one explicit stage action sends one snapshot-bound command, never an unbound two-step loop',async()=>{let el:any;advanceCallable.mockClear();await act(async()=>{el=create(createElement(JobControls,{job:job({status:'IN_PROGRESS',updatedAt:'stage-v2'})}))});const b=el.root.findAllByType('button').find((n:any)=>n.children.join('')==='Work done, check it');expect(b).toBeTruthy();await act(async()=>b.props.onClick());expect(advanceCallable).toHaveBeenCalledTimes(1);expect(advanceCallable).toHaveBeenCalledWith(expect.objectContaining({jobId:'jA',expectedStatus:'IN_PROGRESS',expectedUpdatedAt:'stage-v2',operationId:'IN_PROGRESS:stage-v2:forward'}),'advanceJobStatus');await act(async()=>el.unmount())});
