import type React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { describe, expect, it, vi } from "vitest";
vi.mock("next/link", () => ({ default: ({ children, ...p }: { children: unknown }) => <a {...(p as object)}>{children as never}</a> }));
vi.mock("./SidePanel", () => ({ SidePanel: ({ title, sub, foot, open, children }: Record<string, never>) => (open ? <section><h2>{title}</h2><p>{sub}</p>{children}{foot}</section> : null) }));
import { BayPanel, DaysOffPanel, HoursPanel, StudioView } from "./StudioView";
import { BookingRulesPanel } from "./BookingRulesPanel";
import { AuditView, differences, priceChange } from "./AuditView";

const text = (r: ReactTestRenderer) => JSON.stringify(r.toJSON());
const words = (n: unknown): string => (typeof n === "string" || typeof n === "number" ? String(n) : Array.isArray(n) ? n.map(words).join("") : n && typeof n === "object" && "props" in n ? words((n as { props: { children?: unknown } }).props.children) : "");
const draw = async (el: React.ReactElement) => { let r: ReactTestRenderer | undefined; await act(async () => { r = create(el); }); return r as ReactTestRenderer; };
const button = (r: ReactTestRenderer, w: string) => r.root.findAllByType("button").find((b) => words(b.props.children).includes(w));
const press = (r: ReactTestRenderer, w: string) => act(async () => { button(r, w)!.props.onClick(); });
const field = (r: ReactTestRenderer, label: string) => r.root.findAll((n) => typeof n.type === "string" && n.props["aria-label"] === label)[0]!;
const type = (r: ReactTestRenderer, label: string, value: string) => act(async () => { field(r, label).props.onChange({ target: { value } }); });
const noop = () => undefined, ok = async () => undefined;

const hours = [0, 1, 2, 3, 4, 5, 6].map((d) => ({ dayOfWeek: d, open: "09:00", close: "19:30", closed: d === 0 }));
const config = { id: "s", tenantId: "t", name: "AutoDeck", timezone: "Asia/Kolkata", taxRatePercent: 0, operatingHours: hours, holidays: ["2027-01-14"], bays: [{ id: "b", name: "Wash 1", bayType: "wash", active: true }] } as never;
const entry = (more = {}) => ({ id: "e", tenantId: "t", studioId: "s", action: "job.price_overridden", entityType: "job", entityId: "j1", performedBy: "u", performedByRole: "admin", before: { totalAmount: 160000 }, after: { totalAmount: 120000 }, metadata: { reason: "Regular customer" }, createdAt: "2026-12-24T05:00:00Z", ...more }) as never;
const who = { u: "Shalin" }, labels = { "job:j1": "visit for GJ01AB1234" };

describe("Studio", () => {
  it("shows hours, days off, bays and the last changes in plain words", async () => {
    const r = await draw(<StudioView config={config} error={null} changes={[entry()]} who={who} labels={labels} onOpen={noop} onBay={noop} />);
    for (const w of ["9 am to 7:30 pm", "Closed", "Wash 1", "₹1,600 to ₹1,200", "Shalin", "Regular customer"]) expect(text(r)).toContain(w);
  });
  it("will not save a day that closes before it opens", async () => {
    const save = vi.fn(ok); const r = await draw(<HoursPanel config={config} open onClose={noop} save={save} />);
    await type(r, "Monday closes", "08:00"); expect(text(r)).toContain("Monday closes before it opens"); expect(button(r, "Save hours")!.props.disabled).toBe(true);
    await type(r, "Monday closes", "20:00"); await press(r, "Save hours");
    expect(save).toHaveBeenCalledWith(expect.arrayContaining([{ dayOfWeek: 1, open: "09:00", close: "20:00", closed: false }]));
  });
  it("adds a day off once, and takes a bay out of use without renaming it", async () => {
    const add = vi.fn(ok); const booked = async (d: string) => (d === "2027-01-26" ? 2 : 0); const r = await draw(<DaysOffPanel days={["2027-01-14"]} open onClose={noop} add={add} remove={ok} booked={booked} />);
    const date = () => r.root.findAll((n) => n.type === "input" && n.props.type === "date")[0]!;
    await act(async () => { date().props.onChange({ target: { value: "2027-01-14" } }); }); expect(button(r, "Add this day")!.props.disabled).toBe(true); expect(text(r)).toContain("No cars are booked that day.");
    await act(async () => { date().props.onChange({ target: { value: "2027-01-26" } }); }); expect(text(r)).toContain("2 cars are booked that day"); await act(async () => { r.root.findByType("form").props.onSubmit({ preventDefault() {} }); });
    expect(add).toHaveBeenCalledWith("2027-01-26");
    const save = vi.fn(ok); const b = await draw(<BayPanel bay={{ id: "b", name: "Wash 1", bayType: "wash", active: true } as never} open onClose={noop} save={save} />);
    await press(b, "Take it out of use"); expect(save).toHaveBeenCalledWith({ bayId: "b", name: "Wash 1", bayType: "wash", active: false });
  });
  it("saves changed booking rules as one new set, and refuses a number outside the limits", async () => {
    const save = vi.fn(ok); const r = await draw(<BookingRulesPanel config={config} open onClose={noop} save={save} />);
    expect(button(r, "Save rules")!.props.disabled).toBe(true);
    await type(r, "Protection, garage, modifications: Charge after that", "90"); expect(text(r)).toContain("From 0 to 50"); expect(button(r, "Save rules")!.props.disabled).toBe(true);
    await type(r, "Protection, garage, modifications: Charge after that", "15"); await type(r, "Protection, garage, modifications: Never more than", "6000"); await press(r, "Save rules");
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ bigLatePercent: 15, bigLateMaxPaise: 600_000, dailyFreeHours: 4, version: 0 }));
  });
});

describe("Who changed what", () => {
  const paid = entry({ id: "p", action: "payment.recorded", entityType: "payment", entityId: "pay1", performedBy: "v", performedByName: "Jay", before: null, after: { amount: 50000, method: "cash", customerId: "SECRETID" }, metadata: {} });
  it("finds by person or car, and a record opens with what changed", async () => {
    const r = await draw(<AuditView show="all" onShow={noop} entries={[entry(), paid]} prices={null} error={null} who={who} labels={labels} />);
    await type(r, "Find a change", "gj01"); expect(text(r)).not.toContain("Recorded a payment");
    await press(r, "₹1,600 to ₹1,200"); expect(text(r)).toContain("/jobs/j1"); expect(text(r)).toContain("Regular customer");
  });
  it("turns a record into words and leaves ids out", () => {
    expect(differences(paid)).toEqual([{ name: "Amount", from: "nothing", to: "₹500" }, { name: "Method", from: "nothing", to: "cash" }]);
    expect(priceChange(paid)).toBeNull();
  });
  it("a list that did not load is never shown as empty", async () => {
    const r = await draw(<AuditView show="prices" onShow={noop} entries={[]} prices={null} error="Could not load" who={{}} labels={{}} />);
    expect(text(r)).toContain("Could not load"); expect(text(r)).not.toContain("No changes yet");
  });
});
