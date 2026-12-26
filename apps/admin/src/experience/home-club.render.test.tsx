import type React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("../lib/firebase", () => ({ db: {}, functions: {} }));
vi.mock("next/link", () => ({ default: ({ children, ...p }: { children: unknown }) => <a {...(p as object)}>{children as never}</a> }));
vi.mock("./SidePanel", () => ({ SidePanel: ({ title, sub, foot, open, children }: Record<string, never>) => (open ? <section><h2>{title}</h2><p>{sub}</p>{children}{foot}</section> : null) }));
import { HomeClubView } from "./HomeClubView";
import { AddStoryPanel, StoryPanel, badStoryFile } from "./story-panels";
import { AddOfferPanel, OfferPanel, offerState } from "./offer-panels";
import { ClubPaymentPanel, PlanPanel, SellPlanPanel } from "./club-panels";

const text = (r: ReactTestRenderer) => JSON.stringify(r.toJSON());
const words = (n: unknown): string => (typeof n === "string" || typeof n === "number" ? String(n) : Array.isArray(n) ? n.map(words).join("") : n && typeof n === "object" && "props" in n ? words((n as { props: { children?: unknown } }).props.children) : "");
const draw = async (el: React.ReactElement) => { let r: ReactTestRenderer | undefined; await act(async () => { r = create(el); }); return r as ReactTestRenderer; };
const button = (r: ReactTestRenderer, w: string) => r.root.findAllByType("button").find((b) => words(b.props.children).includes(w));
const press = (r: ReactTestRenderer, w: string) => act(async () => { button(r, w)!.props.onClick(); });
const field = (r: ReactTestRenderer, label: string) => r.root.findAll((n) => n.type === "input" && n.props["aria-label"] === label)[0]!;
const type = (r: ReactTestRenderer, label: string, value: string) => act(async () => { field(r, label).props.onChange({ target: { value } }); });
const noop = () => undefined, ok = async () => undefined;
beforeAll(() => { URL.createObjectURL = () => "blob:x"; URL.revokeObjectURL = noop; });
const later = (h: number) => new Date(Date.now() + h * 3600e3).toISOString();
const story = (id: string, more = {}) => ({ id, url: "https://x/a.jpg", mediaType: "image", caption: id, createdAt: later(-1), expiresAt: later(5.5), pinned: false, highlightTitle: null, hidden: false, ...more }) as never;
const offer = (id: string, more = {}) => ({ id, url: "https://x/o.jpg", headline: id, startsAt: later(-24), endsAt: later(48), hidden: false, ...more }) as never;
const plan = (more = {}) => ({ id: "p", tier: "gold", name: "Gold", priceInPaise: 149900, includedWashes: 4, discountPercent: 10, active: true, ...more }) as never;
const member = (id: string, more = {}) => ({ id, customerId: id, planId: "p", tier: "gold", status: "active", endDate: "2099-01-01", washesUsed: 1, washesTotal: 4, ...more }) as never;
const page = (more = {}) => <HomeClubView part="home" onPart={noop} onOpen={noop} error={null} stories={[story("Fresh"), story("Old", { expiresAt: later(-2), pinned: true, highlightTitle: "Garage" })]} offers={[offer("Diwali wash"), offer("Last year", { endsAt: later(-2) })]} plans={[plan()]} members={[member("asha"), member("bina", { status: "expired" })]} pending={[]} names={{ asha: "Asha", bina: "Bina" }} today="2026-12-24" weekEnd="2026-12-30" {...more} />;

