import type React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { describe, expect, it, vi } from "vitest";
vi.mock("next/link", () => ({ default: ({ children, ...p }: { children: unknown }) => <a {...(p as object)}>{children as never}</a> }));
vi.mock("./SidePanel", () => ({ SidePanel: ({ title, sub, foot, open, children }: Record<string, never>) => (open ? <section><h2>{title}</h2><p>{sub}</p>{children}{foot}</section> : null) }));
import { PeopleView, PersonPanel } from "./PeopleView";
import { JoinPanel, SamePeopleRows } from "./JoinPanel";
import { RemovePanel } from "./RemovePanel";
import { AddStaffPanel, TeamView } from "./TeamView";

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
    expect(text(off)).toContain("Walk-in, not on the app"); expect(text(off)).not.toContain("#messages");
  });
});

describe("One person saved twice", () => {
  const asha = person("Asha", { email: "asha@example.com", addedAt: "2026-12-01T10:00:00Z" }), walkin = person("Asha P", { onApp: false, addedAt: "2026-12-02T10:00:00Z" });
  const plan = { keep: { id: "Asha", name: "Asha" }, gone: { id: "Asha P", name: "Asha P" }, counts: [{ what: "Cars", n: 2 }], stops: [] as string[], key: "k", joinId: null };
  const panel = (more: object = {}) => {
    const p = { onLook: vi.fn(async () => plan), onJoin: vi.fn(async () => undefined), onApart: vi.fn(async () => undefined), onRemove: vi.fn(), onClose: vi.fn(), ...more };
    return { p, el: <JoinPanel first={asha} second={walkin} people={[asha, walkin]} plates={new Map()} open {...p} /> };
  };
  it("lists each pair once and opens it", async () => {
    const onOpen = vi.fn(), one = { a: { id: "a", name: "Asha" }, b: { id: "b", name: "Asha P" }, by: "mobile" };
    const r = await draw(<SamePeopleRows pairs={[one] as never} onOpen={onOpen} />);
    for (const w of ["May be the same person", "Asha and Asha P", "Same mobile"]) expect(text(r)).toContain(w);
    await act(async () => { r.root.findByType("button").props.onClick(); });
    expect(onOpen).toHaveBeenCalledWith("a", "b");
    expect((await draw(<SamePeopleRows pairs={[]} onOpen={onOpen} />)).toJSON()).toBeNull();
  });
  it("shows what moves, then joins exactly that", async () => {
    const { p, el } = panel(), r = await draw(el);
    expect(p.onLook).toHaveBeenCalledTimes(1);
    for (const w of ["Moves to Asha", "Cars", "asha@example.com"]) expect(text(r)).toContain(w);
    await act(async () => { button(r, "Same person").props.onClick(); });
    expect(p.onJoin).toHaveBeenCalledWith("Asha", "Asha P", "k"); expect(p.onClose).toHaveBeenCalled();
  });
  it("says why two cannot be joined, and lets Office keep both or remove one", async () => {
    const { p, el } = panel({ onLook: vi.fn(async () => ({ ...plan, stops: ["Both have a Club plan."] })) }), r = await draw(el);
    expect(text(r)).toContain("Both have a Club plan."); expect(text(r)).not.toContain('"Same person"');
    expect(text(r)).toContain("No email");
    await act(async () => { r.root.findAllByType("button").find((b) => b.findAll((n) => n.children.includes("Asha P")).length && b.findAll((n) => n.children.includes("Remove")).length)!.props.onClick(); });
    expect(p.onRemove).toHaveBeenCalledWith("Asha P");
    await act(async () => { r.root.findAllByType("button").find((b) => b.props.children === "Keep both")!.props.onClick(); });
    expect(p.onApart).toHaveBeenCalledWith("Asha", "Asha P"); expect(p.onClose).toHaveBeenCalled();
  });
  it("finds the other record by hand, and a failed look can be tried again", async () => {
    const onLook = vi.fn().mockRejectedValueOnce(new Error("internal")).mockResolvedValue(plan), { el } = panel({ onLook, second: null }), r = await draw(el);
    expect(onLook).not.toHaveBeenCalled();
    await type(r, "Find the other record", "asha p");
    await act(async () => { r.root.findAllByType("button").find((b) => text(r) && b.findAll((n) => n.children.includes("Asha P")).length)!.props.onClick(); });
    expect(button(r, "Same person").props.disabled).toBe(true);
    await act(async () => { button(r, "Look once more").props.onClick(); });
    expect(text(r)).toContain("Moves to Asha");
  });
});

