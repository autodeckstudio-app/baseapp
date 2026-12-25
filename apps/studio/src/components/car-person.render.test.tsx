import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { beforeEach, expect, it, vi } from "vitest";
import type { ServiceJob } from "@autodeck/core";

const h = vi.hoisted(() => ({ calls: [] as [string, unknown][], fail: null as unknown, person: { id: "me" } as object }));
vi.mock("react-native", async (original) => ({ ...(await original<object>()), Modal: ({ visible, children }: { visible: boolean; children: unknown }) => (visible ? children : null) }));
vi.mock("../hooks/useMyDay", () => ({ useMyDay: () => ({ person: h.person }) }));
vi.mock("../lib/firebase", () => ({ functions: {} }));
vi.mock("firebase/functions", () => ({ httpsCallable: (_: unknown, name: string) => async (data: unknown) => {
  h.calls.push([name, data]);
  if (name === "assignJob" && h.fail) throw h.fail;
  return { data: { people: [{ id: "me", name: "Asha", does: "Detailer", me: true, here: true }, { id: "bir", name: "Bir", does: "Garage helper", me: false, here: false }] } };
} }));
import { CarPerson } from "./CarPerson";

const job = (over: Partial<ServiceJob>) => ({ id: "j1", status: "IN_PROGRESS", assignedEmployeeId: null, ...over }) as ServiceJob;
const row = (r: ReactTestRenderer, title: string) => r.root.findAll((n) => n.props["title"] === title && "end" in n.props)[0]!;
let r: ReactTestRenderer;
const show = async (j: ServiceJob) => { await act(async () => { r = create(<CarPerson job={j} />); }); };
beforeEach(() => { h.calls = []; h.fail = null; h.person = { id: "me" }; });

it("a free car is taken in two taps, naming who the screen saw", async () => {
  await show(job({}));
  await act(async () => { row(r, "Nobody has this car").props["onPress"](); });
  await act(async () => { row(r, "Asha (you)").props["onPress"](); });
  expect(h.calls.at(-1)).toEqual(["assignJob", { jobId: "j1", employeeId: "me", expected: null }]);
});
it("someone else's car says whose it is, and a clash is told in the server's words", async () => {
  h.fail = Object.assign(new Error("Cee has this car now."), { code: "functions/aborted" });
  await show(job({ assignedEmployeeId: "bir", leadName: "Bir" }));
  await act(async () => { row(r, "Bir has this car").props["onPress"](); });
  expect(row(r, "Bir").props["onPress"]).toBeUndefined();
  await act(async () => { row(r, "Asha (you)").props["onPress"](); });
  expect(JSON.stringify(r.toJSON())).toContain("Cee has this car now.");
});
it("a finished car only says who did it", async () => {
  await show(job({ status: "DELIVERED", assignedEmployeeId: "bir", leadName: "Bir" }));
  expect(JSON.stringify(r.toJSON())).toContain("Done by Bir");
  expect(h.calls).toEqual([]);
});
it("a garage helper takes a free car but cannot move someone else's", async () => {
  h.person = { id: "me", work: "garage_helper" };
  await show(job({ assignedEmployeeId: "bir", leadName: "Bir" }));
  expect(row(r, "Bir has this car")).toBeUndefined();
  expect(JSON.stringify(r.toJSON())).toContain("Bir has this car");
  await show(job({}));
  await act(async () => { row(r, "Nobody has this car").props["onPress"](); });
  expect(row(r, "Bir")).toBeUndefined();
  await act(async () => { row(r, "Asha (you)").props["onPress"](); });
  expect(h.calls.at(-1)).toEqual(["assignJob", { jobId: "j1", employeeId: "me", expected: null }]);
});
