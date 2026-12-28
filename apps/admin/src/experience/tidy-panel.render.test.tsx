import type React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { expect, it, vi } from "vitest";
vi.mock("./SidePanel", () => ({ SidePanel: ({ foot, open, children }: Record<string, never>) => (open ? <section>{children}{foot}</section> : null) }));
vi.mock("../lib/test-records-service", () => ({ getWaitingRecords: vi.fn(), takeOut: vi.fn() }));
import type { WaitingRecord } from "../lib/customer-records";
import { TidyPanel } from "./TidyPanel";

const at = "2026-12-01T05:00:00Z", base = { vehicleId: null, sub: "", at, gone: false };
const all: WaitingRecord[] = [
  { ...base, kind: "paper", id: "p", vehicleId: "v0", title: "PUC", gone: true }, { ...base, kind: "listing", id: "c", title: "2020 Honda City" },
  { ...base, kind: "lead", id: "l", title: "Asha" }, { ...base, kind: "film", id: "f", vehicleId: "v1", title: "PPF" },
];
it("only what nobody can finish is ticked at first, and ticked things go in one tap", async () => {
  const load = vi.fn(async () => all), remove = vi.fn(async () => undefined);
  let r!: ReactTestRenderer;
  await act(async () => { r = create((<TidyPanel open onClose={() => undefined} load={load} remove={remove} />) as React.ReactElement); });
  const button = (w: string) => r.root.findAllByType("button").find((b) => String(b.props.children).includes(w))!;
  expect(r.root.findAllByType("input").map((i) => i.props.checked)).toEqual([true, false, false, false]);
  await act(async () => { button("Tick all").props.onClick(); });
  await act(async () => { r.root.findAllByType("input")[2]!.props.onChange(); });
  await act(async () => { button("Remove 3").props.onClick(); });
  expect(remove).toHaveBeenCalledWith({ listingIds: ["c"], paperIds: ["p"], films: [{ vehicleId: "v1", id: "f" }] });
  expect(load).toHaveBeenCalledTimes(2);
});
