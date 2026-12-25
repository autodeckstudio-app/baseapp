import type React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { expect, it, vi } from "vitest";
import type { ServiceJob } from "@autodeck/core";
const h = vi.hoisted(() => ({ assign: vi.fn(async () => undefined) }));
vi.mock("next/link", () => ({ default: "a" }));
vi.mock("../lib/staff-service", () => ({ assignJob: h.assign, getFloorPeople: async () => [{ id: "a", name: "Asha", does: "Detailer", me: false, here: true }, { id: "b", name: "Bir", does: "Garage helper", me: false, here: false }] }));
import { CarPerson } from "./CarPerson";

const draw = async (el: React.ReactElement) => { let r: ReactTestRenderer | undefined; await act(async () => { r = create(el); }); return r as ReactTestRenderer; };
const says = (n: { children: unknown[] }): string => n.children.map((c) => (typeof c === "string" ? c : says(c as never))).join(" ");
const tap = (r: ReactTestRenderer, words: string) => act(async () => { r.root.findAll((n) => n.type === "button" && says(n as never).includes(words))[0]?.props.onClick(); });
const job = (over: Partial<ServiceJob> = {}) => ({ id: "j", status: "IN_PROGRESS", assignedEmployeeId: "a", leadName: "Asha", workSteps: { wash: { by: "u", byName: "Bir", at: "2026-12-25T05:00:00Z" } }, ...over }) as unknown as ServiceJob;

it("the office sees who has the car, who worked on it, and can hand it on", async () => {
  const r = await draw(<CarPerson job={job()} />);
  expect(JSON.stringify(r.toJSON())).toContain("Asha has this car"); expect(JSON.stringify(r.toJSON())).toContain("Worked on by Bir");
  await tap(r, "Asha has this car"); await tap(r, "Bir Garage");
  expect(h.assign).toHaveBeenCalledWith("j", "b", "a");
});
it("a finished visit only says who did it", async () => {
  const r = await draw(<CarPerson job={job({ status: "DELIVERED" })} />);
  expect(JSON.stringify(r.toJSON())).toContain("Done by Asha"); expect(r.root.findAllByType("button")).toHaveLength(0);
  expect((await draw(<CarPerson job={job({ status: "CANCELLED", assignedEmployeeId: null, workSteps: {} })} />)).toJSON()).toBeNull();
});