describe("Customer Home", () => {
  it("shows what is up now, and what is kept or past one tap away", async () => {
    const r = await draw(page());
    for (const w of ["Fresh", "5 h left", "Diwali wash", "On"]) expect(text(r)).toContain(w);
    expect(text(r)).not.toContain("Last year"); expect(text(r)).not.toContain('"Old"');
    await press(r, "Garage"); expect(text(r)).toContain('"Old"');
    await press(r, "Past"); expect(text(r)).toContain("Last year");
  });
  it("posts a story for a day, or keeps it under a part, and refuses other files", async () => {
    expect([badStoryFile({ type: "image/gif", size: 1 }), badStoryFile({ type: "video/mp4", size: 60 * 1024 * 1024 }), badStoryFile({ type: "image/webp", size: 1 })]).toEqual([true, true, false]);
    const post = vi.fn(ok), onClose = vi.fn(); const r = await draw(<AddStoryPanel open onClose={onClose} post={post} />);
    expect(button(r, "Post it")!.props.disabled).toBe(true);
    const file = { type: "image/jpeg", size: 10 };
    await act(async () => { field(r, "Photo or video").props.onChange({ target: { files: [file] } }); });
    await press(r, "Keep it"); await press(r, "Protection"); await press(r, "Post it");
    expect(post).toHaveBeenCalledWith({ file, caption: "", highlightTitle: "Protection" }); expect(onClose).toHaveBeenCalled();
  });
  it("asks before deleting a story", async () => {
    const remove = vi.fn(ok); const r = await draw(<StoryPanel story={story("Fresh")} open onClose={noop} keep={ok} hide={ok} remove={remove} />);
    await press(r, "Delete this story"); expect(remove).not.toHaveBeenCalled(); await press(r, "Yes, delete"); expect(remove).toHaveBeenCalled();
  });
  it("an offer is on, waiting, over or hidden, and only one that is on can be stopped", async () => {
    expect([offerState(offer("a")), offerState(offer("a", { startsAt: later(2) })), offerState(offer("a", { endsAt: later(-1) })), offerState(offer("a", { hidden: true }))]).toEqual(["On", "Waiting", "Over", "Hidden"]);
    const change = vi.fn(ok); const r = await draw(<OfferPanel offer={offer("Diwali wash")} open onClose={noop} change={change} />);
    expect(button(r, "Save changes")!.props.disabled).toBe(true);
    await press(r, "Stop this offer"); expect(change).not.toHaveBeenCalled(); await press(r, "Yes, stop"); expect(change).toHaveBeenCalledWith(expect.anything(), { endsAt: expect.any(String) });
    expect(button(await draw(<OfferPanel offer={offer("Soon", { startsAt: later(2) })} open onClose={noop} change={ok} />), "Stop this offer")).toBeUndefined();
  });
  it("a cleared date never breaks the new offer form", async () => {
    const r = await draw(<AddOfferPanel open onClose={noop} services={[]} publish={ok} />);
    await act(async () => { r.root.findAll((n) => n.type === "input" && n.props.type === "datetime-local")[0]!.props.onChange({ target: { value: "" } }); });
    expect(button(r, "Put it up")!.props.disabled).toBe(true);
  });
});

describe("Club", () => {
  it("counts members, and puts money waiting first", async () => {
    const r = await draw(page({ part: "club", pending: [{ membership: { id: "w", createdAt: later(-1) }, payment: { amount: 149900, method: "upi_manual" }, customerName: "Chirag", customerPhone: "", planName: "Gold" }] }));
    for (const w of ["Chirag", "Take ₹1,499", "1 member", "Asha", "1 of 4 washes used"]) expect(text(r)).toContain(w);
    expect(text(r)).not.toContain("Bina"); await press(r, "Before"); expect(text(r)).toContain("Bina");
  });
  it("confirms with the way they said they paid", async () => {
    const confirm = vi.fn(ok), row = { membership: { id: "w", createdAt: later(-1) }, payment: { amount: 149900, method: "upi_manual" }, customerName: "Chirag", customerPhone: "", planName: "Gold" } as never;
    const r = await draw(<ClubPaymentPanel row={row} open onClose={noop} confirm={confirm} />);
    await press(r, "Got ₹1,499"); expect(confirm).toHaveBeenCalledWith(row, { method: "upi_manual" });
  });
  it("asks before a plan stops selling", async () => {
    const sell = vi.fn(ok); const r = await draw(<PlanPanel plan={plan()} members={2} open onClose={noop} save={ok} sell={sell} />);
    expect(text(r)).toContain("Members keep what they paid for");
    await press(r, "On sale"); expect(sell).not.toHaveBeenCalled(); await press(r, "Yes, stop"); expect(sell).toHaveBeenCalledWith(expect.anything(), false);
  });
  it("adds a new customer once, even when the sale has to be tried again", async () => {
    const addCustomer = vi.fn(async () => ({ id: "n", name: "Dev" })), sell = vi.fn().mockRejectedValueOnce(new Error("No internet")).mockResolvedValue(undefined);
    const r = await draw(<SellPlanPanel open plans={[plan()]} onClose={noop} find={async () => null} addCustomer={addCustomer} sell={sell} />);
    await type(r, "Customer mobile number", "9800000123"); await type(r, "Name", "Dev"); await type(r, "Email", "dev@example.test"); await press(r, "Gold");
    await press(r, "Take ₹1,499"); expect(text(r)).toContain("No internet"); await press(r, "Take ₹1,499");
    expect(addCustomer).toHaveBeenCalledTimes(1); expect(sell).toHaveBeenCalledTimes(2); expect(sell).toHaveBeenLastCalledWith({ customerId: "n", planId: "p", pay: { method: "cash" }, countWash: null, friendCode: null });
  });
});
