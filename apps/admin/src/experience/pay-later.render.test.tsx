import React from "react";
import { expect, it, vi } from "vitest";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import type { ServiceJob } from "@autodeck/core";
import { PayLaterControl } from "../components/PayLaterControl";

const h = vi.hoisted(() => ({ role: "admin", call: vi.fn(async () => ({ data: { duePaise: 80000 } })) }));
vi.mock("next/link", () => ({ default: ({ children, ...props }: { children?: unknown }) => React.createElement("a", props, children as never) }));
vi.mock("../lib/firebase", () => ({ db: {}, functions: {} }));
vi.mock("firebase/firestore", () => ({}));
vi.mock("firebase/functions", () => ({ httpsCallable: () => h.call }));
vi.mock("../lib/auth-context", () => ({ useAdminAuth: () => ({ user: { uid: "u" }, claims: { role: h.role, tenantId: "t" }, loading: false }) }));

const job = (over: Partial<ServiceJob> = {}): ServiceJob =>
  ({ id: "j1", tenantId: "t", customerId: "c", status: "DELIVERED", paymentStatus: "unpaid", totalAmount: 80000, sealedAt: "2026-12-20T10:00:00.000Z", statusHistory: [], vehicleId: "v", ...over }) as unknown as ServiceJob;
const button = (r: ReactTestRenderer, label: string) => r.root.findAll((n) => n.type === "button" && n.children.join("") === label)[0];
async function show(el: React.ReactElement) { let r!: ReactTestRenderer; await act(async () => { r = create(el); }); return r; }

it("the admin lets a car go home first, with a note", async () => {
  const r = await show(<PayLaterControl job={job({ status: "READY_FOR_DELIVERY" })} />);
  await act(async () => { button(r, "Allow")?.props.onClick(); });
  await act(async () => { r.root.findByType("input").props.onChange({ target: { value: "Friday" } }); });
  await act(async () => { r.root.findByType("form").props.onSubmit({ preventDefault: () => undefined }); });
  expect(h.call).toHaveBeenCalledWith({ jobId: "j1", allow: true, note: "Friday" });
});
it("the yes can be taken back before the car leaves", async () => {
  const r = await show(<PayLaterControl job={job({ status: "READY_FOR_DELIVERY", payLater: { at: "x", by: "u", note: null } })} />);
  await act(async () => { button(r, "Ask for payment first")?.props.onClick(); });
  expect(h.call).toHaveBeenLastCalledWith({ jobId: "j1", allow: false });
});
it("only the admin sees it, and only while there is money to pay and the car is here", async () => {
  expect((await show(<PayLaterControl job={job()} />)).toJSON()).toBeNull();
  expect((await show(<PayLaterControl job={job({ status: "READY_FOR_DELIVERY", paymentStatus: "paid" })} />)).toJSON()).toBeNull();
  h.role = "studio";
  expect((await show(<PayLaterControl job={job({ status: "READY_FOR_DELIVERY" })} />)).toJSON()).toBeNull();
  h.role = "admin";
});
it("a server fault is said in plain words, never as a code", async () => {
  h.call.mockRejectedValueOnce(new Error("internal"));
  const r = await show(<PayLaterControl job={job({ status: "READY_FOR_DELIVERY" })} />);
  await act(async () => { button(r, "Allow")?.props.onClick(); });
  await act(async () => { r.root.findByType("form").props.onSubmit({ preventDefault: () => undefined }); });
  expect(JSON.stringify(r.toJSON())).toContain("That was not saved. Try again.");
  expect(button(r, "Allow pay later")).toBeDefined();
});
