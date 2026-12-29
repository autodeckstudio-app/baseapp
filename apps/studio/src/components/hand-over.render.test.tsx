// Giving the car back asks nothing about the work: the card is filled from the job, one button sends it.
import { act, create } from "react-test-renderer";
import { createElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ServiceJob } from "@autodeck/core";
const send = vi.fn(), visit = vi.fn(), records = vi.fn();
vi.mock("../lib/studio-service", () => ({ handOverCar: (...a: unknown[]) => send(...a), getCurrentProtections: () => records() }));
vi.mock("../lib/visit-service", () => ({ handOverVisit: (id: string) => visit(id) }));
vi.mock("@autodeck/ui", () => ({ Button: "Button" }));
vi.mock("@autodeck/ui/native", () => ({ WarrantyCard: "WarrantyCard" }));
vi.mock("./floor-kit", () => ({ Note: "Note", Panel: "Panel", Quiet: "Quiet", TextLink: "TextLink", TickRow: "TickRow" }));
import { HandOver } from "./HandOver";

const job = (o: object = {}) => ({ id: "j1", vehicleId: "v1", tenantId: "t", status: "READY_FOR_DELIVERY", updatedAt: "v2", ...o }) as ServiceJob;
const parts = [{ lineId: "booked-0", serviceId: "s1", title: "Koch Chemie Cb0.01", fits: { kind: "ceramic", area: "full_body" } }] as never;
const services = new Map([["s1", { id: "s1", name: "Koch Chemie Cb0.01", category: "ceramic", brand: "Koch Chemie" }]]) as never;
/* eslint-disable @typescript-eslint/no-explicit-any */
const show = async (o: object = {}) => { const done = vi.fn(); let el: any; await act(async () => { el = create(createElement(HandOver, { job: job(), car: "Creta, GJ 01", parts, services, terms: undefined, settled: async () => undefined, onDone: done, onCancel: vi.fn(), onChange: vi.fn(), ...o })); }); return { el, done, give: () => act(async () => { await el.root.findByProps({ label: "Give the car back" }).props.onPress(); }) }; };
beforeEach(() => { send.mockReset().mockResolvedValue({}); visit.mockReset().mockResolvedValue(undefined); records.mockReset().mockResolvedValue([{ id: "p1", kind: "ppf", provider: "NAR M190", coverage: "full_front", revision: 4, lifecycle: "current" }]); });

describe("giving the car back", () => {
  it("shows the card and sends one bound command", async () => {
    const { el, done, give } = await show();
    expect(el.root.findByType("WarrantyCard").props).toMatchObject({ type: "Ceramic coating", product: "Koch Chemie Cb0.01", detail: "Full car", car: "Creta, GJ 01" });
    await give();
    expect(send).toHaveBeenCalledWith("j1", [], expect.objectContaining({ expectedStatus: "READY_FOR_DELIVERY", expectedUpdatedAt: "v2" }));
    expect(done).toHaveBeenCalledTimes(1);
  });
  it("a tick still on its way is saved first, and its version goes with the command", async () => {
    const { give } = await show({ settled: async () => "v3" });
    await give();
    expect(send).toHaveBeenCalledWith("j1", [], expect.objectContaining({ expectedUpdatedAt: "v3" }));
  });
  it("older film goes only when it is ticked", async () => {
    const { el, give } = await show();
    act(() => { el.root.findByType("TickRow").props.onPress(); });
    await give();
    expect(send.mock.calls[0]![1]).toEqual([{ targetProtectionId: "p1", expectedRevision: 4 }]);
  });
  it("a wash shows no card and asks nothing", async () => {
    const { el } = await show({ parts: [] });
    expect([el.root.findAllByType("WarrantyCard").length, el.root.findAllByType("TickRow").length, records.mock.calls.length]).toEqual([0, 0, 0]);
  });
  it("a joined visit goes home as one, and a refusal stays on the screen", async () => {
    visit.mockRejectedValueOnce(new Error("Settle every service before handover."));
    const { el, done, give } = await show({ job: job({ visitId: "v" }) });
    await give();
    expect([visit.mock.calls, send.mock.calls.length, done.mock.calls.length]).toEqual([[["j1"]], 0, 0]);
    expect(el.root.findByType("Note").props.children).toBe("Settle every service before handover.");
  });
});
