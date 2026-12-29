// A lower price is saved as an agreed change with no service of its own. Reading one is refused by the rules, and that
// used to take the coating and its warranty card off the page (seen live, 29 Dec 2026).
import React from "react";
import { expect, it, vi } from "vitest";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { PRICE_CHANGE_ID, type ApprovalRequest, type ServiceJob } from "@autodeck/core";
import { useWarrantyCards } from "../lib/use-warranty-cards";
import { JobWorkCard } from "./JobWorkCard";
import { WarrantyCards } from "./WarrantyCards";

const coat = { id: "s1", tenantId: "t", name: "Studio Ceramic", category: "ceramic", description: "", brand: "Fixture" };
const h = vi.hoisted(() => ({ asked: [] as string[] }));
vi.mock("next/link", () => ({ default: ({ children, ...p }: { children?: unknown }) => React.createElement("a", p, children as never) }));
vi.mock("../lib/firebase", () => ({ db: {}, functions: {} }));
vi.mock("firebase/functions", () => ({ httpsCallable: () => vi.fn() }));
vi.mock("firebase/firestore", () => ({ collection: vi.fn(), query: vi.fn(), where: vi.fn(), getDocs: async () => ({ docs: [] }), onSnapshot: () => () => undefined }));
vi.mock("../lib/studio-service", () => ({ getStudioConfig: async () => ({}) }));
vi.mock("./WarrantyCertificateControl", () => ({ WarrantyCertificateControl: () => null }));
vi.mock("../lib/bookings-service", () => ({ getService: async (id: string) => {
  h.asked.push(id);
  if (id === "s1") return coat;
  throw Object.assign(new Error("Missing or insufficient permissions."), { code: "permission-denied" });
} }));

const job = { id: "j", tenantId: "t", studioId: "s", vehicleId: "v", customerId: "c", serviceId: "s1", status: "READY_FOR_DELIVERY", paymentStatus: "unpaid", totalAmount: 1_500_000, additionalWorkDelta: -500_000, statusHistory: [], lines: [{ serviceId: "s1", name: "Studio Ceramic", price: 2_000_000 }] } as unknown as ServiceJob;
const change = (o: Partial<ApprovalRequest>) => ({ id: "a", serviceId: PRICE_CHANGE_ID, serviceName: "Lower price", status: "approved", quantity: 1, priceImpact: -500_000, ...o }) as ApprovalRequest;
function Page({ approvals }: { approvals: ApprovalRequest[] }) {
  return <><WarrantyCards job={job} car="Car" cards={useWarrantyCards(job, approvals, null)} /><JobWorkCard job={job} approvals={approvals} booking={null} /></>;
}
async function text(approvals: ApprovalRequest[]) { let r!: ReactTestRenderer; h.asked = []; await act(async () => { r = create(<Page approvals={approvals} />); }); return JSON.stringify(r.toJSON()); }

it("the coating, its warranty card and the new total all stay after a lower price", async () => {
  const page = await text([change({})]);
  for (const words of ["Warranty card", "Ceramic coating", "Full car", "How long is it covered?", "Lower price", "15,000"]) expect(page).toContain(words);
  expect(h.asked).not.toContain(PRICE_CHANGE_ID);
});
it("added work whose service was removed does not hide the coating either", async () => {
  expect(await text([change({ serviceId: "gone", serviceName: "Old extra", priceImpact: 100 })])).toContain("Warranty card");
});