describe("Removing a customer", () => {
  const goes = { key: "k", records: 1, counts: [{ what: "Customers", n: 1 }], onlinePaise: 0, counterPaise: 0, returnedPaise: 0, stops: [] as string[], removalId: null };
  const panel = (plan = goes) => {
    const p = { onCheck: vi.fn(async () => plan), onRemove: vi.fn(async () => undefined), onClose: vi.fn(), onDone: vi.fn() };
    return { p, el: <RemovePanel person={person("Asha")} open {...p} /> };
  };
  it("is offered on the person, shows what goes, then removes exactly that", async () => {
    const onRemove = vi.fn(), who = await draw(<PersonPanel person={person("Asha")} jobs={[]} plan={null} open onClose={() => undefined} onRemove={onRemove} />);
    await act(async () => { who.root.findAllByType("button").find((b) => b.findAll((n) => n.children.includes("Remove this customer")).length)!.props.onClick(); });
    expect(onRemove).toHaveBeenCalled();
    const { p, el } = panel(), r = await draw(el);
    for (const w of ["Remove Asha", "What goes", "A copy is kept", "start as a new customer"]) expect(text(r)).toContain(w);
    await act(async () => { button(r, "Remove").props.onClick(); });
    expect(p.onRemove).toHaveBeenCalledWith("Asha", "k"); expect(p.onClose).toHaveBeenCalled(); expect(p.onDone).toHaveBeenCalled();
  });
  it("says why someone cannot go, with no button", async () => {
    const r = await draw(panel({ ...goes, stops: ["They also use the Team app."] }).el);
    expect(text(r)).toContain("They also use the Team app."); expect(button(r, "Remove")).toBeUndefined();
  });
});

const jay = { id: "e", name: "Jay Solanki", role: "studio", active: true, phone: "9800000201", phoneKey: "9800000201", pinSet: true, team: "studio" } as never;
const answer = { leave: vi.fn(async () => undefined), overtime: vi.fn(async () => undefined) };
const none = { month: "2026-11", people: [] };
describe("Team", () => {
  it("lists last month's salaries still to pay, and opens that month", async () => {
    const onOpen = vi.fn();
    const r = await draw(<TeamView staff={[jay]} records={[]} carsToday={{}} carsMonth={{}} toCheck={{}} asks={[]} answer={answer} unpaid={{ month: "2026-11", people: [{ id: "e", name: "Jay Solanki", duePaise: 1800000 }] }} failed={false} onOpen={onOpen} onAdd={() => undefined} />);
    expect(text(r)).toContain("November salary to pay"); expect(text(r)).toContain("18,000");
    const row = r.root.findAllByType("button").find((b) => { try { return b.findAll((n) => n.children.some((c) => String(c).includes("18,000"))).length > 0; } catch { return false; } })!;
    await act(async () => { row.props.onClick(); }); expect(onOpen).toHaveBeenCalledWith("e", "2026-11");
  });
  it("a list that did not load is never shown as an empty team", async () => {
    const view = (staff: never[] | null, failed: boolean, records: never[] | null = []) => draw(<TeamView staff={staff} records={records} carsToday={{}} carsMonth={{}} toCheck={{}} asks={[]} answer={answer} unpaid={none} failed={failed} onOpen={() => undefined} onAdd={() => undefined} />);
    expect(text(await view(null, true))).toContain("could not load"); expect(text(await view(null, true))).not.toContain("Nobody on the team");
    expect(text(await view([], false))).toContain("Nobody on the team yet");
    const blind = text(await view([jay], false, null));
    expect(blind).toContain("Who is here could not load"); expect(blind).not.toContain("Not in yet");
  });
  it("says which people have days to look at, keeps old office entries apart, and opens someone who left", async () => {
    const onOpen = vi.fn(); const old = { ...(jay as object), id: "o", name: "Old Office", role: "admin" } as never; const gone = { ...(jay as object), id: "g", name: "Gone Person", active: false, terminatedAt: "2026-12-01T10:00:00Z" } as never;
    const r = await draw(<TeamView staff={[jay, old, gone]} records={[]} carsToday={{ e: 2 }} carsMonth={{ e: 14 }} toCheck={{ e: 1 }} asks={[]} answer={answer} unpaid={none} failed={false} onOpen={onOpen} onAdd={() => undefined} />);
    for (const w of ["2 cars today, 14 this month, 1 day to look at", "Old office entries", "Left the team"]) expect(text(r)).toContain(w);
    const row = r.root.findAllByType("button").find((b) => { try { return b.findAll((n) => n.children.includes("Gone Person")).length > 0; } catch { return false; } })!;
    await act(async () => { row.props.onClick(); }); expect(onOpen).toHaveBeenCalledWith("g");
  });
  it("adds someone only with a name, a real mobile and a 4-number PIN", async () => {
    const onAdd = vi.fn(async () => undefined); const r = await draw(<AddStaffPanel open onClose={() => undefined} onAdd={onAdd} />);
    await type(r, "Name", "Test Person"); await type(r, "Mobile", "12345"); await type(r, "PIN", "1234"); await send(r); expect(onAdd).not.toHaveBeenCalled();
    await type(r, "Mobile", "+91 98000 00202"); await send(r); expect(onAdd).not.toHaveBeenCalled();
    await type(r, "Their work", "garage_manager"); await send(r);
    expect(onAdd).toHaveBeenCalledWith({ name: "Test Person", phone: "9800000202", work: "garage_manager", pin: "1234" });
  });
});
