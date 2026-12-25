import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { expect, it, vi } from "vitest";
import type { StaffAsk } from "@autodeck/core";
import { StaffAsks } from "./StaffAsks";

const asks = [
  { kind: "leave", id: "l1", employeeId: "e1", name: "Asha", from: "2026-12-28", to: "2026-12-29", note: "Family function" },
  { kind: "overtime", employeeId: "e2", name: "Bir", date: "2026-12-24", minutes: 60, note: "Finished a film job" },
] as unknown as StaffAsk[];
const says = (r: ReactTestRenderer) => JSON.stringify(r.toJSON());
const row = (r: ReactTestRenderer, title: string) => r.root.findAll((n) => n.props["title"] === title && n.props["onPress"])[0]!;
const button = (r: ReactTestRenderer, label: string) => r.root.findAllByType("button").find((n) => n.children.join("") === label)!;

it("answers time off and extra time where each one stands", async () => {
  const leave = vi.fn(async () => {}), overtime = vi.fn(async () => {});
  let r!: ReactTestRenderer; await act(async () => { r = create(<StaffAsks asks={asks} answer={{ leave, overtime }} />); });
  expect(says(r)).toContain("Family function");
  await act(async () => row(r, "Asha, time off").props["onPress"]());
  await act(async () => button(r, "Yes, not paid").props["onClick"]());
  expect(leave).toHaveBeenCalledWith("l1", "unpaid");
  expect(says(r)).toContain("Asha knows: yes, not paid.");
  await act(async () => r.root.findAll((n) => String(n.props["title"]).startsWith("Bir, ") && n.props["onPress"])[0]!.props["onPress"]());
  await act(async () => r.root.findAllByType("button").find((n) => n.children.join("").startsWith("Yes, pay"))!.props["onClick"]());
  expect(overtime).toHaveBeenCalledWith("e2", "2026-12-24", true, 60);
  await act(async () => r.unmount());
});
it("an answer that did not save stays open and says so", async () => {
  const leave = vi.fn(async () => { throw new Error("Already answered."); });
  let r!: ReactTestRenderer; await act(async () => { r = create(<StaffAsks asks={asks} answer={{ leave, overtime: vi.fn() }} />); });
  await act(async () => row(r, "Asha, time off").props["onPress"]());
  await act(async () => button(r, "No").props["onClick"]());
  expect(says(r)).toContain("Already answered.");
  expect(button(r, "Yes, paid")).toBeDefined();
  await act(async () => r.unmount());
});
it("shows nothing when nobody is asking", async () => {
  let r!: ReactTestRenderer; await act(async () => { r = create(<StaffAsks asks={[]} answer={{ leave: vi.fn(), overtime: vi.fn() }} />); });
  expect(r.toJSON()).toBeNull();
});
