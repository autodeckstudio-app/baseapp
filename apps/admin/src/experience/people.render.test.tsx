import type React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { describe, expect, it, vi } from "vitest";
vi.mock("next/link", () => ({ default: ({ children, ...p }: { children: unknown }) => <a {...(p as object)}>{children as never}</a> }));
vi.mock("./SidePanel", () => ({ SidePanel: ({ title, sub, foot, open, children }: Record<string, never>) => (open ? <section><h2>{title}</h2><p>{sub}</p>{children}{foot}</section> : null) }));
import { PeopleView, PersonPanel } from "./PeopleView";
import { AddStaffPanel, StaffPanel, TeamView } from "./TeamView";

vi.stubGlobal("window", { location: { search: "" } });
const text = (r: ReactTestRenderer) => JSON.stringify(r.toJSON());
const draw = async (el: React.ReactElement) => { let r: ReactTestRenderer | undefined; await act(async () => { r = create(el); }); return r as ReactTestRenderer; };
const button = (r: ReactTestRenderer, words: string) => r.root.findAllByType("button").find((b) => JSON.stringify(b.props.children).includes(words))!;
const field = (r: ReactTestRenderer, label: string) => r.root.findAll((n) => typeof n.type === "string" && n.props["aria-label"] === label)[0]!;
const type = (r: ReactTestRenderer, label: string, value: string) => act(async () => { field(r, label).props.onChange({ target: { value } }); });
const send = (r: ReactTestRenderer, n = 0) => act(async () => { r.root.findAllByType("form")[n]!.props.onSubmit({ preventDefault() {} }); });

const person = (id: string, more = {}) => ({ id, name: id, phone: "+919800000101", onApp: true, cars: [{ id: "v", ownerId: id, make: "Kia", model: "Seltos", registrationNumber: "GJ01AB1234", color: "Red" }], carLine: "Kia Seltos", club: null, duePaise: 0, unread: 0, end: "Today", tone: "plain", order: "4", ...more }) as never;

describe("Customers", () => {
  it("filters, finds by plate, and looks a missing plate up in every record", async () => {
    const onPlate = vi.fn(); const onOpen = vi.fn();
    const r = await draw(<PeopleView people={[person("Asha", { duePaise: 5, end: "₹1 due" }), person("Bina")]} plateMessage={null} onPlate={onPlate} onOpen={onOpen} />);
    await act(async () => { button(r, "Owes money").props.onClick(); });
    expect(text(r)).toContain("Asha"); expect(text(r)).not.toContain("Bina");
    await act(async () => { button(r, "All").props.onClick(); });
    await type(r, "Find a customer by name, phone or plate", "gj 01 ab 1234");
    expect(text(r)).toContain("Bina");
    await type(r, "Find a customer by name, phone or plate", "MH02ZZ0001"); await send(r);
    expect(onPlate).toHaveBeenCalledWith("MH02ZZ0001");
  });
  it("a person shows what they owe and wrote first, and only app customers get Message", async () => {
    const jobs = [{ id: "j", status: "DELIVERED", paymentStatus: "unpaid", totalAmount: 160000, createdAt: "2026-12-20T05:00:00Z", updatedAt: "2026-12-20T05:00:00Z", lines: [{ name: "Premium Wash" }] }] as never;
    const r = await draw(<PersonPanel person={person("Asha", { unread: 2 })} jobs={jobs} plan={null} open onClose={() => undefined} />);
    for (const w of ["To pay", "Premium Wash", "₹1,600", "2 new messages", "/customers/Asha/book", "Message", "Everything about them"]) expect(text(r)).toContain(w);
    const off = await draw(<PersonPanel person={person("Asha", { onApp: false })} jobs={[]} plan={null} open onClose={() => undefined} />);
    expect(text(off)).toContain("Not on the app yet"); expect(text(off)).not.toContain("#messages");
  });
});

const jay = { id: "e", name: "Jay Solanki", role: "studio", active: true, phone: "9800000201", phoneKey: "9800000201", pinSet: true, team: "studio" } as never;
const acts = () => ({ team: vi.fn(async () => undefined), pin: vi.fn(async () => undefined), mark: vi.fn(async () => undefined), remove: vi.fn(async () => undefined) });
describe("Team", () => {
  it("a list that did not load is never shown as an empty team", async () => {
    const view = (staff: never[] | null, failed: boolean, records: never[] | null = []) => draw(<TeamView staff={staff} records={records} carsToday={{}} failed={failed} onOpen={() => undefined} onAdd={() => undefined} />);
    expect(text(await view(null, true))).toContain("could not load"); expect(text(await view(null, true))).not.toContain("Nobody on the team");
    expect(text(await view([], false))).toContain("Nobody on the team yet");
    const blind = text(await view([jay], false, null));
    expect(blind).toContain("Who is here could not load"); expect(blind).not.toContain("Not in yet");
  });
  it("sets a PIN with the right mobile, puts a day right, and asks before removing", async () => {
    const act1 = acts(); const r = await draw(<StaffPanel person={jay} today={undefined} day="2026-12-24" month={[]} open onClose={() => undefined} act={act1} />);
    await type(r, "New PIN for Jay Solanki", "12"); await send(r, 0); expect(act1.pin).not.toHaveBeenCalled();
    await type(r, "New PIN for Jay Solanki", "1234"); await send(r, 0); expect(act1.pin).toHaveBeenCalledWith(jay, "9800000201", "1234");
    await type(r, "What kind of day", "HALF_DAY"); await type(r, "Day", "2026-12-23"); await send(r, 1);
    expect(act1.mark).toHaveBeenCalledWith(jay, "2026-12-23", "HALF_DAY", "");
    const row = (words: string) => r.root.findAllByType("button").find((b) => { try { return b.findAll((n) => n.children.includes(words)).length > 0; } catch { return false; } })!;
    await act(async () => { row("Left the team").props.onClick(); }); expect(act1.remove).not.toHaveBeenCalled();
    await act(async () => { row("Yes, remove").props.onClick(); }); expect(act1.remove).toHaveBeenCalledTimes(1);
  });
  it("adds someone only with a name, a real mobile and a 4-number PIN", async () => {
    const onAdd = vi.fn(async () => undefined); const r = await draw(<AddStaffPanel open onClose={() => undefined} onAdd={onAdd} />);
    await type(r, "Name", "Raj Parmar"); await type(r, "Mobile", "12345"); await type(r, "PIN", "1234"); await send(r); expect(onAdd).not.toHaveBeenCalled();
    await type(r, "Mobile", "+91 98000 00202"); await send(r);
    expect(onAdd).toHaveBeenCalledWith({ name: "Raj Parmar", phone: "9800000202", team: "both", pin: "1234" });
  });
});
