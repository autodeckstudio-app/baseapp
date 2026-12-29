import type React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { describe, expect, it, vi } from "vitest";
import { monthPay, type AttendanceRecord, type Employee, type StaffMonth } from "@autodeck/core";
vi.mock("next/link", () => ({ default: ({ children, ...p }: { children: unknown }) => <a {...(p as object)}>{children as never}</a> }));
vi.mock("./SidePanel", () => ({ SidePanel: ({ title, sub, open, children }: Record<string, never>) => (open ? <section><h2>{title}</h2><p>{sub}</p>{children}</section> : null) }));
import { StaffPanel } from "./StaffPanel";

const says = (n: { children: unknown[] }): string => n.children.map((c) => (typeof c === "string" ? c : says(c as never))).join(" ");
const text = (r: ReactTestRenderer) => says(r.root as never);
const draw = async (el: React.ReactElement) => { let r: ReactTestRenderer | undefined; await act(async () => { r = create(el); }); return r as ReactTestRenderer; };
const tap = (r: ReactTestRenderer, words: string) => act(async () => { const b = r.root.findAll((n) => n.type === "button" && says(n as never).includes(words))[0]; if (!b) throw new Error(`No button says ${words}`); b.props.onClick(); });
const type = (r: ReactTestRenderer, label: string, value: string) => act(async () => { r.root.findAll((n) => typeof n.type === "string" && n.props["aria-label"] === label)[0]!.props.onChange({ target: { value } }); });
const save = (r: ReactTestRenderer, words: string) => act(async () => { r.root.findAllByType("form").find((f) => says(f as never).includes(words))!.props.onSubmit({ preventDefault() {} }); });

