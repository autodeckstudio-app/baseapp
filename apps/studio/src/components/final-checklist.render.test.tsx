// The final list: a tick stays on from the tap until the live record shows it, and goes back only when it did not save.
import { createElement } from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { beforeEach, expect, it, vi } from "vitest";
import type { FinalCheckTicks } from "@autodeck/core";

const save = vi.hoisted(() => vi.fn());
vi.mock("../lib/studio-service", () => ({ saveJobFinalChecks: save }));
import { FinalChecklist } from "./FinalChecklist";
import { onItsWay } from "../lib/on-its-way";

const checks = [{ id: "photos", label: "After photos are taken" }, { id: "things", label: "Things are back in the car" }];
const tick = { at: "2026-12-29T10:00:00.000Z", by: "s", byName: "Staff" };
const missing: number[] = [];
const way = onItsWay();
const list = (saved: FinalCheckTicks | undefined) => createElement(FinalChecklist, { jobId: "j", checks, saved, way, onMissing: (n: number) => { missing.push(n); } });
const box = (r: ReactTestRenderer, label: string) => r.root.findAll((n) => n.props["accessibilityLabel"] === label && typeof n.props["onPress"] === "function")[0]!;
beforeEach(() => { missing.length = 0; save.mockReset(); });

it("a tick does not blink off between the save and the live record", async () => {
  let r!: ReactTestRenderer;
  await act(async () => { r = create(list({ photos: tick })); });
  save.mockResolvedValueOnce("2026-12-29T10:00:01.000Z");
  await act(async () => { (box(r, "Things are back in the car").props["onPress"] as () => void)(); });
  expect(missing).toEqual([1, 0]);
  await act(async () => { r.update(list({ photos: tick, things: tick })); });
  expect(missing.at(-1)).toBe(0);
  expect(missing.slice(1).every((n) => n === 0)).toBe(true);
  // From here the record decides again: someone else can take the tick off.
  await act(async () => { r.update(list({ photos: tick })); });
  expect(missing.at(-1)).toBe(1);
});

it("a tick that did not save goes back and says so", async () => {
  let r!: ReactTestRenderer;
  await act(async () => { r = create(list({ photos: tick })); });
  save.mockRejectedValueOnce(new Error("offline"));
  await act(async () => { (box(r, "Things are back in the car").props["onPress"] as () => void)(); });
  expect(missing.at(-1)).toBe(1);
  expect(JSON.stringify(r.toJSON())).toContain("Could not save that check. Try again.");
});
