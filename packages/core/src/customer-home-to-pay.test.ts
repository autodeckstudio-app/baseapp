import { expect, it } from "vitest";
import { projectCustomerHome, type CustomerHomeInput, type Invoice, type ServiceJob, type Vehicle } from "./index.js";

const car = { id: "v1", updatedAt: "2026-01-01T00:00:00Z", deletedAt: null } as Vehicle;
const gone = { id: "j", bookingId: "b", vehicleId: "v1", status: "DELIVERED", paymentStatus: "unpaid", totalAmount: 80000, sealedAt: "2026-12-20T10:00:00.000Z", scheduledAt: "2026-12-20T03:00:00Z", statusHistory: [] } as unknown as ServiceJob;
const home = (over: Partial<CustomerHomeInput>) => projectCustomerHome({ vehicles: [car], bookings: [], jobs: [gone], approvals: [], invoices: [], protections: [], memberships: [], now: new Date("2026-12-23T10:00:00Z"), ...over });

it("a visit that went home unpaid shows its amount on Home", () => {
  const m = home({});
  expect(m.toPay).toEqual({ targetId: "b", duePaise: 80000 });
  expect(m.primaryAction).toEqual({ kind: "payVisit", label: "View visit", targetId: "b" });
});
it("it never hides a car that is in the studio now, even with a bill already made", () => {
  const inside = { ...gone, id: "now", bookingId: "b2", status: "IN_PROGRESS", sealedAt: null } as ServiceJob;
  const bill = { id: "i", vehicleId: "v1", jobId: "j", status: "issued", issuedAt: null, createdAt: "2026-12-20T00:00:00Z" } as Invoice;
  expect(home({ jobs: [gone, inside], invoices: [bill] }).heroState).toBe("inService");
});
it("once paid it is gone", () => { expect(home({ jobs: [{ ...gone, paymentStatus: "paid" }] }).toPay).toBeUndefined(); });
