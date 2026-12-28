import type React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { describe, expect, it, vi } from "vitest";
vi.mock("./SidePanel", () => ({ SidePanel: ({ title, sub, foot, open, children }: Record<string, never>) => (open ? <section><h2>{title}</h2><p>{sub}</p>{children}{foot}</section> : null) }));
vi.mock("next/link", () => ({ default: ({ href, children }: { href: string; children: unknown }) => <a href={href}>{children as never}</a> }));
import { PapersView } from "./PapersView";

const words = (n: unknown): string => (typeof n === "string" || typeof n === "number" ? String(n) : Array.isArray(n) ? n.map(words).join("") : n && typeof n === "object" && "props" in n ? words((n as { props: { children?: unknown } }).props.children) : "");
const paper = (id: string, more = {}) => ({ id, kind: "INSURANCE", reference: `POL-${id}`, expiresOn: null, status: "PENDING", vehicleId: "v", verificationMode: "review", ...more }) as never;
const cars = new Map([["v", { id: "v", make: "Kia", model: "Seltos", registrationNumber: "GJ01AB1234" }]]) as never;
async function draw(more: object = {}) {
  const on = { onReview: vi.fn(async () => true), onRemove: vi.fn(async () => true), onOpenEvidence: vi.fn(async (): Promise<string | null> => "https://x/p.jpg") };
  let r!: ReactTestRenderer;
  await act(async () => { r = create((<PapersView filter="PENDING" papers={[paper("a"), paper("b")]} vehiclesById={cars} loading={false} busy={false} error={null} message={null} onFilter={() => undefined} onResolvePlate={async () => null} onSubmit={() => undefined} {...on} {...more} />) as React.ReactElement); });
  const button = (w: string) => r.root.findAllByType("button").find((b) => words(b.props.children).includes(w));
  return { ...on, ...(more as typeof on), button, text: () => JSON.stringify(r.toJSON()), press: (w: string) => act(async () => { button(w)!.props.onClick(); }) };
}

describe("Papers", () => {
  it("shows the photo and the plate, and one tap accepts and opens the next", async () => {
    const p = await draw(); await p.press("Insurance");
    expect(p.onOpenEvidence).toHaveBeenCalledWith("a"); expect(p.text()).toContain("https://x/p.jpg"); expect(p.text()).toContain("GJ 01 AB 1234");
    await p.press("It matches, accept"); expect(p.onReview).toHaveBeenCalledWith(expect.objectContaining({ id: "a" }), "VERIFIED", "", "GJ01AB1234");
    expect(p.text()).toContain("POL-b");
  });
  it("cannot be accepted before the photo has come, or for a car without a plate", async () => {
    const slow = await draw({ onOpenEvidence: vi.fn(() => new Promise<null>(() => undefined)) }); await slow.press("Insurance");
    expect(slow.button("It matches, accept")!.props.disabled).toBe(true);
    const broken = await draw({ onOpenEvidence: vi.fn(async () => { throw new Error("offline"); }) }); await broken.press("Insurance");
    expect(broken.button("It matches, accept")!.props.disabled).toBe(true);
    const bare = await draw({ vehiclesById: new Map([["v", { id: "v", make: "Kia", model: "Seltos", registrationNumber: "" }]]) }); await bare.press("Insurance");
    expect(bare.button("It matches, accept")).toBeUndefined();
  });
  it("stays open when an answer was not saved", async () => {
    const p = await draw({ onReview: vi.fn(async () => false) }); await p.press("Insurance"); await p.press("It matches, accept"); expect(p.text()).toContain("POL-a");
  });
  it("says no in one tap", async () => {
    const p = await draw(); await p.press("Insurance"); await p.press("The photo is not clear");
    expect(p.onReview).toHaveBeenCalledWith(expect.anything(), "REJECTED", expect.stringContaining("not clear"), undefined);
  });
  it("any paper can be removed, after one question", async () => {
    const p = await draw(); await p.press("Insurance"); await p.press("A test or a mistake"); expect(p.onRemove).not.toHaveBeenCalled();
    await p.press("Yes, remove"); expect(p.onRemove).toHaveBeenCalledWith(["a"]);
  });
  it("papers of removed cars never wait for a check, and go together", async () => {
    const p = await draw({ orphans: new Set(["a", "b"]) });
    expect(p.button("Check it")).toBeUndefined(); expect(p.text()).toContain("Nothing to check");
    await p.press("2 papers of removed cars"); expect(p.onRemove).toHaveBeenCalledWith(["a", "b"]);
  });
});
