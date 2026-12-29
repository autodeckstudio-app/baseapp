import type React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toCollect, type Expense, type Payment, type ServiceJob } from "@autodeck/core";
const h = vi.hoisted(() => ({ day: vi.fn(), close: vi.fn() }));
vi.mock("next/link", () => ({ default: ({ children, ...p }: { children: unknown }) => <a {...(p as object)}>{children as never}</a> }));
vi.mock("./SidePanel", () => ({ SidePanel: ({ title, sub, foot, open, children }: Record<string, never>) => (open ? <section><h2>{title}</h2><p>{sub}</p>{children}{foot}</section> : null) }));
vi.mock("../lib/office-service", () => ({ getDailyClose: h.day, performDailyClose: h.close }));
import { expensePatch, moneyRows, takenOn, type MoneyInput, heldForOrders } from "../lib/office-money";
vi.mock("../lib/staff-service", () => ({ getFloorPeople: async () => [{ id: "e1", name: "Asha", team: "studio", me: false, here: true }] }));
import { DuePanel, MoneyView, PaymentPanel, type PaymentActions } from "./MoneyView";
import { SpendPanel } from "./SpendPanel";
import { CloseDayPanel } from "./CloseDayPanel";

const text = (r: ReactTestRenderer) => JSON.stringify(r.toJSON());
const draw = async (el: React.ReactElement) => { let r: ReactTestRenderer | undefined; await act(async () => { r = create(el); }); return r as ReactTestRenderer; };
const says = (n: { children: unknown[] }): string => n.children.map((c) => (typeof c === "string" ? c : says(c as never))).join(" ");
const tap = (r: ReactTestRenderer, words: string) => act(async () => { r.root.findAll((n) => n.type === "button" && says(n as never).includes(words))[0]?.props.onClick(); });
const field = (r: ReactTestRenderer, label: string) => r.root.findAll((n) => typeof n.type === "string" && n.props["aria-label"] === label)[0];
const type = (r: ReactTestRenderer, label: string, value: string) => act(async () => { field(r, label)?.props.onChange({ target: { value } }); });
const send = (r: ReactTestRenderer) => act(async () => { r.root.findAllByType("form")[0]?.props.onSubmit({ preventDefault() {} }); });

const today = "2026-12-24";
const pay = (id: string, more: Partial<Payment> = {}) => ({ id, customerId: "c", jobId: "j", amount: 60000, status: "completed", method: "upi_manual", createdAt: "2026-12-24T05:10:00Z", ...more }) as Payment;
const spend = (id: string, more: Partial<Expense> = {}) => ({ id, amount: 120000, category: "SUPPLIES", paidVia: "CASH", vendor: "Koch", date: today, notes: null, createdAt: "2026-12-24T04:00:00Z", ...more }) as Expense;
const gone = { id: "j1", customerId: "c", vehicleId: "v", status: "DELIVERED", paymentStatus: "unpaid", totalAmount: 80000, sealedAt: "2026-12-21T10:00:00Z", statusHistory: [], lines: [{ serviceId: "s", name: "Paint film" }] } as unknown as ServiceJob;
const input = (more: Partial<MoneyInput> = {}): MoneyInput => ({ payments: [], expenses: [], due: [], today, now: Date.parse("2026-12-24T10:30:00Z"), names: { c: "Ravi Shah" }, bills: { b: { no: "AD-7", car: "Honda City" } }, cars: {}, ...more });

