import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { beforeEach, expect, it, vi } from "vitest";
import { TextInput } from "react-native";
import type { ServiceJob } from "@autodeck/core";
import type { AdminRequestDoc } from "../lib/admin-approval-rules";
import { PayLaterAsk } from "./PayLaterAsk";

const h = vi.hoisted(() => ({ rows: [] as unknown[], ask: vi.fn(async () => undefined) }));
vi.mock("../lib/admin-approval", () => ({ requestAdminApproval: h.ask, listenToAdminRequests: (_t: string, _s: string, cb: (r: unknown[]) => void) => { cb(h.rows); return () => undefined; } }));

const job = (over: Partial<ServiceJob> = {}) => ({ id: "j", tenantId: "t", studioId: "s", status: "READY_FOR_DELIVERY", paymentStatus: "unpaid", totalAmount: 80000, ...over }) as ServiceJob;
const asked = (status: string, extra = {}) => ({ id: "r", targetType: "job", targetId: "j", reason: "Pay later: Friday", status, createdAt: "2026-12-23T10:00:00.000Z", ...extra }) as unknown as AdminRequestDoc;
async function show(j = job()) { let r!: ReactTestRenderer; await act(async () => { r = create(<PayLaterAsk job={j} />); }); return r; }
const text = (r: ReactTestRenderer) => JSON.stringify(r.toJSON());
const press = async (r: ReactTestRenderer, label: string) => act(async () => { r.root.findAll((n) => n.props.label === label)[0]?.props.onPress(); });
beforeEach(() => { h.rows = []; h.ask.mockClear(); });

it("staff ask the office; they cannot allow it themselves", async () => {
  const r = await show();
  expect(text(r)).toContain("Collect ₹800 before you hand over the car.");
  await press(r, "Customer pays later");
  await act(async () => { r.root.findByType(TextInput).props.onChangeText("Friday"); });
  await press(r, "Ask the office");
  expect(h.ask).toHaveBeenCalledWith({ targetType: "job", targetId: "j", reason: "Pay later: Friday" });
});
it("shows that the office has not answered yet, and hides the button", async () => {
  h.rows = [asked("pending")];
  const r = await show();
  expect(text(r)).toContain("Wait for their answer.");
  expect(r.root.findAll((n) => n.props.label === "Customer pays later")).toHaveLength(0);
});
it("shows a no with its reason", async () => {
  h.rows = [asked("rejected", { responseNote: "Please collect cash." })];
  expect(text(await show())).toContain("The office said no to paying later. Please collect cash.");
});
it("after a yes the car can be handed over", async () => {
  expect(text(await show(job({ payLater: { at: "x", by: "owner", note: null } })))).toContain("Hand over the car. The office will collect ₹800.");
});