const jay = { id: "e", name: "Jay", role: "studio", active: true, phone: "9800000201", phoneKey: "9800000201", pinSet: true, team: "studio", authUid: "u", terminatedAt: null } as unknown as Employee;
const rec = (date: string, more: Partial<AttendanceRecord> = {}) => ({ id: date, date, status: "PRESENT", checkInAt: `${date}T04:30:00Z`, checkOutAt: `${date}T13:30:00Z`, workedMinutes: 540, breaks: [], notes: null, ...more }) as AttendanceRecord;
const terms = { monthlyPaise: 2600000, dayOff: 0, from: "2026-11-01" };
const dates = Array.from({ length: 30 }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`).filter((d) => new Date(d).getUTCDay() !== 0);
const month = (records: AttendanceRecord[], more: Partial<StaffMonth> = {}): StaffMonth => ({ employeeId: "e", name: "Jay", active: true, terms, advancePaise: 0, cars: 14, paid: null, pay: monthPay({ month: "2026-11", today: "2026-12-01", terms, holidays: [], records, leftOn: null }), ...more });
const acts = () => Object.fromEntries(["rename", "work", "overtime", "pin", "day", "terms", "pay", "unpay", "remove", "restore", "erase", "join"].map((k) => [k, vi.fn(async () => undefined)])) as unknown as { [K in keyof React.ComponentProps<typeof StaffPanel>["act"]]: ReturnType<typeof vi.fn> };
const show = (p: Partial<React.ComponentProps<typeof StaffPanel>>, a = acts()) => draw(<StaffPanel person={jay} today={undefined} day="2026-12-01" month="2026-11" data={month([])} cars={[]} open onMonth={() => undefined} onClose={() => undefined} {...p} act={a as never} />).then((r) => ({ r, a }));

describe("one person on the team", () => {
  it("answers extra time on its day, and corrects times in one step", async () => {
    const asked = rec("2026-11-12", { opensAt: "2026-11-12T04:30:00Z", closesAt: "2026-11-12T13:30:00Z", overtime: { minutes: 120, note: "Film took longer", status: "asked", askedAt: "x", decidedAt: null } });
    const { r, a } = await show({ data: month(dates.map((d) => (d === "2026-11-12" ? asked : rec(d)))) });
    expect(text(r)).toContain("One day to look at"); await tap(r, "Asked for extra time"); expect(text(r)).toContain("Film took longer");
    await type(r, "Extra time", "90"); await tap(r, "Yes, pay 1 h 30 min");
    expect(a.overtime).toHaveBeenCalledWith(jay, { date: "2026-11-12", yes: true, minutes: 90 });
    await tap(r, "Asked for extra time"); await type(r, "Left", "18:15"); await save(r, "Save the day");
    expect(a.day).toHaveBeenCalledWith(jay, { date: "2026-11-12", status: "PRESENT", note: "", times: { in: "10:00", out: "18:15" } });
  });
  it("shows a day that ended at closing time without asking about it, and pays approved extra time", async () => {
    const closed = rec("2026-11-12", { autoClosed: true, opensAt: "2026-11-12T04:30:00Z", closesAt: "2026-11-12T13:30:00Z", overtime: { minutes: 540, note: "", status: "approved", askedAt: null, decidedAt: "x" } });
    const { r } = await show({ data: month(dates.map((d) => (d === "2026-11-12" ? closed : rec(d)))) });
    expect(text(r)).not.toContain("to look at"); expect(text(r)).toContain("closed for them, 9 h extra");
    expect(text(r)).toContain("Extra time, 9 h"); expect(text(r)).toContain("Mark ₹27,040 as paid");
  });
  it("pays what the days earned, less advances, and an extra needs a reason", async () => {
    const { r, a } = await show({ data: month(dates.map((d) => rec(d)), { advancePaise: 500000 }) });
    expect(text(r)).toContain("Mark ₹21,000 as paid");
    await type(r, "Extra in rupees", "1000"); await save(r, "as paid"); expect(a.pay).not.toHaveBeenCalled();
    await type(r, "What the extra is for", "Festival"); await save(r, "as paid");
    expect(a.pay).toHaveBeenCalledWith(jay, { month: "2026-11", extraPaise: 100000, extraNote: "Festival", paidVia: "CASH", paidOn: "2026-12-01", duePaise: 2200000 });
  });
  it("a running month cannot be paid yet, and no salary set asks for one", async () => {
    const { r } = await show({ day: "2026-11-20" }); expect(text(r)).toContain("So far"); expect(text(r)).not.toContain("as paid");
    const { r: none, a } = await show({ data: month([], { terms: null }) });
    await type(none, "Salary for a month in rupees", "18000"); await save(none, "Save the salary");
    expect(a.terms).toHaveBeenCalledWith(jay, { monthlyPaise: 1800000, dayOff: 0, from: "2026-11-01", overtimeTimes: 1 });
  });
  it("a paid month is frozen until it is undone", async () => {
    const paid = { month: "2026-11", halves: 50, workingDays: 25, earnedPaise: 2600000, advancePaise: 0, extraPaise: 0, extraNote: null, paidPaise: 2600000, paidVia: "UPI", paidOn: "2026-12-01" } as never;
    const { r, a } = await show({ data: month([], { paid }) });
    expect(text(r)).not.toContain("to look at");
    await tap(r, "Paid by mistake"); expect(a.unpay).not.toHaveBeenCalled(); await tap(r, "Yes, undo"); expect(a.unpay).toHaveBeenCalledWith(jay, "2026-11");
  });
  it("renames, sets a PIN, asks before removing, and brings back", async () => {
    const { r, a } = await show({});
    await type(r, "Name", "Jay Solanki"); await save(r, "Save"); 
    await act(async () => { r.root.findAllByType("form").find((f) => f.findAll((n) => n.props["aria-label"] === "Name").length)!.props.onSubmit({ preventDefault() {} }); });
    expect(a.rename).toHaveBeenCalledWith(jay, "Jay Solanki");
    await type(r, "New PIN for Jay", "12"); await save(r, "Save the PIN"); expect(a.pin).not.toHaveBeenCalled();
    await type(r, "New PIN for Jay", "1234"); await save(r, "Save the PIN"); expect(a.pin).toHaveBeenCalledWith(jay, "9800000201", "1234");
    await tap(r, "Left the team"); expect(a.remove).not.toHaveBeenCalled(); await tap(r, "Yes, remove"); expect(a.remove).toHaveBeenCalledTimes(1);
    const gone = { ...jay, active: false, terminatedAt: "2026-11-20T10:00:00Z" } as Employee;
    const { r: left, a: b } = await show({ person: gone }); expect(text(left)).not.toContain("PIN");
    await tap(left, "Bring back"); expect(b.restore).toHaveBeenCalledWith(gone);
    await tap(left, "Delete for good"); expect(b.erase).not.toHaveBeenCalled(); await tap(left, "Yes, delete"); expect(b.erase).toHaveBeenCalledWith(gone);
  });
  it("an old office entry has no PIN form, only a way onto the team", async () => {
    const old = { ...jay, role: "admin" } as unknown as Employee; const { r, a } = await show({ person: old });
    expect(text(r)).not.toContain("Save the PIN"); await tap(r, "Move to the team"); expect(a.join).toHaveBeenCalledWith(old);
  });
});