describe("the money list", () => {
  const i = input({
    payments: [pay("a", { invoiceId: "b" }), pay("old", { createdAt: "2026-12-02T05:00:00Z" }), pay("ask", { status: "pending", createdAt: "2026-12-20T05:00:00Z" }), pay("link", { status: "pending", method: "razorpay_payment_link", createdAt: "2026-12-20T05:00:00Z" }), pay("back", { status: "refunded", refundAmount: 50000, refundedAt: "2026-12-24T06:00:00Z", createdAt: "2026-12-10T05:00:00Z" }), pay("out", { externalReturnRecordId: "x", createdAt: "2026-12-10T05:00:00Z" })],
    expenses: [spend("e"), spend("e2", { date: "2026-12-03" })], due: toCollect([gone]).entries,
  });
  const ids = (f: Parameters<typeof moneyRows>[1], q = "") => moneyRows(i, f, q).map((r) => r.open.id);
  it("All is today, and also what is still owed or waiting, however old", () => {
    expect(ids("all")).toEqual(["ask", "j1", "a", "back", "e"]);
  });
  it("each filter holds only its own lines, and a search reaches older payments and bill numbers", () => {
    expect(ids("collect")).toEqual(["j1"]);
    expect(ids("check")).toEqual(["ask", "link"]);
    expect(ids("out")).toEqual(["e", "e2"]);
    expect(ids("refunds")).toEqual(["back", "out"]);
    expect(ids("all", "ad-7")).toEqual(["a"]);
    expect(ids("all", "ravi")).toContain("old");
  });
  it("To check holds only what the owner can finish: not a payment just started, nor a failed one that was paid since or is days old", () => {
    const now = input().now, at = (hours: number) => new Date(now - hours * 3600_000).toISOString();
    const open = (id: string, hours: number, more: Partial<Payment> = {}) => pay(id, { status: "pending", method: "razorpay_payment_link", createdAt: at(hours), jobId: id, ...more });
    const rows = moneyRows(input({ payments: [open("new", 2), open("left", 25), open("failed", 5, { status: "failed" }), open("failed-old", 60, { status: "failed" }), open("retried", 5, { status: "failed", jobId: "same" }), pay("ok", { createdAt: at(4), jobId: "same" })] }), "check");
    expect(rows.map((r) => r.open.id)).toEqual(["left", "failed"]);
    expect(rows[0]?.sub).toContain("Never finished");
  });
  it("says how much, how and who in plain words", () => {
    const [ask, due, paid, back, out] = moneyRows(i, "all");
    expect(ask?.end).toBe("Confirm"); expect(due).toMatchObject({ end: "₹800 due", tone: "late", sub: "Paint film. Waiting 3 days" });
    expect(paid).toMatchObject({ title: "Honda City, Ravi Shah", end: "₹600" }); expect(back?.end).toBe("- ₹500"); expect(out).toMatchObject({ title: "Koch", end: "- ₹1,200" });
    expect(takenOn(i.payments, today)).toBe(60000);
  });
  it("never says all is paid or nothing came in when the records did not load", async () => {
    const r = await draw(<MoneyView rows={null} error filter="all" onFilter={() => undefined} search="" onSearch={() => undefined} taken={0} due={null} spent={0} onOpen={() => undefined} onAdd={() => undefined} onClose={() => undefined} />);
    expect(text(r)).toContain("Payments could not load"); expect(text(r)).not.toContain("Held for orders"); expect(text(r)).not.toContain("Nothing yet today"); expect(text(r)).not.toContain("₹0\"],\"small");
  });
  it("shows money paid ahead on orders on its own line", async () => {
    const orders = [{ paidPaise: 5750000 }, { paidPaise: 2000000 }, { paidPaise: 0 }];
    const r = await draw(<MoneyView rows={[]} error={false} filter="all" onFilter={() => undefined} search="" onSearch={() => undefined} taken={0} due={0} spent={0} held={heldForOrders(orders)} onOpen={() => undefined} onAdd={() => undefined} onClose={() => undefined} />);
    expect(text(r)).toContain("Held for orders"); expect(text(r)).toContain("Paid ahead on 2 orders"); expect(text(r)).toContain("₹77,500");
  });
});

