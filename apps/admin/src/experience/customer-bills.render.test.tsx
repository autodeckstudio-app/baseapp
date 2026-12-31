import React from "react";
import { expect, it, vi } from "vitest";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import type { ServiceJob } from "@autodeck/core";
import type { CustomerData } from "./customer-data";
import { CustomerView } from "./CustomerView";

vi.mock("../lib/firebase", () => ({ db: {}, functions: {} }));
vi.mock("next/link", () => ({ default: ({ children, ...p }: { children?: unknown }) => React.createElement("a", p, children as never) }));

const now = "2026-12-29T10:00:00.000Z";
const job = (o: object) => ({ id: "j", vehicleId: "v", serviceId: "coat", status: "READY_FOR_DELIVERY", paymentStatus: "unpaid", totalAmount: 1_500_000, scheduledAt: now, createdAt: now, statusHistory: [], ...o }) as unknown as ServiceJob;
async function bills(jobs: ServiceJob[], invoices: object[] = []) {
  const d = { customer: { id: "c", tenantId: "t", name: "Fixture", createdAt: now }, vehicles: [{ id: "v", make: "Suzuki", model: "Ertiga" }], bookings: [], jobs, memberships: [], payments: [], invoices, notifications: [], audit: [], warranties: [], protections: [] } as unknown as CustomerData;
  let r!: ReactTestRenderer;
  await act(async () => { r = create(<CustomerView d={d} services={[{ id: "coat", name: "Studio Ceramic" }, { id: "wash", name: "Regular Wash" }] as never} onBack={() => undefined} />); });
  const page = JSON.stringify(r.toJSON());
  return page.slice(page.indexOf('"Bills"'));
}

it("a finished car that is not paid shows under Bills with what is left to pay", async () => {
  const page = await bills([job({})]);
  for (const words of ["Studio Ceramic", "Suzuki Ertiga, not paid yet", "₹15,000", "/jobs/j"]) expect(page).toContain(words);
  expect(page).not.toContain("No bills yet");
});
it("one visit is one line, and a part already paid is taken off", async () => {
  const page = await bills([job({ visitId: "x" }), job({ id: "k", visitId: "x", serviceId: "wash", totalAmount: 60_000, paymentStatus: "partial", offlineSettlement: { appliedPaise: 20_000 } })]);
  expect(page).toContain("Studio Ceramic + Regular Wash"); expect(page).toContain("₹15,400");
});
it("a car still being worked on, a paid one and one that has its bill add nothing", async () => {
  expect(await bills([job({ status: "IN_PROGRESS" }), job({ id: "p", paymentStatus: "paid" }), job({ id: "x", status: "CANCELLED" })])).toContain("No bills yet");
  expect(await bills([job({})], [{ id: "i", jobId: "j", invoiceNumber: "INV-1", status: "issued", total: 1_500_000, issuedAt: now }])).not.toContain("not paid yet");
});
