import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { beforeEach, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ calls: [] as [string, any][], refunds: [] as any[], back: {} as any }));
vi.mock("../lib/firebase", () => ({ functions: {}, db: {} }));
vi.mock("firebase/functions", () => ({ httpsCallable: (_: unknown, name: string) => async (d: any) => { h.calls.push([name, d]); return { data: h.back }; } }));
vi.mock("../lib/bookings-service", () => ({ approveServiceRefund: async (...a: any[]) => { h.refunds.push(a); } }));
const auth = { user: { uid: "a" }, claims: { tenantId: "t", role: "admin" }, loading: false };
vi.mock("../lib/auth-context", () => ({ useAdminAuth: () => auth }));
import { ChangeTotal } from "./ChangeTotal";
import { JobCancelControl } from "./JobCancelControl";

const job = (o: any = {}) => ({ id: "j", tenantId: "t", bookingId: "b", status: "IN_PROGRESS", totalAmount: 2_000_000, paymentStatus: "paid", combinedPayment: {}, priceBreakdown: { taxRatePercent: 0 }, ...o }) as any;
const text = (r: ReactTestRenderer) => JSON.stringify(r.toJSON());
const show = async (el: any) => { let r!: ReactTestRenderer; await act(async () => { r = create(el); }); return r; };
const tap = async (r: ReactTestRenderer, label: string) => { await act(async () => { r.root.findAll((n) => n.type === "button" && [n, ...n.findAll((x) => typeof x.type === "string")].some((x) => x.children.join("") === label))[0]!.props.onClick(); }); };
const type = async (r: ReactTestRenderer, value: string, i = 0) => { await act(async () => { r.root.findAllByType("input")[i]!.props.onChange({ target: { value } }); }); };
beforeEach(() => { h.calls = []; h.refunds = []; h.back = {}; });

it("a lower total says what goes back on the button, and one tap does both", async () => {
  h.back = { approvalId: "x", asked: false, refundPaise: 50_000, removalId: "off_1" };
  const r = await show(<ChangeTotal job={job()} />);
  await tap(r, "Change"); await type(r, "19500"); await tap(r, "Give back ₹500");
  expect(h.calls).toEqual([["createApproval", { jobId: "j", lessPaise: 50_000 }]]);
  expect(h.refunds).toEqual([["b", "off_1"]]);
  expect(text(r)).toContain("₹500 goes back to them");
});

it("a higher total needs the customer's yes, or their yes in person", async () => {
  h.back = { approvalId: "x", asked: true };
  const r = await show(<ChangeTotal job={job({ paymentStatus: "partial" })} />);
  await tap(r, "Change"); await type(r, "21000"); await type(r, "Paint correction", 1); await tap(r, "They said yes already");
  expect(h.calls).toEqual([["createApproval", { jobId: "j", reason: "Paint correction", lines: [{ kind: "labour", label: "Paint correction", amountPaise: 100_000 }] }], ["respondToApproval", { approvalId: "x", decision: "approved", forCustomer: true }]]);
});

it("a car that was only billed gets the better price the same way, and a yes in person raises it at once", async () => {
  h.back = { approvalId: "x", asked: false, refundPaise: 0 };
  const billed = { combinedPayment: undefined, paymentStatus: "unpaid", status: "READY_FOR_DELIVERY", priceBreakdown: { taxRatePercent: 0, basePrice: 1_900_000, scopeAdjustment: 100_000 } };
  const r = await show(<ChangeTotal job={job(billed)} />);
  await tap(r, "Change"); await type(r, "15000"); await tap(r, "Lower by ₹5,000");
  expect(h.calls).toEqual([["createApproval", { jobId: "j", lessPaise: 500_000 }]]);
  expect(text(r)).toContain("They have less to pay");
  h.calls = [];
  await tap(r, "Change"); await type(r, "21000"); await type(r, "Extra coat", 1); await tap(r, "They said yes already");
  expect(h.calls).toEqual([["setJobPrices", { jobId: "j", mainPaise: 2_100_000, reason: "Extra coat" }]]);
});

it("a car that went home unpaid can only get a lower total, and a settled one shows nothing", async () => {
  const r = await show(<ChangeTotal job={job({ combinedPayment: undefined, paymentStatus: "unpaid", status: "DELIVERED" })} />);
  await tap(r, "Change"); await type(r, "21000");
  expect(text(r)).toContain("can only go down");
  expect(text(r)).not.toContain("They said yes already");
  await type(r, "15000"); expect(text(r)).toContain("Lower by ₹5,000");
  for (const o of [{ status: "CANCELLED" }, { status: "DELIVERED" }, { combinedPayment: undefined }, { visitId: "v" }, { totalAmount: 0 }]) expect((await show(<ChangeTotal job={job(o)} />)).toJSON()).toBeNull();
});

it("stopping the work shows what goes back, what is left, and never more than the price", async () => {
  h.back = { refundPaise: 1_500_000, bayHeld: true };
  const r = await show(<JobCancelControl job={job()} />);
  await tap(r, "Stop");
  expect(text(r)).toContain("Stop and give back ₹20,000");
  await type(r, "5000"); await tap(r, "Stop and give back ₹15,000");
  expect(h.calls).toEqual([["cancelStartedJob", { jobId: "j", reason: "Work stopped early", payPaise: 500_000 }]]);
  const p = await show(<JobCancelControl job={job({ paymentStatus: "partial", combinedSettlement: { balanceDuePaise: 1_600_000 } })} />);
  await tap(p, "Stop"); await type(p, "12000");
  expect(text(p)).toContain("Stop, ₹8,000 left to pay");
  await type(p, "20000");
  expect(p.root.findAllByType("button")[0]!.props.disabled).toBe(true);
  expect((await show(<JobCancelControl job={job({ status: "VEHICLE_RECEIVED" })} />)).toJSON()).toBeNull();
});