it("a car that went home unpaid: remind in WhatsApp with the words ready, or take the money", async () => {
  const entry = toCollect([gone]).entries[0] ?? null;
  const r = await draw(<DuePanel entry={entry} car="Honda City" person={{ name: "Ravi Shah", phone: "+919812345678" }} now={Date.parse("2026-12-24T10:00:00Z")} open onClose={() => undefined} />);
  const links = r.root.findAllByType("a").map((a) => decodeURIComponent(String(a.props.href)));
  expect(links).toContain("tel:+919812345678"); expect(links).toContain("/jobs/j1");
  expect(links.find((l) => l.startsWith("https://wa.me/919812345678"))).toContain("Hi Ravi, ₹800 is still to be paid for your Honda City");
});

describe("one payment", () => {
  const show = (p: Payment, some: Partial<PaymentActions>) => draw(<PaymentPanel payment={p} name="Ravi Shah" car="" bill="AD-7" open onClose={() => undefined} act={{ confirm: vi.fn(), clear: vi.fn(), refund: vi.fn(), ...some }} />);
  it("asks one plain question before it counts as paid, and only when it is a UPI payment waiting", async () => {
    const a = { confirm: vi.fn(async () => undefined), refund: vi.fn(async () => "") };
    const r = await show(pay("p", { status: "pending" }), a);
    expect(text(r)).toContain("Is the money in your account?"); expect(a.confirm).not.toHaveBeenCalled();
    await tap(r, "Yes, it is"); expect(a.confirm).toHaveBeenCalledTimes(1);
    expect(text(await show(pay("p", { status: "pending", method: "razorpay_payment_link" }), a))).not.toContain("Is the money in your account?");
  });
  it("UPI money that never came, or an online payment nobody finished, clears in one tap and says what was found", async () => {
    const clear = vi.fn(async () => "Cleared. No money had come.");
    const upi = await show(pay("p", { status: "pending" }), { clear });
    await tap(upi, "No, it never came"); expect(clear).toHaveBeenCalledTimes(1); expect(text(upi)).toContain("Cleared. No money had come.");
    const online = await show(pay("q", { status: "pending", method: "razorpay_payment_link" }), { clear });
    expect(text(online)).toContain("We ask Razorpay first");
    await tap(online, "Check and clear"); expect(clear).toHaveBeenLastCalledWith(expect.objectContaining({ id: "q" }));
  });
  it("goes back after one more yes, with nothing to type, and says when a large refund needs one more yes", async () => {
    const a = { confirm: vi.fn(async () => undefined), refund: vi.fn(async () => "Refunds above ₹5,000 need one more yes.") };
    const r = await show(pay("p"), a);
    await tap(r, "Give money back"); expect(a.refund).not.toHaveBeenCalled();
    await tap(r, "Give it back");
    expect(a.refund).toHaveBeenCalledWith(expect.objectContaining({ id: "p" }), "Given back by the office"); expect(text(r)).toContain("one more yes");
  });
  it("returned outside the app: said plainly, and no refund offered", async () => {
    const r = await show(pay("p", { externalReturnRecordId: "x" }), { confirm: vi.fn(), refund: vi.fn() });
    for (const w of ["Returned outside Razorpay", "Reported by owner", "Provider capture and refund amounts are unchanged"]) expect(text(r)).toContain(w);
    expect(text(r)).not.toContain("Give money back");
  });
});

describe("money out", () => {
  it("sends only what changed, clears with null, and asks before deleting", async () => {
    const e = spend("e");
    expect(expensePatch(e, { amountPaise: 150000, category: "SUPPLIES", paidVia: "UPI", vendor: "", date: today, notes: "Pads" })).toEqual({ amount: 150000, paidVia: "UPI", vendor: null, notes: "Pads" });
    const onChange = vi.fn(async () => undefined), onDelete = vi.fn(async () => undefined);
    const r = await draw(<SpendPanel entry={e} today={today} open onClose={() => undefined} onAdd={vi.fn()} onChange={onChange} onDelete={onDelete} />);
    await send(r); expect(onChange).not.toHaveBeenCalled();
    await type(r, "Amount in rupees", "1500"); await send(r); expect(onChange).toHaveBeenCalledWith(e, { amount: 150000 });
    await tap(r, "Entered by mistake"); expect(onDelete).not.toHaveBeenCalled();
    await tap(r, "Yes, delete"); expect(onDelete).toHaveBeenCalledWith(e);
  });
  it("adds an entry in paise, dated today", async () => {
    const onAdd = vi.fn(async () => undefined);
    const r = await draw(<SpendPanel entry={null} today={today} open onClose={() => undefined} onAdd={onAdd} onChange={vi.fn()} onDelete={vi.fn()} />);
    await send(r); expect(onAdd).not.toHaveBeenCalled();
    await type(r, "Amount in rupees", "450.5"); await tap(r, "Rent"); await send(r);
    expect(onAdd).toHaveBeenCalledWith({ amountPaise: 45050, category: "RENT", paidVia: "CASH", vendor: "", date: today, notes: "" });
  });
  it("an advance is always someone's, and a paid salary is only undone on their page", async () => {
    const onAdd = vi.fn(async () => undefined);
    const r = await draw(<SpendPanel entry={null} today={today} open onClose={() => undefined} onAdd={onAdd} onChange={vi.fn()} onDelete={vi.fn()} />);
    expect(text(r)).not.toContain('"Salary"');
    await type(r, "Amount in rupees", "2000"); await tap(r, "Salary advance"); await send(r); expect(onAdd).not.toHaveBeenCalled();
    await tap(r, "Asha"); await send(r);
    expect(onAdd).toHaveBeenCalledWith({ amountPaise: 200000, category: "SALARY_ADVANCE", paidVia: "CASH", vendor: "Asha", date: today, notes: "", personId: "e1" });
    const paid = await draw(<SpendPanel entry={spend("s", { category: "SALARY_ADVANCE", salaryMonth: "2026-11", vendor: "Asha" })} today={today} open onClose={() => undefined} onAdd={vi.fn()} onChange={vi.fn()} onDelete={vi.fn()} />);
    expect(paid.root.findAllByType("form")).toHaveLength(0); expect(text(paid)).toContain("/staff");
  });
});

describe("closing the day", () => {
  const live = { cashPaise: 750000, upiPaise: 100000, razorpayPaise: 0, bankTransferPaise: 0, totalRevenuePaise: 850000, paymentCount: 4, expensesPaise: 120000, cashExpensesPaise: 120000, expenseCount: 1, expectedCashPaise: 630000, refundsOwedPaise: 0, refundsOwedCount: 0, refundsOwedTruncated: false };
  beforeEach(() => { vi.clearAllMocks(); h.day.mockResolvedValue({ close: null, live }); h.close.mockResolvedValue({ id: "d", variancePaise: 0 }); });
  const show = () => draw(<CloseDayPanel open studioId="s" today={today} duePaise={null} onClose={() => undefined} onDue={() => undefined} />);
  it("closes when the drawer matches, and needs a reason when it does not", async () => {
    const r = await show(); expect(text(r)).toContain("₹6,300");
    await type(r, "Counted cash in rupees", "6200"); expect(text(r)).toContain("₹100 short"); await send(r); expect(h.close).not.toHaveBeenCalled();
    await type(r, "Why the cash is different", "Gave change"); await send(r);
    expect(h.close).toHaveBeenCalledWith({ studioId: "s", date: today, countedCashPaise: 620000, notes: "Gave change" });
  });
  it("a day already closed is closed again on purpose, and one that did not load cannot be closed", async () => {
    h.day.mockResolvedValue({ close: { countedCashPaise: 630000, expectedCashPaise: 630000, variancePaise: 0, closedAt: "2026-12-24T14:00:00Z", closeCount: 1, notes: null }, live });
    const r = await show(); await type(r, "Counted cash in rupees", "6300"); await send(r);
    expect(h.close).toHaveBeenCalledWith({ studioId: "s", date: today, countedCashPaise: 630000, reclose: true });
    h.day.mockRejectedValue(new Error("x")); expect(text(await show())).toContain("The day could not load");
  });
});
